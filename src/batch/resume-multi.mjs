// @ts-nocheck
/**
 * Multi-task batch resume validation (TP-039) and execution (TP-040).
 */

import { loadSpineConfig } from "../config/spine-config-load.mjs";
import { DEFAULT_TASKS_ROOT } from "../config/spine-init-constants.mjs";
import { resolveTasksRoot } from "../config/spine-preflight-lib.mjs";
import { assessWaveMergeEligibility } from "./engine-scope.mjs";
import { classifyTaskDoneSemantics } from "./diagnosis-task-done.mjs";
import { mergeWaveLanesToOrch } from "./engine-lanes/merge.mjs";
import { recordResumePhaseTransition } from "./resume-common.mjs";
import { appendJournalEvent, readJournalEvents } from "./journal.mjs";
import {
	finalizeResumedBatchForIntegrate,
	maybeFinalizeAfterWaveMerge,
} from "./post-merge-limbo.mjs";
import {
	succeededWaveMergeIndices,
	waveTasksAllTerminal,
} from "./merge/wave-merge-state.mjs";
import { prepareOrphanResumeHandoff, terminateStaleDetachedEngine } from "./resume-engine.mjs";
import { journalHasTaskTerminalSuccess } from "./resume-validation.mjs";
import { laneDoneMarkerReadyForPromote } from "./journal-rebuild.mjs";
import {
	countPendingSegments,
	failBatchFromEngineError,
	loadSpineBatchState,
	recordBatchEnginePid,
	refreshLaneHeartbeatsOnResume,
	recordTaskSucceeded,
	saveSpineBatchState,
} from "./state.mjs";
import { executeResumeWave, resetFailedTasksForForceResume } from "./resume-multi-lanes.mjs";
import { validateMultiTaskResume } from "./resume-multi-validate.mjs";

export {
	assessRunningPhaseResumeEligibility,
	computePendingTasks,
	findResumableWave,
	validateMultiTaskResume,
} from "./resume-multi-validate.mjs";

/**
 * Heal stale non-terminal ownership rows before a forced resume handoff.
 *
 * SP-925 uses journal terminal-success evidence to keep completed tasks out of
 * the pending set. Apply that same evidence to the cache in the same handoff:
 * task + segment status, endedAt, and success counters must agree before the
 * resuming engine schedules more work. `.DONE` remains fail-closed: only a
 * marker on main or committed on the task's lane branch sets doneFileFound.
 *
 * @param {object} params
 * @param {string} params.projectRoot
 * @param {object} params.state
 * @param {object[]} params.journalEvents
 * @param {string|null} [params.tasksRoot]
 * @returns {{ reconciled: boolean, taskIds: string[] }}
 */
export function healForceResumeOwnershipCache({
	projectRoot,
	state,
	journalEvents = [],
	tasksRoot = null,
}) {
	const batchId = String(state?.batchId ?? "");
	if (!state || typeof state !== "object" || !batchId) {
		return { reconciled: false, taskIds: [] };
	}

	/** @type {string[]} */
	const healedTaskIds = [];
	for (const task of state.tasks ?? []) {
		const status = String(task?.status ?? "").toLowerCase();
		if (status !== "pending" && status !== "running") continue;
		if (!journalHasTaskTerminalSuccess(journalEvents, task.taskId)) continue;

		const terminalEvent = [...journalEvents].reverse().find(
			(event) =>
				(event.type === "lane.completed" || event.type === "task.completed") &&
				event.taskId === task.taskId,
		);
		const terminalTimestamp = Date.parse(String(terminalEvent?.timestamp ?? ""));
		const classified = classifyTaskDoneSemantics(task, {
			tasksRoot,
			projectRoot,
			batchId,
			lanes: state.lanes ?? [],
		});
		const doneFileFound =
			classified.doneOnMain === true ||
			laneDoneMarkerReadyForPromote({
				projectRoot,
				batchId,
				task,
				lanes: state.lanes ?? [],
				classified,
			});

		if (
			!recordTaskSucceeded(state, task.taskId, {
				doneFileFound,
				endedAt: Number.isFinite(terminalTimestamp) ? terminalTimestamp : Date.now(),
				exitReason: "done",
			})
		) {
			continue;
		}
		healedTaskIds.push(task.taskId);
	}

	return { reconciled: healedTaskIds.length > 0, taskIds: healedTaskIds };
}

/**
 * @param {object} params
 * @param {string} params.projectRoot
 * @param {boolean} [params.force]
 * @param {object} [params.resumeCheck]
 */
export async function resumeMultiTaskBatch({ projectRoot, force = false, resumeCheck = null }) {
	const check = resumeCheck ?? validateMultiTaskResume({ projectRoot, force });
	if (!check.ok) {
		return check;
	}

	const loaded = loadSpineBatchState(projectRoot);
	const state = loaded.raw;
	const phase = String(state.phase ?? "");
	const batchId = state.batchId;
	const baseBranch = state.baseBranch ?? "main";
	const orchBranch = state.orchBranch;
	const resumeForced = Boolean(force);
	const fromPhase = phase;

	const configResult = loadSpineConfig(projectRoot);
	const config = configResult.config ?? {};
	const tasksRootRel = config.paths?.tasksRoot ?? DEFAULT_TASKS_ROOT;
	const tasksRoot = resolveTasksRoot(projectRoot, configResult);

	if (phase === "failed" && force) {
		resetFailedTasksForForceResume({ state, pendingTasks: check.pendingTasks });
	}

	if (check.postMergeLimbo) {
		terminateStaleDetachedEngine({
			projectRoot,
			state,
			batchId,
			fromPhase: phase,
		});
		saveSpineBatchState(projectRoot, state, { bypassOwnerCheck: true });
		return finalizeResumedBatchForIntegrate({
			projectRoot,
			state,
			batchId,
			orchBranch,
			resumeForced: resumeForced,
		});
	}

	prepareOrphanResumeHandoff({
		projectRoot,
		state,
		batchId,
		fromPhase: phase,
		orphanResume: check.orphanResume,
		engineConfirmedDead: check.engineConfirmedDead,
	});

	if (resumeForced) {
		healForceResumeOwnershipCache({
			projectRoot,
			state,
			journalEvents: readJournalEvents(projectRoot, batchId),
			tasksRoot,
		});
	}

	const pendingSegments = countPendingSegments(state);

	try {
		state.phase = "running";
		state.endedAt = null;
		state.lastError = null;
		recordBatchEnginePid(state, process.pid);
		refreshLaneHeartbeatsOnResume(state);
		saveSpineBatchState(projectRoot, state);
		recordResumePhaseTransition(projectRoot, batchId, fromPhase, "running", {
			resumeForced,
			pendingSegments,
			repairedLanes: [],
			pendingTaskIds: check.pendingTasks.map((task) => task.taskId),
			resumableWave: check.resumableWave,
		});

		const events = readJournalEvents(projectRoot, batchId);
		let batchAborted = false;
		const startWave = check.resumableWave ?? 0;
		const wavePlan = state.wavePlan ?? [];
		state.mergeResults = state.mergeResults ?? [];
		const succeededMerges = succeededWaveMergeIndices(state);

		for (let waveIndex = startWave; waveIndex < wavePlan.length; waveIndex++) {
			state.currentWaveIndex = waveIndex;
			saveSpineBatchState(projectRoot, state);

			if (succeededMerges.has(waveIndex) && waveTasksAllTerminal(state, waveIndex)) {
				continue;
			}

			const waveTaskIds = wavePlan[waveIndex] ?? [];
			const waveOutcome = await executeResumeWave({
				projectRoot,
				state,
				batchId,
				config,
				tasksRootRel,
				waveIndex,
				waveTaskIds,
				events,
			});

			if (!waveOutcome.ok) {
				return waveOutcome.result;
			}
			if (waveOutcome.batchAborted) {
				batchAborted = true;
			}

			const waveResults = waveOutcome.waveResults;
			if (batchAborted) {
				const abortedTask = state.tasks.find((task) => task.status === "aborted");
				state.endedAt = Date.now();
				state.lastError = "batch aborted";
				state.phase = "aborted";
				saveSpineBatchState(projectRoot, state);
				return {
					ok: false,
					exitCode: 1,
					batchId,
					error: "aborted",
					taskId: abortedTask?.taskId,
					output: "Batch aborted.\n",
				};
			}

			const failed = waveResults.filter((result) => !result.ok);
			if (failed.length > 0) {
				const first = failed[0];
				state.endedAt = Date.now();
				state.lastError = first.output?.slice(0, 500) ?? first.error ?? "worker failed";
				state.phase = "failed";
				saveSpineBatchState(projectRoot, state);
				return {
					ok: false,
					exitCode: 1,
					batchId,
					taskId: first.taskId,
					error: first.error ?? "worker_failed",
					output: first.output ?? state.lastError,
				};
			}

			const alreadyMerged = (state.mergeResults ?? []).some(
				(entry) => entry.waveIndex === waveIndex && entry.status === "succeeded",
			);
			if (alreadyMerged) {
				continue;
			}

			const mergeEligibility = assessWaveMergeEligibility(state, waveIndex);
			if (!mergeEligibility.ok) {
				state.endedAt = Date.now();
				state.lastError = mergeEligibility.message?.slice(0, 500) ?? "mixed_outcome";
				state.phase = "failed";
				saveSpineBatchState(projectRoot, state);
				appendJournalEvent(projectRoot, batchId, "batch.merge_blocked", {
					waveIndex,
					failedTaskIds: mergeEligibility.failedTaskIds,
					pendingTaskIds: mergeEligibility.pendingTaskIds,
				});
				return {
					ok: false,
					exitCode: 1,
					batchId,
					error: "mixed_outcome_merge_blocked",
					failedTaskIds: mergeEligibility.failedTaskIds,
					output: `${mergeEligibility.message}\n`,
				};
			}

			const mergeResult = await mergeWaveLanesToOrch({
				projectRoot,
				state,
				batchId,
				baseBranch,
				orchBranch,
				waveIndex,
				resumed: true,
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
		}

		return finalizeResumedBatchForIntegrate({
			projectRoot,
			state,
			batchId,
			orchBranch,
			resumeForced: resumeForced,
		});
	} catch (err) {
		/** @type {{ taskId?: string, laneNumber?: number }} */
		const ctx = err && typeof err === "object" ? err : {};
		failBatchFromEngineError({
			projectRoot,
			state,
			batchId,
			error: err,
			taskId: ctx.taskId ?? null,
			laneNumber: ctx.laneNumber ?? null,
		});
		const message = err instanceof Error ? err.message : String(err);
		return {
			ok: false,
			exitCode: 1,
			batchId,
			taskId: ctx.taskId,
			error: "engine_crashed",
			output: message,
		};
	}
}
