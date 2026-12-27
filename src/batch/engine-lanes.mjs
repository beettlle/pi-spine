/**
 * Lane task execution facade — re-exports split modules and phase transitions.
 *
 * Cycle-free ownership (#267 / SP-736): this facade participates in no batch import
 * cycle and must stay that way. It must not import from the resume/limbo/reconcile
 * cluster (resume-multi.mjs, post-merge-limbo.mjs, reconcile*.mjs, gate.mjs) —
 * resume entry points (resume.mjs) import this facade, never the reverse. Lane-phase
 * helpers live under engine-lanes/* leaves (queue, merge, review, matrix, commit,
 * orch-sync). `tests/arch/import-cycles.test.mjs` enforces this with an empty
 * ALLOWED_CLUSTER_CYCLES.
 */

import fs from "node:fs";
import path from "node:path";
import { loadTaskFileScopePaths, recordLaneTaskMetric, recordPromptParseFailure } from "./engine-lanes/queue.mjs";
import { appendJournalEvent } from "./journal.mjs";
import { commitLaneAndValidateWorktree } from "./engine-lanes/commit.mjs";
import { recordTaskFailureSalvage } from "./salvage.mjs";
import { saveEngineBatchState } from "./pause.mjs";
import {
	recordTaskSucceeded,
	recordTaskTransition,
	recomputeTaskCounters,
	updateSegmentForTask,
} from "./state.mjs";
import { runWorker } from "./worker-host.mjs";
import { runCodeReviewPhase, runFinalReviewPhase, runPlanReviewPhase } from "./engine-lanes/review.mjs";
import { ensureLaneSyncedForSharedScopeDeps } from "./engine-lanes/orch-sync.mjs";
import { resolveWorktreeSetupIgnorePaths } from "../config/spine-config-load.mjs";
import { resolveWorkerBackend } from "../config/worker-backend.mjs";
import { acquireLaneSlot, loadMatrixTaskRows, releaseLaneSlot } from "./engine-lanes/matrix.mjs";
import { runMatrixTaskOnLane } from "./engine-lanes/matrix-run.mjs";
import { runWithQuotaFallback } from "./engine-lanes/quota-fallback-run.mjs";
import { applyTaskReviewProfile, prepareWorkerAttempt } from "./engine-lanes/task-agent-profile.mjs";

export { buildTasksAndLanesFromPlan, loadTaskFileScopePaths, skipTaskDoneOnDisk } from "./engine-lanes/queue.mjs";

export {
	buildFinalReviewArtifactPath,
	parseFinalReviewVerdict,
	shouldRunCodeReview,
	shouldRunFinalReview,
	runEngineFinalReview,
	runEngineCodeReview,
	runEnginePlanReview,
} from "./engine-lanes/review.mjs";

export {
	mergeLaneToOrch,
	mergeWaveLanesToOrch,
	resolveRulesManifestIntegrateDrift,
	tryAutoResolveMergeConflicts,
} from "./engine-lanes/merge.mjs";

export { syncLaneWorktreeFromOrch } from "./worktree.mjs";
export { collectSharedScopeSatisfiedDeps, ensureLaneSyncedForSharedScopeDeps } from "./engine-lanes/orch-sync.mjs";

export {
	acquireLaneSlot,
	aggregateMatrixOutcomes,
	isMatrixSubLaneWorktreeDir,
	loadMatrixTaskRows,
	matrixSubLaneBranch,
	matrixWorktreeDir,
	matrixWorktreePath,
	provisionMatrixSubLaneWorktree,
	releaseLaneSlot,
	removeAllMatrixSubLaneWorktrees,
	removeMatrixSubLaneWorktree,
	runConcurrent,
	runMatrixSubLaneSetupHook,
	runShellInDir,
} from "./engine-lanes/matrix.mjs";

export { runMatrixTaskOnLane, runMatrixSubLane } from "./engine-lanes/matrix-run.mjs";

export { transitionPhase } from "./engine-lanes/phase.mjs";

/**
 * Run one task on its lane: file-scope load, matrix fan-out, or the single
 * worker path (SP-770 typing).
 *
 * @param {object} params
 * @param {string} params.projectRoot
 * @param {Record<string, any>} params.state
 * @param {string} params.batchId
 * @param {string} [params.baseBranch]
 * @param {Record<string, any>} params.config
 * @param {Record<string, any>} params.task
 * @param {Record<string, any>} params.lane
 * @param {string} params.taskFolderRel
 * @param {string} params.laneCorrelationId
 * @param {((taskFolderInWorktree: string) => void) | undefined} [params.stripDoneBeforeLaneCommit] test-injected seam (SP-1023); production omits
 * @returns {Promise<{ ok: boolean, [key: string]: any }>}
 */
export async function runTaskOnLane({
	projectRoot,
	state,
	batchId,
	baseBranch,
	config,
	task,
	lane,
	taskFolderRel,
	laneCorrelationId,
	stripDoneBeforeLaneCommit,
}) {
	const scopeResult = loadTaskFileScopePaths(path.join(projectRoot, taskFolderRel));
	if (!scopeResult.ok) {
		return recordPromptParseFailure({
			projectRoot,
			state,
			batchId,
			task,
			lane,
			laneCorrelationId,
			scopeResult,
			config,
			taskFolderPath: path.join(projectRoot, taskFolderRel),
		});
	}
	const fileScopePaths = scopeResult.fileScopePaths;

	// Matrix tasks fan out into per-row lane-pool competitors (SP-697 / #228,
	// supersedes the SP-690 nested throttle). The parent lane is NOT held during
	// the sweep: each active row acquires a slot from the global pool inside
	// runMatrixTaskOnLane. Non-matrix tasks hold one slot for their whole
	// duration below, so rows and sibling lanes compete for the same pool and
	// global in-flight workers never exceed `lanes.maxParallel`.
	const matrixRows = loadMatrixTaskRows(path.join(projectRoot, taskFolderRel));
	if (matrixRows) {
		/** @type {{ maxParallel: number } & Record<string, any>} */
		const matrixParams = {
			projectRoot,
			state,
			batchId,
			baseBranch,
			config,
			task,
			lane,
			taskFolderRel,
			laneCorrelationId,
			fileScopePaths,
			matrix: matrixRows,
			maxParallel: config?.lanes?.maxParallel ?? 1,
		};
		return runMatrixTaskOnLane(matrixParams);
	}

	const laneSlot = await acquireLaneSlot(state, config?.lanes?.maxParallel ?? 1);
	try {
		// SP-809 (#329): single-hop quota fallback retry wraps the lane run.
		return await runWithQuotaFallback(() => runNonMatrixTaskOnLane({
			projectRoot,
			state,
			batchId,
			baseBranch,
			config,
			task,
			lane,
			taskFolderRel,
			laneCorrelationId,
			fileScopePaths,
			stripDoneBeforeLaneCommit,
		}), { projectRoot, batchId, state, taskId: task.taskId, config, workerBackend: resolveWorkerBackend(config) });
	} finally {
		releaseLaneSlot(state, laneSlot);
	}
}

/**
 * Single-worker (non-matrix) lane task path. Caller holds a global lane slot
 * for the duration of this call.
 *
 * @param {object} params
 * @param {string} params.projectRoot
 * @param {Record<string, any>} params.state
 * @param {string} params.batchId
 * @param {string} [params.baseBranch]
 * @param {Record<string, any>} params.config
 * @param {Record<string, any>} params.task
 * @param {Record<string, any>} params.lane
 * @param {string} params.taskFolderRel
 * @param {string} params.laneCorrelationId
 * @param {string[]} params.fileScopePaths
 * @param {((taskFolderInWorktree: string) => void) | undefined} [params.stripDoneBeforeLaneCommit] test-injected strip-DONE seam (SP-1023)
 * @returns {Promise<{ ok: boolean, [key: string]: any }>}
 */
async function runNonMatrixTaskOnLane({
	projectRoot,
	state,
	batchId,
	baseBranch,
	config,
	task,
	lane,
	taskFolderRel,
	laneCorrelationId,
	fileScopePaths,
	stripDoneBeforeLaneCommit,
}) {
	const taskId = task.taskId;
	const laneNumber = lane.laneNumber;
	const wt = lane.worktreePath;
	const taskBranch = lane.branch;
	const taskFolderInWorktree = path.join(wt, taskFolderRel);
	const syncResult = ensureLaneSyncedForSharedScopeDeps({
		projectRoot,
		state,
		taskId,
		fileScopePaths,
		worktreePath: wt,
		config,
	});
	if (!syncResult.ok) {
		task.status = "failed";
		task.endedAt = Date.now();
		task.exitReason = "orch_sync_failed";
		if (!task.startedAt) task.startedAt = Date.now();
		updateSegmentForTask(state, taskId, "failed");
		recomputeTaskCounters(state);
		await saveEngineBatchState(projectRoot, state);
		appendJournalEvent(projectRoot, batchId, "lane.orch_sync_failed", {
			taskId,
			laneNumber,
			laneId: lane.laneId,
			correlationId: laneCorrelationId,
			error: syncResult.error,
			sharedDeps: syncResult.sharedDeps,
		});
		appendJournalEvent(projectRoot, batchId, "task.failed", {
			taskId,
			laneNumber,
			laneId: lane.laneId,
			correlationId: laneCorrelationId,
			classification: "orch_sync_failed",
			exitCode: 1,
			output: syncResult.error,
		});
		recordLaneTaskMetric({
			projectRoot,
			batchId,
			task,
			config,
			taskFolder: taskFolderInWorktree,
		});
		return {
			ok: false,
			workerResult: {
				ok: false,
				classification: "orch_sync_failed",
				output: syncResult.error,
				exitCode: 1,
			},
		};
	}
	if (syncResult.synced) {
		appendJournalEvent(projectRoot, batchId, "lane.orch_synced", {
			taskId,
			laneNumber,
			laneId: lane.laneId,
			correlationId: laneCorrelationId,
			orchBranch: state.orchBranch,
			headSha: syncResult.headSha,
			sharedDeps: syncResult.sharedDeps,
		});
	}

	task.status = "running";
	if (!task.startedAt) task.startedAt = Date.now();
	updateSegmentForTask(state, taskId, "running");
	await saveEngineBatchState(projectRoot, state);
	// SP-835 (#340): per-attempt worker profile/thinking. runWithQuotaFallback re-enters this function on a retry, so a hop is re-resolved.
	const attempt = prepareWorkerAttempt({ projectRoot, state, batchId, config, task, lane, taskFolderInWorktree, laneCorrelationId });
	appendJournalEvent(projectRoot, batchId, "task.started", {
		taskId,
		laneNumber,
		laneId: lane.laneId,
		correlationId: laneCorrelationId,
		...attempt.startedPayload,
	});

	const workerResult = /** @type {any} */ (await runWorker({
		worktreePath: wt,
		taskFolder: taskFolderInWorktree,
		projectRoot,
		batchId,
		laneNumber,
		taskId,
		laneBranch: taskBranch,
		laneCorrelationId,
		fileScopePaths,
		config,
		extraEnv: attempt.extraEnv,
		// Fire-and-forget saves (SP-797 / #302): the host never awaits these callbacks.
		// Safe — the save serializes live state at lock-acquire time, never a stale snapshot.
		onHeartbeat: async (timestamp) => {
			lane.lastHeartbeatAt = timestamp;
			await saveEngineBatchState(projectRoot, state);
		},
		onWorkerPid: async (pid) => {
			if (pid > 0) {
				lane.workerPid = pid;
				await saveEngineBatchState(projectRoot, state);
			}
		},
	}));

	if (!workerResult.ok) {
		const doneOnDisk = fs.existsSync(path.join(taskFolderInWorktree, ".DONE"));
		const orphanSalvage =
			doneOnDisk &&
			(workerResult.doneFound === true || workerResult.classification === "stall_timeout");
		if (orphanSalvage) {
			appendJournalEvent(projectRoot, batchId, "worker.orphan_salvaged", {
				taskId,
				laneNumber,
				laneId: lane.laneId,
				correlationId: laneCorrelationId,
				classification: workerResult.classification ?? "worker_failed",
				doneOnDisk: true,
			});
			if (lane.workerPid) {
				delete lane.workerPid;
				await saveEngineBatchState(projectRoot, state);
			}
		} else {
			const aborted = workerResult.classification === "aborted";
			appendJournalEvent(projectRoot, batchId, "lane.died", {
				laneNumber,
				laneId: lane.laneId,
				taskId,
				correlationId: laneCorrelationId,
				reason: workerResult.classification ?? "worker_failed",
			});
			task.status = aborted ? "aborted" : "failed";
			task.endedAt = Date.now();
			task.exitReason = workerResult.classification ?? "worker_failed";
			updateSegmentForTask(state, taskId, aborted ? "aborted" : "failed");
			recomputeTaskCounters(state);
			await saveEngineBatchState(projectRoot, state);
			if (!aborted) {
				const salvageFields = recordTaskFailureSalvage({
					projectRoot,
					batchId,
					laneNumber,
					laneId: lane.laneId,
					taskId,
					correlationId: laneCorrelationId,
					worktreePath: wt,
					fileScopePaths,
					taskFolder: taskFolderInWorktree,
					workerResult,
					config,
					batchPhase: state.phase,
					taskBranch,
				});
				appendJournalEvent(projectRoot, batchId, "task.failed", {
					taskId,
					laneNumber,
					laneId: lane.laneId,
					correlationId: laneCorrelationId,
					...workerResult,
					...salvageFields,
				});
			}
			recordLaneTaskMetric({
				projectRoot,
				batchId,
				task,
				config,
				taskFolder: taskFolderInWorktree,
			});
			return { ok: false, aborted, workerResult };
		}
	}

	if (lane.workerPid) {
		delete lane.workerPid;
		await saveEngineBatchState(projectRoot, state);
	}

	appendJournalEvent(projectRoot, batchId, "lane.completed", {
		laneNumber,
		laneId: lane.laneId,
		taskId,
		correlationId: laneCorrelationId,
	});

	// SP-834 (#355): per-task effective reviewer config; blocked pairings fail before any spawn.
	const reviewProfile = await applyTaskReviewProfile({
		projectRoot, state, batchId, config, task, lane, taskFolderInWorktree, laneCorrelationId,
	});
	if (!reviewProfile.ok) return reviewProfile;
	const reviewConfig = reviewProfile.config;

	const planReview = await runPlanReviewPhase({
		projectRoot,
		state,
		batchId,
		config: reviewConfig,
		task,
		lane,
		taskFolderInWorktree,
		wt,
		taskBranch,
		laneCorrelationId,
		fileScopePaths,
	});
	if (!planReview.ok) {
		return planReview;
	}

	const codeReview = await runCodeReviewPhase({
		projectRoot,
		state,
		batchId,
		config: reviewConfig,
		task,
		lane,
		taskFolderInWorktree,
		wt,
		taskBranch,
		laneCorrelationId,
		fileScopePaths,
	});
	if (!codeReview.ok) {
		return codeReview;
	}

	const finalReview = await runFinalReviewPhase({
		projectRoot,
		state,
		batchId,
		config: reviewConfig,
		task,
		lane,
		taskFolderInWorktree,
		wt,
		taskBranch,
		laneCorrelationId,
		fileScopePaths,
		baseBranch,
	});
	if (!finalReview.ok) {
		return finalReview;
	}

	stripDoneBeforeLaneCommit?.(taskFolderInWorktree); // SP-1023 (#318): test-injected strip-DONE seam; production keeps .DONE intact

	const ignorePatterns = resolveWorktreeSetupIgnorePaths(config);
	const commitResult = commitLaneAndValidateWorktree({
		worktreePath: wt,
		taskBranch,
		taskId,
		batchId,
		taskFolder: taskFolderInWorktree,
		projectRoot,
		fileScopePaths,
		ignorePatterns,
		task,
		lane,
		laneNumber,
		laneCorrelationId,
		state,
		config,
	});
	if (!commitResult.ok) {
		return {
			ok: false,
			error: commitResult.error,
			output: commitResult.output,
		};
	}
	const { laneCommit } = commitResult;

	recordTaskSucceeded(state, taskId, { exitReason: "done", doneFileFound: true });
	recordTaskTransition({
		projectRoot,
		state,
		journalType: "task.completed",
		journalPayload: {
			taskId,
			laneNumber,
			laneId: lane.laneId,
			correlationId: laneCorrelationId,
		},
	});
	recordLaneTaskMetric({
		projectRoot,
		batchId,
		task,
		config,
		taskFolder: taskFolderInWorktree,
	});

	return { ok: true, laneCommit };
}
