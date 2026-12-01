/**
 * Wave-level VL slot-pool dispatch (SP-903 / #358).
 *
 * Replaces the engine's in-wave tick barrier: instead of running each
 * planner tick to a `Promise.all` stop, a physical slot pool of
 * `1..lanes.maxParallel` starts the next ready virtual lane (VL) whenever a
 * slot frees and the VL's scopes do not overlap currently running work.
 * Planner `ticks` stay plan-preview-only.
 *
 * Guarantees (locked by the SP-897 helper, re-checked at dispatch time):
 *
 * 1. `lanes.maxParallel` caps in-flight VLs via `createVlSlotPool`.
 * 2. Two scope-overlapping VLs never run concurrently (`selectReadyVl`
 *    skips blockers; the freed slot journals a `lane.slot_conflict_wait`).
 * 3. Same-VL tasks stay serial on the lane bound to the VL's slot — a VL
 *    holds at most one slot at a time.
 * 4. Wave barrier and merge eligibility stay with the engine caller: this
 *    module returns after every dispatched VL settles.
 *
 * VL→slot binding updates `task.laneNumber` to the physical slot before the
 * first run persists state, so merge lane-branch affinity matches the
 * runtime binding (SP-898 hardens persistence/consumer semantics).
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { appendJournalEvent } from "../journal.mjs";
import { adoptPauseIfRequested } from "../pause.mjs";
import { applyVlSlotLaneBinding } from "../engine-scope.mjs";
import { loadTaskFileScopePaths, runTaskOnLane, skipTaskDoneOnDisk } from "../engine-lanes.mjs";
import {
	buildConflictWaitPayload,
	createVlSlotPool,
	selectReadyVl,
	VL_SLOT_CONFLICT_WAIT_EVENT,
} from "./vl-slot-dispatch.mjs";

/**
 * One dispatch-ready virtual lane for a wave.
 *
 * @typedef {import("./vl-slot-dispatch.mjs").VlDispatchEntry} WaveVlEntry
 */

/**
 * Concrete VL entry built by `buildWaveVlQueue` (strict field shapes —
 * `VlDispatchEntry` marks scopes/taskIds optional for helper inputs).
 *
 * @typedef {{ vlId: string, scopes: string[], taskIds: string[] }} BuiltVlEntry
 */

/**
 * Build a wave's VL dispatch queue.
 *
 * Groups each wave task onto the virtual lane the planner assigned via
 * `wave.laneAssignments[taskId].virtualLane`, preserving planner packing:
 * same-VL tasks keep their serial queue order, and per-VL `scopes` are the
 * accumulated packet file scopes so dispatch-time overlap checks
 * (`selectReadyVl`) can never run two scope-overlapping VLs concurrently.
 * Tasks the old tick loop skipped — ids absent from `state.tasks` (planner
 * matrix row expansions) or without a discovered packet — stay skipped.
 * Tasks without a planner assignment (hand-built plan) get their own VL in
 * wave order; dispatch-time overlap checks still serialize any overlaps.
 *
 * @param {object} params
 * @param {{ index: number, taskIds?: string[], laneAssignments?: Record<string, { virtualLane?: number } | undefined> }} params.wave
 * @param {Record<string, { fileScope?: string[] } | undefined>} params.planTasks `plan.tasks` keyed by top-level task id.
 * @param {Array<{ taskId: string, folderPath: string }>} params.discovered Discovered task packets.
 * @returns {WaveVlEntry[]} Ready VLs in dispatch-priority order (planner VL order).
 */
export function buildWaveVlQueue({ wave, planTasks, discovered }) {
	/** @type {Map<string, BuiltVlEntry>} */
	const vlById = new Map();
	/** @type {BuiltVlEntry[]} */
	const vlQueue = [];

	/**
	 * @param {string} taskId
	 * @returns {BuiltVlEntry}
	 */
	const vlForTask = (taskId) => {
		const assignment = wave.laneAssignments?.[taskId];
		const vlKey = Number.isInteger(assignment?.virtualLane) ? `vl-${assignment?.virtualLane}` : `vl-task:${taskId}`;
		let vl = vlById.get(vlKey);
		if (!vl) {
			vl = { vlId: vlKey, scopes: [], taskIds: [] };
			vlById.set(vlKey, vl);
			vlQueue.push(vl);
		}
		return vl;
	};

	for (const taskId of wave.taskIds ?? []) {
		const taskFound = discovered.find((/** @type {{ taskId: string }} */ item) => item.taskId === taskId);
		if (!taskFound) continue; // planner matrix row expansions skip like the tick loop did

		const parentTaskId = taskId.split("[")[0];
		const planScope = planTasks?.[parentTaskId]?.fileScope;
		let scopes;
		if (Array.isArray(planScope)) {
			scopes = planScope;
		} else {
			// Packet load fallback for plans without plan.tasks metadata.
			const scopeResult = loadTaskFileScopePaths(taskFound.folderPath);
			if (!scopeResult.ok) continue;
			scopes = scopeResult.fileScopePaths ?? [];
		}

		const vl = vlForTask(taskId);
		for (const scope of scopes) {
			if (!vl.scopes.includes(scope)) vl.scopes.push(scope);
		}
		vl.taskIds.push(taskId);
	}

	return vlQueue;
}

/**
 * Dispatch a wave's VLs onto the physical slot pool and wait until every
 * dispatched VL settles (wave barrier). Pauses are honored at safe points
 * only — when no VL is mid-run. Abort (a task result with `aborted`) stops
 * new dispatches and lets in-flight VLs drain, matching the tick-loop
 * behavior this replaces. A thrown run error surfaces as `status: "error"`
 * after the in-flight VLs drain.
 *
 * @param {object} params
 * @param {{ index: number, taskIds?: string[], laneAssignments?: Record<string, { virtualLane?: number } | undefined> }} params.wave
 * @param {Record<string, { fileScope?: string[] } | undefined>} params.planTasks
 * @param {Array<{ taskId: string, folderPath: string }>} params.discovered
 * @param {Record<string, any>} params.state Batch state (tasks + lanes mutated in place).
 * @param {Record<string, any>} params.config Loaded spine config (`lanes.maxParallel`).
 * @param {string} params.projectRoot
 * @param {string} params.batchId
 * @param {string} params.baseBranch
 * @returns {Promise<{ status: "completed", aborted: boolean } | { status: "paused" } | { status: "error", error: Error }>}
 */
export async function runWaveVlDispatch({
	wave,
	planTasks,
	discovered,
	state,
	config,
	projectRoot,
	batchId,
	baseBranch,
}) {
	const vlQueue = buildWaveVlQueue({ wave, planTasks, discovered });
	const slotPool = createVlSlotPool(config?.lanes?.maxParallel ?? 1);
	/** @type {WaveVlEntry[]} */
	const readyVls = [...vlQueue];
	/** @type {WaveVlEntry[]} */
	const runningVls = [];
	/** @type {Set<Promise<{ ok: boolean, aborted?: boolean }>>} */
	const inFlightVls = new Set();
	let batchAborted = false;
	/** @type {Error | null} */
	let waveError = null;

	/**
	 * Free a VL's slot, drop it from the running set, and surface a worker
	 * error (first error wins) without rejecting the tracked completion.
	 *
	 * @param {WaveVlEntry} vl
	 * @param {number} slot
	 * @param {Promise<{ ok: boolean, aborted?: boolean }>} completion
	 * @param {{ ok: boolean, aborted?: boolean }} outcome
	 * @param {Error} [error]
	 * @returns {{ ok: boolean, aborted?: boolean }}
	 */
	const settleVlSlot = (vl, slot, completion, outcome, error) => {
		slotPool.release(slot);
		const runningIndex = runningVls.indexOf(vl);
		if (runningIndex >= 0) runningVls.splice(runningIndex, 1);
		inFlightVls.delete(completion);
		if (error && !waveError) waveError = error;
		return outcome;
	};

	/**
	 * Run one VL's serial task queue on the physical lane bound to `slot`.
	 * Stops the queue early on abort; a thrown error rejects and is
	 * converted to a batch error by the settle handler.
	 *
	 * @param {WaveVlEntry} vl
	 * @param {number} slot
	 * @returns {Promise<{ ok: boolean, aborted?: boolean }>}
	 */
	const runVlOnSlot = async (vl, slot) => {
		const lane = state.lanes.find((/** @type {{ laneNumber: number }} */ entry) => entry.laneNumber === slot);
		if (!lane) throw new Error(`no lane provisioned for slot ${slot}`);
		const laneMeta = /** @type {{ laneId?: string; correlationId?: string }} */ (lane);
		// VL→slot bind (SP-898 / #358): persist the runtime binding before any
		// run persists state — task.laneNumber, lane.taskIds, the journal, and
		// saved batch state move together, so merge / resume / dashboard
		// consumers see the physical slot instead of the provisional plan-time
		// lane. A running task is never rebound (live binding preserved).
		applyVlSlotLaneBinding({
			state,
			taskIds: vl.taskIds ?? [],
			slot,
			projectRoot,
			batchId,
			waveIndex: wave.index,
			correlationId: laneMeta.correlationId ?? null,
		});
		/** @type {Array<{ taskId: string, run: () => Promise<{ ok: boolean, aborted?: boolean }> | { ok: boolean, aborted?: boolean, skipped?: boolean } }>} */
		const runs = [];

		for (const taskId of vl.taskIds ?? []) {
			const task = state.tasks.find((/** @type {{ taskId: string }} */ entry) => entry.taskId === taskId);
			const entry = discovered.find((/** @type {{ taskId: string }} */ item) => item.taskId === taskId);
			if (!task || !entry) continue;

			const taskFolderRel = path.relative(projectRoot, entry.folderPath);
			const doneOnDisk = fs.existsSync(path.join(entry.folderPath, ".DONE"));
			const laneCorrelationId = lane.correlationId ?? crypto.randomUUID();

			runs.push({
				taskId,
				run: doneOnDisk
					? () =>
							skipTaskDoneOnDisk({
								projectRoot,
								state,
								batchId,
								task,
								lane,
								taskFolderPath: entry.folderPath,
								laneCorrelationId,
							})
					: () =>
							runTaskOnLane({
								projectRoot,
								state,
								batchId,
								baseBranch,
								config,
								task,
								lane,
								taskFolderRel,
								laneCorrelationId,
							}).then((result) => {
								if ("aborted" in result && result.aborted) batchAborted = true;
								return result;
							}),
			});
		}

		// Multi-task VL serialization was journaled at bind time —
		// `applyVlSlotLaneBinding` emits `lane.tasks_serialized` for every
		// multi-task VL, rebind or not. No duplicate emission here.

		for (const { run } of runs) {
			if (batchAborted) return { ok: false, aborted: true };
			const result = await run();
			if (result && result.aborted) {
				return { ok: false, aborted: true };
			}
		}
		return { ok: true };
	};

	while (readyVls.length > 0 || inFlightVls.size > 0) {
		// Pauses are honored at safe points only: no VL mid-run.
		if (inFlightVls.size === 0 && !batchAborted && !waveError) {
			const pauseAtDispatch = await adoptPauseIfRequested({ projectRoot, state, batchId });
			if (pauseAtDispatch.stop) {
				return { status: "paused" };
			}
		}

		if (!batchAborted && !waveError && readyVls.length > 0) {
			const slot = slotPool.tryAcquire();
			if (slot !== null) {
				const selection = selectReadyVl(readyVls, runningVls);
				if (selection.status === "dispatch" && selection.vl) {
					const vl = selection.vl;
					const readyIndex = readyVls.indexOf(vl);
					if (readyIndex >= 0) readyVls.splice(readyIndex, 1);
					runningVls.push(vl);
					/** @type {Promise<{ ok: boolean, aborted?: boolean }>} */
					const completion = runVlOnSlot(vl, slot).then(
						(outcome) => settleVlSlot(vl, slot, completion, outcome),
						(error) =>
							settleVlSlot(vl, slot, completion, { ok: false }, error instanceof Error ? error : new Error(String(error))),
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
		} else if (readyVls.length === 0 || batchAborted || waveError) {
			break;
		}
	}

	if (waveError) {
		return { status: "error", error: waveError };
	}
	return { status: "completed", aborted: batchAborted };
}
