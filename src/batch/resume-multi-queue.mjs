// @ts-nocheck
/**
 * VL slot-pool wiring for multi-task resume waves (SP-899 / #358 partial).
 *
 * Replaces the pre-#358 sticky per-lane resume queues (`Promise.all` across
 * `task.laneNumber` lane queues — the same barrier pattern the engine tick
 * loop had): on resume after pause/orphan, remaining ready virtual lanes
 * (VLs) dispatch onto free physical slots `1..lanes.maxParallel` using the
 * SP-897 helper API (`createVlSlotPool` / `selectReadyVl`) — the same rules
 * as the SP-903 start path (`engine-lanes/vl-wave-dispatch.mjs`):
 *
 * 1. `lanes.maxParallel` caps in-flight VLs via the physical slot pool.
 * 2. Two scope-overlapping VLs never run concurrently (`selectReadyVl`
 *    skips blockers; a freed slot journals `lane.slot_conflict_wait`).
 * 3. Same-VL serial ordering: a VL holds at most one slot; its remaining
 *    tasks drain serially behind the running task (mid-run steal across a
 *    VL queue stays out of scope, #358).
 * 4. No tick barriers: a VL that finishes early frees its slot immediately
 *    for the next dispatchable VL (uneven completion).
 *
 * Resume has no persisted `wave.laneAssignments` (planner-only field), so
 * ready VLs are rebuilt from packet file scopes with the planner's own
 * greedy packing predicate (`fileScopesOverlap` via `scopesOverlap`): tasks
 * whose scopes overlap share one VL/serial queue; disjoint tasks get
 * separate VLs and may run in parallel on different slots. Tasks whose
 * packet scope cannot be re-read dispatch with empty scopes (never overlap
 * — resume must not silently drop tasks the way the start path skips them).
 *
 * VL→slot binding (merge affinity): merge keys off
 * `task.laneNumber === lane.laneNumber`, so a re-run task rebinds to its
 * dispatch slot before the run persists state (SP-903 pattern). Already
 * complete tasks keep their sticky lane — their committed evidence lives on
 * that lane's branch. Running tasks with a live sticky-lane worker fail closed
 * instead of being re-homed or started twice (#426).
 */

import path from "node:path";
import crypto from "node:crypto";
import {
	loadResumeFileScopePaths,
	resolveTaskFolderInWorktree,
	taskAlreadyComplete,
	taskTerminalSuccessInBatch,
} from "./resume-common.mjs";
import { appendJournalEvent } from "./journal.mjs";
import { rebindTasksToLane } from "./engine-scope.mjs";
import { laneTaskBranch } from "./worktree.mjs";
import { isTaskResumable } from "./resume-multi-validate.mjs";
import {
	markTaskCompleteFromDisk,
	runResumedTaskOnLane,
} from "./resume-multi-lanes.mjs";
import { runWithQuotaFallback } from "./engine-lanes/quota-fallback-run.mjs";
import {
	buildConflictWaitPayload,
	createVlSlotPool,
	selectReadyVl,
	scopesOverlap,
	VL_SLOT_CONFLICT_WAIT_EVENT,
} from "./engine-lanes/vl-slot-dispatch.mjs";
import { resolveWorkerBackend } from "../config/worker-backend.mjs";
import { isProcessAlive } from "../process/liveness.mjs";

/**
 * Build resume VL queue entries for one wave and run them through the
 * physical slot pool.
 *
 * Classification (per wave task, same filters as the sticky queue):
 * terminal-success tasks skip; already-complete tasks queue a disk-marking
 * run on their sticky lane; non-resumable tasks skip; remaining resumable
 * tasks greedy-pack into VLs by file-scope overlap and dispatch onto free
 * slots.
 *
 * @param {object} params
 * @returns {Promise<{ ok: true, waveResults: object[], batchAborted: boolean } | { ok: false, result: object }>}
 */
export async function executeResumeWave({
	projectRoot,
	state,
	batchId,
	config,
	tasksRootRel,
	waveIndex,
	waveTaskIds,
	events,
}) {
	const lanes = state.lanes ?? [];
	// Slot pool positions map onto provisioned lanes in laneNumber order, so
	// slot N always resolves to a real lane even when legacy state provisioned
	// fewer lanes than the current config maxParallel.
	const provisionedLanes = [...lanes].sort(
		(a, b) => Number(a?.laneNumber ?? 0) - Number(b?.laneNumber ?? 0),
	);
	let batchAborted = false;

	/**
	 * Ready VL entries in dispatch-priority (wave) order.
	 *
	 * @type {Array<{ vlId: string, scopes: string[], tasks: Array<{ taskId: string, bindsSlot: boolean, run: (slotLane: object, slotCorrelationId: string) => Promise<object> }> }>}
	 */
	const vlQueue = [];

	/**
	 * Resumable-task run: single-hop quota fallback retry (SP-809) wraps the
	 * resumed lane run; an aborted result flags the batch (abort short-
	 * circuit) exactly like the sticky queue did.
	 *
	 * @param {object} task
	 * @param {string} taskFolderRel
	 * @returns {(slotLane: object, slotCorrelationId: string) => Promise<object>}
	 */
	const makeResumableRun = (task, taskFolderRel) => async (slotLane, slotCorrelationId) =>
		runWithQuotaFallback(
			() =>
				runResumedTaskOnLane({
					projectRoot,
					state,
					batchId,
					config,
					task,
					lane: slotLane,
					taskFolderRel,
					laneCorrelationId: slotCorrelationId,
				}),
			{
				projectRoot,
				batchId,
				state,
				taskId: task.taskId,
				config,
				workerBackend: resolveWorkerBackend(config),
			},
		).then((result) => {
			if (result?.aborted) batchAborted = true;
			return result;
		});

	for (const taskId of waveTaskIds) {
		const task = (state.tasks ?? []).find((entry) => entry?.taskId === taskId);
		if (!task) continue;

		const stickyLane = lanes.find((entry) => entry.laneNumber === task.laneNumber);
		if (!stickyLane) {
			return {
				ok: false,
				result: {
					ok: false,
					exitCode: 1,
					batchId,
					taskId,
					error: "lane_not_found",
					output: `No lane assigned for task ${taskId} (lane ${task.laneNumber}).\n`,
				},
			};
		}

		const taskFolderRel = task.taskFolder
			? path.isAbsolute(task.taskFolder)
				? path.relative(projectRoot, task.taskFolder)
				: task.taskFolder
			: path.join(tasksRootRel, `${taskId}-smoke`);
		const taskFolderInWorktree = resolveTaskFolderInWorktree({
			projectRoot,
			task,
			lane: stickyLane,
			tasksRootRel,
			batchId,
		});
		const laneCorrelationId = stickyLane.correlationId ?? crypto.randomUUID();
		stickyLane.correlationId = laneCorrelationId;

		if (
			taskTerminalSuccessInBatch({
				events,
				task,
				taskFolder: taskFolderInWorktree,
			})
		) {
			continue;
		}

		if (taskAlreadyComplete({ taskFolder: taskFolderInWorktree, events, task })) {
			// Disk-marking run on the sticky lane: evidence and committed work
			// live on that lane's branch, so no VL→slot rebind. Empty scopes —
			// a complete-marking never conflicts with running work.
			vlQueue.push({
				vlId: `vl-resume-done:${taskId}`,
				scopes: [],
				tasks: [
					{
						taskId,
						bindsSlot: false,
						run: async () =>
							markTaskCompleteFromDisk({
								projectRoot,
								state,
								batchId,
								config,
								task,
								lane: stickyLane,
								taskBranch: stickyLane.branch ?? laneTaskBranch(batchId, stickyLane.laneNumber),
								taskFolderInWorktree,
								laneCorrelationId,
							}),
					},
				],
			});
			continue;
		}

		if (!isTaskResumable(state, task)) {
			continue;
		}

		// A paused/failed force handoff can leave the original lane worker alive
		// even after its engine is terminated. Rebinding that running task to a VL
		// slot would start a second worker while the original still owns the
		// attempt (#426). Orphan handoff has already cleared dead worker PIDs, so a
		// live sticky-lane PID is positive evidence that resume must fail closed.
		const workerPid = Number(stickyLane.workerPid);
		if (
			String(task.status ?? "").toLowerCase() === "running" &&
			Number.isFinite(workerPid) &&
			workerPid > 0 &&
			isProcessAlive(workerPid)
		) {
			appendJournalEvent(projectRoot, batchId, "task.resume_rehome_blocked", {
				taskId,
				laneNumber: stickyLane.laneNumber,
				laneId: stickyLane.laneId,
				waveIndex,
				workerPid,
				reason: "live_in_progress_worker",
			});
			const output =
				`Task ${taskId} is still running on lane ${stickyLane.laneNumber} with live worker PID ${workerPid}. ` +
				"Refusing to re-home it or start a second worker. Wait for the original worker to finish, or stop it before resuming again.\n";
			return {
				ok: false,
				result: {
					ok: false,
					exitCode: 1,
					batchId,
					taskId,
					laneNumber: stickyLane.laneNumber,
					error: "live_task_resume_blocked",
					output,
				},
			};
		}

		// Resumable task: greedy-pack into the first VL whose scopes overlap
		// (planner packing predicate), else open a new VL. Tasks whose packet
		// scope cannot be re-read dispatch with empty scopes rather than
		// being dropped from the wave.
		const scopeResult = loadResumeFileScopePaths(path.join(projectRoot, taskFolderRel));
		const scopes = scopeResult.ok ? scopeResult.fileScopePaths ?? [] : [];
		const targetVl = vlQueue.find((vl) => scopesOverlap(scopes, vl.scopes));
		const queuedTask = {
			taskId,
			bindsSlot: true,
			run: makeResumableRun(task, taskFolderRel),
		};
		if (targetVl) {
			targetVl.tasks.push(queuedTask);
			for (const scope of scopes) {
				if (!targetVl.scopes.includes(scope)) targetVl.scopes.push(scope);
			}
		} else {
			vlQueue.push({
				vlId: `vl-resume:${taskId}`,
				scopes: [...scopes],
				tasks: [queuedTask],
			});
		}
	}

	const slotPool = createVlSlotPool(
		// `lanes.maxParallel` caps in-flight VLs; the pool never exceeds the
		// provisioned lanes so a slot always maps to a lane worktree (resumed
		// batches may predate a maxParallel increase — fail closed to the
		// provisioned lanes instead of dispatching into a missing worktree).
		Math.min(config?.lanes?.maxParallel ?? 1, Math.max(1, provisionedLanes.length)),
	);
	/** @type {typeof vlQueue} */
	const readyVls = [...vlQueue];
	/** @type {Array<{ vlId: string, scopes: string[], tasks: unknown[] }>} */
	const runningVls = [];
	/** @type {Set<Promise<object[]>>} */
	const inFlightVls = new Set();
	/** @type {object[]} */
	const waveResults = [];
	/** @type {Error | null} */
	let runError = null;

	/**
	 * Free a VL's slot, drop it from the running set, collect its results,
	 * and surface a thrown run error (first error wins) without rejecting
	 * the tracked completion.
	 */
	const settleVlSlot = (vl, slot, completion, results, error) => {
		slotPool.release(slot);
		const runningIndex = runningVls.indexOf(vl);
		if (runningIndex >= 0) runningVls.splice(runningIndex, 1);
		inFlightVls.delete(completion);
		if (error && !runError) runError = error;
		if (Array.isArray(results)) waveResults.push(...results);
		return results;
	};

	/**
	 * Run one VL's serial task queue on the physical lane bound to `slot`.
	 * Aborts (and a prior run error) short-circuit the queue's remaining
	 * tasks; a thrown run error rejects and is converted to a batch engine
	 * error by the settle handler.
	 *
	 * @returns {Promise<object[]>}
	 */
	const runVlOnSlot = async (vl, slot) => {
		const slotLane = provisionedLanes[slot - 1] ?? null;
		if (!slotLane) throw new Error(`no lane provisioned for slot ${slot} (resume dispatch)`);

		// VL→slot bind (SP-903 pattern): merge (and downstream resume/
		// dashboard consumers) key off `task.laneNumber`, so the runtime
		// binding must replace the plan-time sticky value before any run
		// persists state. The helper also moves the task out of the sticky
		// lane's `taskIds`; batch-state validation rejects the mismatch (#397).
		// Already-complete tasks keep their sticky lane.
		rebindTasksToLane({
			state,
			taskIds: vl.tasks.filter((queued) => queued.bindsSlot).map((queued) => queued.taskId),
			laneNumber: slotLane.laneNumber,
		});
		const slotCorrelationId = slotLane.correlationId ?? crypto.randomUUID();
		slotLane.correlationId = slotCorrelationId;

		if (vl.tasks.length > 1) {
			appendJournalEvent(projectRoot, batchId, "lane.tasks_serialized", {
				laneNumber: slotLane.laneNumber,
				laneId: slotLane.laneId,
				waveIndex,
				taskIds: vl.tasks.map((queued) => queued.taskId),
				correlationId: slotCorrelationId,
			});
		}

		/** @type {object[]} */
		const results = [];
		for (const queued of vl.tasks) {
			if (batchAborted || runError) return results;
			results.push(await queued.run(slotLane, slotCorrelationId));
		}
		return results;
	};

	while (readyVls.length > 0 || inFlightVls.size > 0) {
		if (!batchAborted && !runError && readyVls.length > 0) {
			const slot = slotPool.tryAcquire();
			if (slot !== null) {
				const selection = selectReadyVl(readyVls, runningVls);
				if (selection.status === "dispatch" && selection.vl) {
					const vl = selection.vl;
					const readyIndex = readyVls.indexOf(vl);
					if (readyIndex >= 0) readyVls.splice(readyIndex, 1);
					runningVls.push(vl);
					/** @type {Promise<object[]>} */
					const completion = runVlOnSlot(vl, slot).then(
						(outcome) => settleVlSlot(vl, slot, completion, outcome),
						(error) =>
							settleVlSlot(
								vl,
								slot,
								completion,
								[],
								error instanceof Error ? error : new Error(String(error)),
							),
					);
					inFlightVls.add(completion);
					continue;
				}
				// Slot free but no dispatchable VL: scope conflicts or same-VL
				// serial queues are journalable (SP-897 payload).
				if (selection.status === "conflict-wait") {
					appendJournalEvent(
						projectRoot,
						batchId,
						VL_SLOT_CONFLICT_WAIT_EVENT,
						buildConflictWaitPayload({
							slot,
							blocked: selection.blocked,
							waitingOn: selection.waitingOn,
							runningVlIds: runningVls.map((running) => running.vlId ?? null),
							readyCount: readyVls.length,
						}),
					);
				}
				slotPool.release(slot);
			}
		}

		if (inFlightVls.size > 0) {
			// Slot pool full (or nothing dispatchable): wait for a running VL
			// to free its slot, then re-select.
			await Promise.race([...inFlightVls]);
		} else if (readyVls.length === 0 || batchAborted || runError) {
			break;
		}
	}

	if (runError) {
		// Preserve the sticky-queue contract: a thrown run error propagates to
		// resume-multi's engine error handler (failBatchFromEngineError) after
		// in-flight VLs drain.
		throw runError;
	}
	return { ok: true, waveResults, batchAborted };
}
