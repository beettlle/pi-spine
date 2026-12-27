// @ts-check
/** pi-spine batch engine (Phase 2 single-lane, Phase 3 multi-lane + §17.4 merge policy). */

import crypto from "node:crypto";
import { discoverTasks } from "../tasks/packet/discover.mjs";
import { buildPlan } from "../planner/index.mjs";
import { loadExternalGates } from "../planner/external-gates-load.mjs";
import { runBatchPreflight, resolveTasksRoot } from "../config/spine-preflight-lib.mjs";
import { loadSpineConfig } from "../config/spine-config-load.mjs";
import { resolveFileScopeMode } from "../config/file-scope-mode.mjs";
import { integrateOrchToBase } from "./integrate.mjs";
import { installAttachedEngineShutdownHandlers } from "./attached-engine-handoff.mjs";
import {
	finalizeBatchForIntegrate,
	maybeFinalizeAfterWaveMerge,
	tryFinalizePostMergeLimbo,
} from "./post-merge-limbo.mjs";
import { detectPostMergeLimboForResume } from "./resume-multi-validate.mjs";
import { appendJournalEvent } from "./journal.mjs";
import { persistBatchMetaFromStartState } from "./batch-meta.mjs";
import { recordBatchBaseSnapshotOnStart } from "./lifecycle.mjs";
import { adoptPauseIfRequested, saveEngineBatchState } from "./pause.mjs";
import {
	assertNoActiveBatch,
	createInitialBatchState,
	generateBatchId,
	recordBatchEnginePid,
} from "./state.mjs";
import {
	ensureOrchBranch,
	provisionLaneWorktree,
	removeLaneWorktrees,
	runWorktreeSetupHook,
} from "./worktree.mjs";
import { resolveWorktreeSetupHook } from "../config/worktree-setup-hook.mjs";
import {
	assessWaveMergeEligibility,
	canStartMultiTaskBatch,
	checkHeldTasksForStart,
	formatHeldTasksOutput,
	maxLaneNumberForPlan,
	resolveBatchStartScope,
	shouldAutoIntegrateAfterWave,
} from "./engine-scope.mjs";
import { filterPlanToWave } from "../planner/wave-scope.mjs";
import {
	buildTasksAndLanesFromPlan,
	mergeWaveLanesToOrch,
	removeAllMatrixSubLaneWorktrees,
	transitionPhase,
} from "./engine-lanes.mjs";
import { buildEnginePausedResult, rejectNestedBatchStart } from "./batch-guards.mjs";
import { runWaveVlDispatch } from "./engine-lanes/vl-wave-dispatch.mjs";
import { collectWaveTaskOutcomes } from "./sequence-waves.mjs";
import { evaluateWaveStrategy, resolveWaveStrategy } from "./wave-strategies.mjs";

export {
	assessWaveMergeEligibility,
	buildTaskLaneAssignments,
	canStartMultiTaskBatch,
	countPlanTasks,
	forceMergeWave,
	formatMixedOutcomeMessage,
	isExplicitBatchScope,
	maxLaneNumberForPlan,
	resolveBatchStartScope,
} from "./engine-scope.mjs";
export { loadTaskFileScopePaths, mergeLaneToOrch } from "./engine-lanes.mjs";
export { detectNestedWorkerContext } from "./batch-guards.mjs";

/** @typedef {Omit<ReturnType<typeof createInitialBatchState>, "endedAt" | "lastError"> & { endedAt: number | null; lastError: string | null }} SpineBatchState */


/**
 * @param {{ projectRoot: string, scope?: string, dryRun?: boolean, skipPreflight?: boolean, forceSuperseded?: boolean, waveFilter?: number|null }} options
 */
export async function startBatch({
	projectRoot,
	scope = "all",
	dryRun = false,
	skipPreflight = false,
	forceSuperseded = false,
	waveFilter = null,
}) {
	const nestedBlock = rejectNestedBatchStart(projectRoot);
	if (nestedBlock) {
		return nestedBlock;
	}

	if (!skipPreflight) {
		const preflight = runBatchPreflight({ projectRoot, skipDoctor: false });
		if (!preflight.ok) {
			return {
				ok: false,
				exitCode: preflight.exitCode ?? 1,
				error: "preflight_failed",
				output: /** @type {{ output?: string }} */ (preflight).output,
			};
		}
	}

	assertNoActiveBatch(projectRoot);

	const configResult = loadSpineConfig(projectRoot);
	/** @type {Record<string, any>} */
	const config = configResult.config ?? {};
	const tasksRoot = resolveTasksRoot(projectRoot, configResult);
	if (!tasksRoot) {
		return { ok: false, exitCode: 1, error: "tasks_root_missing" };
	}

	const scopeResolution = resolveBatchStartScope(scope, tasksRoot, { forceSuperseded });
	if (!scopeResolution.ok) {
		return {
			ok: false,
			exitCode: 1,
			error: scopeResolution.error,
			output: scopeResolution.output,
		};
	}

	const effectiveScope = /** @type {string} */ (scopeResolution.scope);
	const policyScope = scopeResolution.policyScope ?? effectiveScope;

	// SP-996 / #469: evaluate external gates (operator holds, tracker issue
	// states) at start time; `buildPlan` removes held tasks and their
	// dependents from the waves and reports them in `plan.held`.
	const plan = buildPlan({
		scope: effectiveScope,
		config,
		tasksRoot: /** @type {string} */ (tasksRoot),
		externalGates: loadExternalGates({ projectRoot, config }),
	});
	const gateHolds = checkHeldTasksForStart(plan);
	if (!gateHolds.ok) {
		return { ok: false, exitCode: 1, error: gateHolds.error, output: gateHolds.output };
	}
	let effectivePlan = plan;
	let plannerWaveCount = plan.waves?.length ?? 0;
	if (waveFilter != null) {
		const filtered = filterPlanToWave(plan, waveFilter);
		if (filtered.ok !== true) {
			return {
				ok: false,
				exitCode: 1,
				error: filtered.error,
				output: `${filtered.output}\n`,
			};
		}
		effectivePlan = /** @type {typeof plan} */ (filtered.plan);
		plannerWaveCount = filtered.waveCount;
	}
	const batchPolicy = canStartMultiTaskBatch(effectivePlan, policyScope ?? effectiveScope, {
		fileScopeMode: resolveFileScopeMode(config),
	});
	if (!batchPolicy.ok) {
		return {
			ok: false,
			exitCode: 1,
			error: batchPolicy.error,
			output: batchPolicy.output,
		};
	}

	const taskIds = batchPolicy.taskIds;
	const maxLaneNumber = maxLaneNumberForPlan(effectivePlan);
	const waveStrategies = new Map(
		effectivePlan.waves.map((/** @type {{ index: number }} */ wave) => [
			wave.index,
			resolveWaveStrategy(config, wave.index),
		]),
	);

	if (dryRun) {
		const waveHint =
			waveFilter != null ? ` (planner wave ${waveFilter} of ${plannerWaveCount})` : "";
		return {
			ok: true,
			exitCode: 0,
			dryRun: true,
			taskIds,
			plan: effectivePlan,
			waveFilter,
			output:
				`Dry run: would start batch for ${taskIds.length} task(s) across ${effectivePlan.waves.length} wave(s)${waveHint}, ` +
				`up to ${maxLaneNumber} lane(s), maxParallel=${config.lanes?.maxParallel ?? 1}.\n` +
				(gateHolds.heldEntries.length > 0 ? `\n${formatHeldTasksOutput(gateHolds.heldEntries)}` : ""),
		};
	}

	// SP-996 / #469: print the held list once at start time — dispatch below
	// covers only the non-held tasks left in the waves.
	if (gateHolds.heldEntries.length > 0) {
		process.stdout.write(formatHeldTasksOutput(gateHolds.heldEntries));
	}

	const batchId = generateBatchId(new Date(), projectRoot);
	const baseBranch = config.baseBranch ?? "main";
	const orchBranch = `orch/spine-${batchId}`;

	const discovered = discoverTasks(tasksRoot);
	for (const taskId of taskIds) {
		if (!discovered.find((entry) => entry.taskId === taskId)) {
			return { ok: false, exitCode: 1, error: "task_not_found", taskId };
		}
	}

	const { tasks, lanes } = buildTasksAndLanesFromPlan({
		plan: effectivePlan,
		discovered,
		projectRoot,
		batchId,
		maxLaneNumber,
	});

	/** @type {SpineBatchState} */
	const state = createInitialBatchState({
		batchId,
		baseBranch,
		orchBranch,
		wavePlan: effectivePlan.waves.map((/** @type {{ taskIds: string[] }} */ wave) => wave.taskIds),
		tasks,
		lanes,
	});

	recordBatchBaseSnapshotOnStart(projectRoot, state);
	await saveEngineBatchState(projectRoot, state);
	persistBatchMetaFromStartState(projectRoot, state, /** @type {string} */ (tasksRoot));

	try {
		ensureOrchBranch(projectRoot, baseBranch, orchBranch);
		transitionPhase(state, "running", { projectRoot, batchId });
		recordBatchEnginePid(state, process.pid);
		installAttachedEngineShutdownHandlers({ projectRoot });
		await saveEngineBatchState(projectRoot, state);

		for (const lane of state.lanes) {
			lane.correlationId = crypto.randomUUID();
			const { worktreePath: wt } = provisionLaneWorktree({
				projectRoot,
				batchId,
				laneNumber: lane.laneNumber,
				orchBranch,
			});
			lane.worktreePath = wt;

			const setupHookPath = resolveWorktreeSetupHook(projectRoot, config);
			if (setupHookPath) {
				appendJournalEvent(projectRoot, batchId, "lane.setup_hook.started", {
					laneNumber: lane.laneNumber,
					laneId: lane.laneId,
					worktreePath: wt,
					hookPath: setupHookPath,
					correlationId: lane.correlationId,
				});
				try {
					const hookResult = runWorktreeSetupHook({
						projectRoot,
						worktreePath: wt,
						batchId,
						laneNumber: lane.laneNumber,
						config,
					});
					appendJournalEvent(projectRoot, batchId, "lane.setup_hook.completed", {
						laneNumber: lane.laneNumber,
						laneId: lane.laneId,
						worktreePath: wt,
						durationMs: hookResult.durationMs,
						correlationId: lane.correlationId,
					});
				} catch (err) {
					const message = err instanceof Error ? err.message : String(err);
					appendJournalEvent(projectRoot, batchId, "lane.setup_hook.failed", {
						laneNumber: lane.laneNumber,
						laneId: lane.laneId,
						worktreePath: wt,
						error: message,
						correlationId: lane.correlationId,
					});
					throw err;
				}
			}

			appendJournalEvent(projectRoot, batchId, "lane.provisioned", {
				laneNumber: lane.laneNumber,
				laneId: lane.laneId,
				worktreePath: wt,
				taskBranch: lane.branch,
				correlationId: lane.correlationId,
			});
		}
		await saveEngineBatchState(projectRoot, state);

		let batchAborted = false;

		for (const wave of effectivePlan.waves) {
			const waveStrategy = /** @type {ReturnType<typeof resolveWaveStrategy>} */ (
				waveStrategies.get(wave.index)
			);
			const pauseAtWave = await adoptPauseIfRequested({ projectRoot, state, batchId });
			if (pauseAtWave.stop) {
				return buildEnginePausedResult(batchId);
			}

			state.currentWaveIndex = wave.index;
			await saveEngineBatchState(projectRoot, state);

			// SP-903 (#358): slot-pool dispatch replaces the in-wave tick
			// barrier — VL selection, overlap serialization, slot pooling,
			// conflict-wait journaling, and the VL→slot laneNumber bind live
			// in engine-lanes/vl-wave-dispatch.mjs. Planner `ticks` stay
			// plan-preview-only; wave barrier and merge eligibility below
			// are unchanged.
			const dispatchResult = await runWaveVlDispatch({
				wave,
				planTasks: effectivePlan.tasks ?? {},
				discovered,
				state,
				config,
				projectRoot,
				batchId,
				baseBranch,
			});
			if (dispatchResult.status === "paused") {
				return buildEnginePausedResult(batchId);
			}
			if (dispatchResult.status === "error") {
				throw dispatchResult.error;
			}
			if (dispatchResult.aborted) batchAborted = true;

			const pauseAfterWaveWork = await adoptPauseIfRequested({ projectRoot, state, batchId });
			if (pauseAfterWaveWork.stop) {
				return buildEnginePausedResult(batchId);
			}

			if (batchAborted) {
				const abortedTask = state.tasks.find((/** @type {{ status: string }} */ task) => task.status === "aborted");
				state.endedAt = Date.now();
				state.lastError = "batch aborted";
				transitionPhase(state, "aborted", {
					projectRoot,
					batchId,
					extra: { taskId: abortedTask?.taskId },
				});
				await saveEngineBatchState(projectRoot, state);
				return {
					ok: false,
					exitCode: 1,
					batchId,
					error: "aborted",
					output: "Batch aborted.\n",
				};
			}

			const mergeEligibility = assessWaveMergeEligibility(state, wave.index);
			const evaluatedStrategy = evaluateWaveStrategy(
				collectWaveTaskOutcomes(state, wave.index),
				waveStrategy,
			);
			const strategyDecision = mergeEligibility.forceMerged
				? { ...evaluatedStrategy, ok: true }
				: evaluatedStrategy;

			if (
				(strategyDecision.strategy === "best-effort" || strategyDecision.strategy === "quorum") &&
				strategyDecision.nonSuccessfulTaskIds.length > 0
			) {
				appendJournalEvent(projectRoot, batchId, "batch.wave_strategy_non_success", {
					waveIndex: wave.index,
					strategy: strategyDecision.strategy,
					threshold: strategyDecision.threshold,
					waveOk: strategyDecision.ok,
					failedTaskIds: strategyDecision.failedTaskIds,
					skippedTaskIds: strategyDecision.skippedTaskIds,
					pendingTaskIds: strategyDecision.pendingTaskIds,
					nonSuccessfulTaskIds: strategyDecision.nonSuccessfulTaskIds,
				});
			}

			if (!strategyDecision.ok) {
				const message = mergeEligibility.message ?? strategyDecision.message ?? "mixed_outcome";
				state.endedAt = Date.now();
				state.lastError = message.slice(0, 500);
				transitionPhase(state, "failed", {
					projectRoot,
					batchId,
					extra: {
						waveIndex: wave.index,
						failedTaskIds: strategyDecision.failedTaskIds,
						pendingTaskIds: strategyDecision.pendingTaskIds,
						reason: "mixed_outcome",
					},
				});
				await saveEngineBatchState(projectRoot, state);
				appendJournalEvent(projectRoot, batchId, "batch.merge_blocked", {
					waveIndex: wave.index,
					failedTaskIds: strategyDecision.failedTaskIds,
					pendingTaskIds: strategyDecision.pendingTaskIds,
				});
				return {
					ok: false,
					exitCode: 1,
					batchId,
					error: "mixed_outcome_merge_blocked",
					failedTaskIds: strategyDecision.failedTaskIds,
					output: `${message}\n`,
				};
			}

			const mergeResult = await mergeWaveLanesToOrch({
				projectRoot,
				state,
				batchId,
				baseBranch,
				orchBranch,
				waveIndex: wave.index,
				finalizeAfterWaveMerge: maybeFinalizeAfterWaveMerge,
			});
			if (!mergeResult.ok) {
				return {
					ok: false,
					exitCode: 1,
					batchId,
					error: "merge_failed",
					output: mergeResult.error,
				};
			}

			if (mergeResult.finalized && mergeResult.finalizeResult) {
				return mergeResult.finalizeResult;
			}

			if (
				shouldAutoIntegrateAfterWave({
					config,
					waveIndex: wave.index,
					totalWaves: state.totalWaves,
				})
			) {
				const integrateResult = integrateOrchToBase({ projectRoot, batchId });
				appendJournalEvent(projectRoot, batchId, "integrate.started", {
					waveIndex: wave.index,
					mode: "auto_between_waves",
					ok: integrateResult.ok,
				});
			}
		}

		if (detectPostMergeLimboForResume({ projectRoot, state })) {
			const limboResult = tryFinalizePostMergeLimbo({
				projectRoot,
				state,
				batchId,
				orchBranch,
			});
			if (limboResult) {
				return limboResult;
			}
		}

		return finalizeBatchForIntegrate({
			projectRoot,
			state,
			batchId,
			orchBranch,
			resumed: false,
		});
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		state.endedAt = Date.now();
		state.lastError = message;
		transitionPhase(state, "failed", {
			projectRoot,
			batchId,
			extra: { error: message },
		});
		await saveEngineBatchState(projectRoot, state);
		removeAllMatrixSubLaneWorktrees(projectRoot, batchId);
		removeLaneWorktrees(projectRoot, batchId, maxLaneNumber);
		return { ok: false, exitCode: 1, batchId, error: message };
	}
}

