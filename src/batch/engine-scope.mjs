// @ts-nocheck
/**
 * Batch scope resolution and wave merge policy (extracted from engine.mjs).
 */

import { discoverTasks } from "../tasks/packet/discover.mjs";
import {
	assertBatchStartTasksNotSuperseded,
	filterPendingTaskIds,
} from "../planner/pending.mjs";
import { NO_PENDING_TASKS_ERROR, parseScope } from "../planner/scope.mjs";
import { filterPlanToWave } from "../planner/wave-scope.mjs";
import { formatHeldLines } from "../planner/format-plan.mjs";
import { appendJournalEvent } from "./journal.mjs";
import {
	loadSpineBatchState,
	saveSpineBatchState,
} from "./state.mjs";

/**
 * Whether to auto-integrate orch→base after a wave merge when more waves remain.
 *
 * @param {object} params
 * @param {object} [params.config]
 * @param {number} params.waveIndex
 * @param {number} params.totalWaves
 */
export function shouldAutoIntegrateAfterWave({ config = {}, waveIndex, totalWaves }) {
	return Boolean(config.lanes?.autoIntegrateBetweenWaves) && waveIndex < totalWaves - 1;
}

/**
 * @param {import("../planner/index.mjs").buildPlan} plan
 */
export function countPlanTasks(plan) {
	const ids = new Set();
	for (const wave of plan.waves ?? []) {
		for (const taskId of wave.taskIds ?? []) {
			ids.add(taskId);
		}
	}
	return [...ids];
}

/**
 * SP-996 / #469: the held-task list `batch start` prints on stdout — the same
 * per-task rendering as the planner's "Held (external gate)" section, under a
 * start-specific header. Each line names the task, the resolved code
 * (`manual_hold` | `external_gate_open` | `held_by_dependency`) and every
 * blocker, so a held task is always reported as held — never as "not in
 * plan" or "not found".
 *
 * @param {Array<{ taskId: string, code: string, blockers?: any[] }>} heldEntries
 * @returns {string}
 */
export function formatHeldTasksOutput(heldEntries) {
	return `${["Held (external gate) — skipped by batch start:", ...formatHeldLines(heldEntries)].join("\n")}\n`;
}

/**
 * SP-996 / #469: gate-held scope check for `batch start`. `buildPlan` (with
 * `externalGates` from `loadExternalGates`) already removes held tasks and
 * their dependents from the waves and reports them in `plan.held`; this check
 * turns that list into dispatch behavior:
 *
 * - mixed plan → `{ ok: true, heldEntries }`; the caller skips the held tasks
 *   (already out of the waves) and prints `formatHeldTasksOutput(heldEntries)`.
 * - every selected task held → fail closed with `all_tasks_held` and the held
 *   list, instead of starting a zero-task batch.
 *
 * Gates are evaluated at start time only; an active batch blocks a new start
 * entirely (`assertNoActiveBatch`) and resume never rebuilds the plan, so
 * running tasks are never re-evaluated.
 *
 * @param {object} plan Planner plan (`buildPlan` output; `held` present iff
 *   gates were evaluated).
 * @returns {{ ok: true, heldEntries: Array<{ taskId: string, code: string, blockers?: any[] }> } | { ok: false, heldEntries: Array<{ taskId: string, code: string, blockers?: any[] }>, error: "all_tasks_held", output: string }}
 */
export function checkHeldTasksForStart(plan) {
	const heldEntries = Array.isArray(plan?.held) ? plan.held : [];
	if (heldEntries.length === 0 || countPlanTasks(plan).length > 0) {
		return { ok: /** @type {const} */ (true), heldEntries };
	}
	return {
		ok: /** @type {const} */ (false),
		heldEntries,
		error: "all_tasks_held",
		output: formatHeldTasksOutput(heldEntries),
	};
}

/**
 * @param {string} scope
 */
export function isExplicitBatchScope(scope) {
	const normalized = String(scope ?? "")
		.trim()
		.toLowerCase();
	return Boolean(normalized) && normalized !== "all";
}

/**
 * Batch start resolves bare `all` to pending-filtered IDs (plan CLI keeps full `all`).
 *
 * @param {string} scope
 * @param {string} tasksRoot
 * @param {{ forceSuperseded?: boolean }} [options]
 */
export function resolveBatchStartScope(scope, tasksRoot, options = {}) {
	const trimmed = String(scope ?? "").trim();
	const normalized = trimmed.toLowerCase();
	const discovered = discoverTasks(tasksRoot);

	if (!trimmed || normalized === "all") {
		const pendingIds = filterPendingTaskIds(discovered, tasksRoot);
		if (pendingIds.length === 0) {
			return {
				ok: false,
				error: "no_pending_tasks",
				output: `${NO_PENDING_TASKS_ERROR}\n`,
			};
		}
		return {
			ok: true,
			scope: pendingIds.join(" "),
			policyScope: "pending",
		};
	}

	if (normalized === "pending") {
		return { ok: true, scope: "pending", policyScope: "pending" };
	}

	let resolvedTaskIds = [];
	try {
		const scopeResult = parseScope(trimmed, { tasksRoot, discoveredTasks: discovered });
		resolvedTaskIds = scopeResult.taskIds;
	} catch {
		// Scope parsing errors surface again during buildPlan; still guard bare task ID tokens.
		resolvedTaskIds = trimmed.split(/\s+/).filter((token) => /^[A-Z][A-Z0-9]*-\d{3,}$/.test(token));
	}

	const supersededGuard = assertBatchStartTasksNotSuperseded(
		resolvedTaskIds,
		tasksRoot,
		discovered,
		options,
	);
	if (!supersededGuard.ok) {
		return {
			ok: false,
			error: supersededGuard.error,
			output: supersededGuard.output,
		};
	}

	return { ok: true, scope: trimmed, policyScope: trimmed };
}

/**
 * @param {object} plan
 * @param {number|null|undefined} waveFilter
 */
export function applyBatchStartWaveFilter(plan, waveFilter) {
	if (waveFilter == null) {
		return { ok: /** @type {const} */ (true), plan };
	}
	return filterPlanToWave(plan, waveFilter);
}

export { filterPlanToWave };

/**
 * Gate for multi-task batch starts.
 *
 * Strict mode (default, unchanged): multi-task batches require a single wave
 * with disjoint lanes (virtualLaneCount > 1) or an explicit scope.
 *
 * Advisory mode (SP-913 / partial #399): a single-wave plan is admitted even
 * when it has a single lane — the tasks then run serially on that lane. The
 * mode comes from the caller via `resolveFileScopeMode(config)`; any value
 * other than "advisory" is treated as strict (fail closed). Multi-wave plans
 * are rejected in both modes.
 *
 * @param {object} plan
 * @param {string} scope
 * @param {{ fileScopeMode?: import("../config/file-scope-mode.mjs").FileScopeMode }} [options]
 */
export function canStartMultiTaskBatch(plan, scope, { fileScopeMode = "strict" } = {}) {
	const taskIds = countPlanTasks(plan);
	if (taskIds.length <= 1) {
		return { ok: true, taskIds };
	}

	const singleWave = (plan.waves?.length ?? 0) === 1;
	const firstWave = plan.waves?.[0];
	const virtualLaneCount = firstWave?.virtualLaneCount ?? 1;
	const multiLane = virtualLaneCount > 1;
	const explicit = isExplicitBatchScope(scope);
	const advisory = fileScopeMode === "advisory";

	if (explicit || (singleWave && (advisory || multiLane))) {
		return { ok: true, taskIds };
	}

	return {
		ok: false,
		taskIds,
		error: "multi_task_not_allowed",
		output:
			`Multi-task batches require a single wave with disjoint lanes (virtualLaneCount > 1) or an explicit scope.\n` +
			`Plan selected ${taskIds.length} task(s) across ${plan.waves?.length ?? 0} wave(s); virtualLaneCount=${virtualLaneCount}.\n` +
			`Use: spine batch start TP-001 TP-002  or  spine plan <scope>  to verify lane assignment.\n`,
	};
}

/**
 * @param {object} plan
 */
export function maxLaneNumberForPlan(plan) {
	let max = 1;
	for (const wave of plan.waves ?? []) {
		for (const tick of wave.ticks ?? []) {
			max = Math.max(max, tick.lanes?.length ?? 0);
		}
	}
	return max;
}

/**
 * Plan-time lane assignments from the planner's tick layout.
 *
 * Advisory under slot-pool dispatch (#358): planner `ticks` stay
 * preview-only — the physical slot a VL's tasks actually run on is bound at
 * dispatch time (`applyVlSlotLaneBinding`), which may differ from this
 * sticky plan-time layout. Callers must treat these values as provisional
 * until the first VL→slot bind persists the runtime binding.
 *
 * @param {object} plan
 * @returns {Map<string, { laneNumber: number, waveIndex: number, tickIndex: number }>}
 */
export function buildTaskLaneAssignments(plan) {
	/** @type {Map<string, { laneNumber: number, waveIndex: number, tickIndex: number }>} */
	const map = new Map();
	for (const wave of plan.waves ?? []) {
		for (const tick of wave.ticks ?? []) {
			for (let laneInTick = 0; laneInTick < (tick.lanes?.length ?? 0); laneInTick++) {
				const laneNumber = laneInTick + 1;
				for (const taskId of tick.lanes[laneInTick] ?? []) {
					map.set(taskId, {
						laneNumber,
						waveIndex: wave.index,
						tickIndex: tick.index,
					});
				}
			}
		}
	}
	return map;
}

/**
 * Result of `applyVlSlotLaneBinding`.
 *
 * @typedef {Object} VlSlotBindingResult
 * @property {string[]} changed Task ids whose laneNumber moved to the slot.
 * @property {string[]} boundTaskIds VL task ids present in batch state.
 */

/**
 * Move tasks onto a lane in memory, keeping `task.laneNumber` and every lane's
 * `taskIds` in sync (#397). Batch-state validation rejects any lane that lists
 * a task whose `laneNumber` differs, so every rebind path must go through here
 * rather than assigning `task.laneNumber` alone.
 *
 * Does not check task status; callers decide whether a task may move.
 *
 * @param {object} params
 * @param {Record<string, any>} params.state Batch state (tasks + lanes mutated in place).
 * @param {string[]} params.taskIds Task ids to move onto `laneNumber`.
 * @param {number} params.laneNumber Target physical lane number.
 * @returns {string[]} Task ids whose laneNumber actually changed.
 */
export function rebindTasksToLane({ state, taskIds, laneNumber }) {
	/** @type {string[]} */
	const changed = [];
	const lanes = Array.isArray(state.lanes) ? state.lanes : [];
	const targetLane = lanes.find((/** @type {{ laneNumber: number }} */ entry) => entry?.laneNumber === laneNumber);

	for (const taskId of taskIds) {
		const task = (state.tasks ?? []).find((/** @type {{ taskId: string }} */ entry) => entry?.taskId === taskId);
		if (!task || Number(task.laneNumber) === laneNumber) continue;
		task.laneNumber = laneNumber;
		changed.push(taskId);
	}

	if (!targetLane || changed.length === 0) return changed;
	if (!Array.isArray(targetLane.taskIds)) targetLane.taskIds = [];
	for (const taskId of changed) {
		for (const other of lanes) {
			if (other === targetLane || !Array.isArray(other?.taskIds)) continue;
			const index = other.taskIds.indexOf(taskId);
			if (index >= 0) other.taskIds.splice(index, 1);
		}
		if (!targetLane.taskIds.includes(taskId)) targetLane.taskIds.push(taskId);
	}
	return changed;
}

/**
 * Bind a VL's task queue to the physical slot it was dispatched onto
 * (SP-898 / #358): `task.laneNumber`, the slot lane's `taskIds`, the journal,
 * and the persisted batch state all move together before the first run
 * persists state, so merge / resume / dashboard consumers key off the runtime
 * binding instead of the provisional plan-time layout.
 *
 * Guarantees:
 *
 * 1. A task already `running` is never rebound — a live binding is not
 *    overwritten (same-VL serial queue semantics).
 * 2. Unchanged bindings are left untouched; only actual moves journal/save.
 * 3. The slot lane's `taskIds` reflect the VL's serial queue (resume replays
 *    `lane.taskIds`), and the task is dropped from other lanes' queues.
 * 4. The binding is journaled as `lane.tasks_serialized` — an event the
 *    structural journal rebuild already understands — so rebuild/reconstruct
 *    paths see the runtime binding even before any `task.started` exists.
 *    Multi-task VLs always journal (serialization is meaningful regardless
 *    of rebind); single-task VLs journal only when they actually moved.
 *
 * @param {object} params
 * @param {Record<string, any>} params.state Batch state (tasks + lanes mutated in place).
 * @param {string[]} params.taskIds VL serial task queue.
 * @param {number} params.slot Physical slot the VL was dispatched onto.
 * @param {string} [params.projectRoot] Required for journal/state persistence.
 * @param {string} [params.batchId] Required for journal/state persistence.
 * @param {number|null} [params.waveIndex] Wave the VL was dispatched in.
 * @param {string|null} [params.correlationId] Lane correlation id for the journal event.
 * @returns {VlSlotBindingResult}
 */
export function applyVlSlotLaneBinding({
	state,
	taskIds,
	slot,
	projectRoot,
	batchId,
	waveIndex = null,
	correlationId = null,
}) {
	const laneNumber = Number(slot);
	if (!Number.isInteger(laneNumber) || laneNumber < 1) {
		return { changed: [], boundTaskIds: [] };
	}
	const lane = (state.lanes ?? []).find(
		(/** @type {{ laneNumber: number }} */ entry) => entry?.laneNumber === laneNumber,
	);
	/** @type {string[]} */
	const boundTaskIds = [];
	/** @type {string[]} */
	const rebindable = [];

	for (const taskId of Array.isArray(taskIds) ? taskIds : []) {
		const task = (state.tasks ?? []).find(
			(/** @type {{ taskId: string }} */ entry) => entry?.taskId === taskId,
		);
		if (!task) continue;
		boundTaskIds.push(task.taskId);
		// A running task is mid-flight on its current slot — never overwrite a
		// live binding; plan-time values stay provisional until first bind.
		if (task.status === "running") continue;
		rebindable.push(task.taskId);
	}

	const changed = rebindTasksToLane({ state, taskIds: rebindable, laneNumber });

	const canPersist = Boolean(projectRoot && batchId);
	if (canPersist && (changed.length > 0 || boundTaskIds.length > 1)) {
		// Explicit `payload` object (not spread options): appendJournalEvent
		// strips `laneNumber` as a META_KEY from spread options, but the
		// structural rebuild reads `payload.laneNumber` on this event — the
		// explicit form is what makes the bind reconstructable from journal.
		appendJournalEvent(projectRoot, batchId, "lane.tasks_serialized", {
			laneId: lane?.laneId ?? `lane-${laneNumber}`,
			correlationId: correlationId ?? null,
			payload: {
				laneNumber,
				waveIndex,
				taskIds: boundTaskIds,
			},
		});
	}
	if (canPersist && changed.length > 0) {
		saveSpineBatchState(projectRoot, state);
	}

	return { changed, boundTaskIds };
}

/**
 * @param {object[]} failedTasks
 * @param {object[]} pendingTasks
 * @param {object[]} [succeededTasks]
 */
export function formatMixedOutcomeMessage(failedTasks, pendingTasks, succeededTasks = []) {
	const failedIds = failedTasks.map((task) => task.taskId);
	const pendingIds = pendingTasks.map((task) => task.taskId);
	const succeededIds = succeededTasks.map((task) => task.taskId);
	const lines = ["Wave merge blocked (§17.4 mixed-outcome policy)."];

	if (succeededIds.length > 0) {
		lines.push(`Succeeded task(s): ${succeededIds.join(", ")}.`);
	}
	if (failedIds.length > 0) {
		lines.push(`Failed task(s): ${failedIds.join(", ")}.`);
		for (const taskId of failedIds) {
			lines.push(`Retry ${taskId} next: spine batch retry ${taskId}`);
		}
		lines.push(`Or skip: ${failedIds.map((id) => `/spine-skip-task ${id}`).join("; ")}`);
	}
	if (pendingIds.length > 0) {
		lines.push(`Pending/running task(s): ${pendingIds.join(", ")}.`);
	}
	lines.push("Do not report batch success while failures remain.");
	return lines.join("\n");
}

/**
 * @param {object} state
 * @param {number} waveIndex
 */
export function assessWaveMergeEligibility(state, waveIndex) {
	const forceMerged = (state.resilience?.forceMergedWaves ?? []).includes(waveIndex);
	if (forceMerged) {
		return { ok: true, forceMerged: true };
	}

	const waveTaskIds = state.wavePlan?.[waveIndex] ?? [];
	const tasks = waveTaskIds
		.map((taskId) => (state.tasks ?? []).find((task) => task?.taskId === taskId))
		.filter(Boolean);

	const failed = tasks.filter((task) => task.status === "failed");
	const pending = tasks.filter(
		(task) => task.status === "pending" || task.status === "running",
	);
	const succeeded = tasks.filter((task) => task.status === "succeeded");

	if (failed.length === 0 && pending.length === 0) {
		return { ok: true };
	}

	return {
		ok: false,
		failedTaskIds: failed.map((task) => task.taskId),
		pendingTaskIds: pending.map((task) => task.taskId),
		succeededTaskIds: succeeded.map((task) => task.taskId),
		message: formatMixedOutcomeMessage(failed, pending, succeeded),
	};
}

/**
 * @param {object} params
 * @param {string} params.projectRoot
 * @param {number} params.waveIndex
 */
export function forceMergeWave({ projectRoot, waveIndex }) {
	const loaded = loadSpineBatchState(projectRoot);
	if (!loaded.raw) {
		return { ok: false, exitCode: 1, error: "no_active_batch", output: "No active pi-spine batch.\n" };
	}

	const state = loaded.raw;
	const phase = String(state.phase ?? "");
	if (phase !== "failed" && phase !== "paused") {
		return {
			ok: false,
			exitCode: 1,
			error: "cannot_force_merge",
			output: `Force-merge is allowed when batch phase is failed or paused (current: ${phase}).\n`,
			batchId: state.batchId,
		};
	}

	state.resilience = state.resilience ?? {};
	state.resilience.forceMergedWaves = [...(state.resilience.forceMergedWaves ?? []), waveIndex];
	saveSpineBatchState(projectRoot, state);

	appendJournalEvent(projectRoot, state.batchId, "batch.force_merge_requested", {
		waveIndex,
	});

	return {
		ok: true,
		exitCode: 0,
		batchId: state.batchId,
		waveIndex,
		output: `Wave ${waveIndex} marked for force-merge. Resume with: spine batch resume --force\n`,
	};
}
