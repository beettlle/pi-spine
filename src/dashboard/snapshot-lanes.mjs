/**
 * Lane row builders for dashboard snapshot (extracted from snapshot.mjs, SP-506).
 */

import fs from "node:fs";
import path from "node:path";
import { readJournalTail, summarizeJournalEvent } from "../batch/journal.mjs";
import { VL_SLOT_CONFLICT_WAIT_EVENT } from "../batch/engine-lanes/vl-slot-dispatch.mjs";
import {
	deriveLanesThroughput,
	emptyLaneThroughputStats,
} from "./lane-throughput.mjs";
import {
	workerLiveLogPath,
	workerLiveLogRef,
	workerOutputLogPath,
	workerOutputLogRef,
} from "../batch/worker-output.mjs";

const LANE_RECENT_EVENTS_LIMIT = 5;
const LANE_LOG_TAIL_LINES = 10;
const LANE_ALERT_RECENT_MS = 30 * 60 * 1000;

/** @type {Record<string, string>} */
const REVIEW_TYPE_TO_ACTIVITY_PHASE = {
	plan: "plan_review",
	code: "code_review",
	final: "final_review",
};

/** @type {Record<string, string>} */
const ACTIVITY_PHASE_LABELS = {
	idle: "—",
	queued: "queued",
	launching: "launching",
	worker: "worker",
	verifying: "verifying",
	subprocess: "subprocess",
	plan_review: "plan review",
	code_review: "code review",
	final_review: "final review",
	rework: "rework",
	failed: "failed",
	conflict_wait: "conflict wait",
};

/**
 * Lane-scoped journal events that prove the physical slot holds (or just
 * took) work: a VL bind, a live worker/task, or an open review running on
 * the lane. Used to decide whether a `lane.slot_conflict_wait` for the slot
 * is still the newest truth (free + blocked) or has been superseded by a
 * fresh dispatch (SP-901 / #327).
 *
 * @type {Set<string>}
 */
const LANE_SLOT_OCCUPANCY_EVENTS = new Set([
	"lane.tasks_serialized",
	"task.started",
	"lane.heartbeat",
	"review.started",
]);

export function truncateWorktreePath(worktreePath) {
	if (!worktreePath) return null;
	const parts = String(worktreePath).split(/[/\\]/).filter(Boolean);
	if (parts.length <= 3) return parts.join("/");
	return parts.slice(-3).join("/");
}

export function heartbeatAgeSeconds(lastHeartbeatAt, now = Date.now()) {
	if (lastHeartbeatAt == null) return null;
	const ts =
		typeof lastHeartbeatAt === "number"
			? lastHeartbeatAt
			: new Date(lastHeartbeatAt).getTime();
	if (Number.isNaN(ts)) return null;
	return Math.max(0, Math.floor((now - ts) / 1000));
}

/**
 * Journal-derived REVISE-rework occupancy (SP-934 / #400).
 *
 * After a REVISE verdict the engine removes `.DONE` and re-invokes the worker
 * on the same lane, but batch-state status can still read `succeeded`
 * (task.completed is a journal hint that REVISE may follow) and the task can
 * sit outside the snapshot's current-wave slice. This helper reads journal
 * truth instead: the newest decisive review/lifecycle event for the lane.
 *
 * Newest lane-scoped decisive event:
 * - `review.started` → open review cycle owns the lane → occupied.
 * - `review.completed` verdict REVISE → rework worker owns the lane → occupied.
 * - `lane.completed` phase `*_rework` → rework finished, re-review imminent → occupied.
 * - terminal signals (APPROVE/PASS verdict, review.failed / review.exhausted,
 *   task.completed, plain lane.completed, lane.committed) → not occupied.
 *
 * Heartbeats and other non-decisive events are skipped while walking
 * backwards. The resolved task id must be one of the lane's assigned tasks so
 * a stale or rebound event cannot leak occupancy across lanes.
 *
 * @param {object} params
 * @param {number} params.laneNumber
 * @param {Array<string | number>} [params.laneTaskIds]
 * @param {Array<object>} [params.journalEvents]
 * @returns {string | null} Occupying task id while an open REVISE pipeline holds the lane, else null.
 */
export function resolveLaneReviseReworkTaskId({ laneNumber, laneTaskIds = [], journalEvents = [] }) {
	const assigned = new Set((laneTaskIds ?? []).map(String));
	const events = journalEvents ?? [];
	for (let i = events.length - 1; i >= 0; i -= 1) {
		const event = events[i];
		const type = event.type;
		if (type === "lane.heartbeat" || type === "lane.slot_conflict_wait") continue;
		if (!laneEventMatches(laneNumber, event)) continue;

		if (type === "review.started" || type === "review.completed") {
			const taskId = journalEventTaskId(event);
			if (!taskId || !assigned.has(String(taskId))) continue; // stale / other-task event
			if (type === "review.completed") {
				const payload = event.payload && typeof event.payload === "object" ? event.payload : {};
				return String(payload.verdict ?? "").toUpperCase() === "REVISE" ? String(taskId) : null;
			}
			return String(taskId); // open review cycle — lane occupied by this task
		}
		if (type === "review.failed" || type === "review.exhausted") return null;
		if (type === "task.completed" || type === "lane.committed") return null;
		if (type === "lane.completed") {
			const payload = event.payload && typeof event.payload === "object" ? event.payload : {};
			const phase = payload.phase;
			if (phase === "plan_rework" || phase === "code_rework" || phase === "final_rework") {
				const taskId = journalEventTaskId(event);
				if (taskId && assigned.has(String(taskId))) return String(taskId);
			}
			return null;
		}
		// task.started / metrics / other events do not decide occupancy — keep
		// walking backwards to the newest decisive lifecycle signal.
	}
	return null;
}

export function classifyLaneStatus({ lane, classifiedTasks, stallConfig, now = Date.now(), diagnosis = null, conflictWaitActive = false, reviseReworkTaskId = null }) {
	const taskIds = lane.taskIds ?? [];
	const tasks = classifiedTasks.filter((task) => taskIds.includes(task.taskId));

	if (taskIds.length === 0) {
		return "completed";
	}

	if (diagnosis === "engine_orphaned" || diagnosis === "state_drift" || diagnosis === "needs_retry") {
		const hasOpenWork = tasks.some((task) => {
			const status = String(task.status ?? "").toLowerCase();
			return status === "pending" || status === "running" || status === "failed" || task.doneInLane === true;
		});
		if (hasOpenWork) return diagnosis === "engine_orphaned" ? "stale" : "running";
	}

	const allDone =
		tasks.length > 0 &&
		tasks.every((task) => {
			const status = String(task.status ?? "").toLowerCase();
			return status === "succeeded" || status === "skipped";
		});
	// SP-934 (#400): an open REVISE pipeline on the lane is live work even when
	// batch-state status drifted terminal (task.completed is a journal hint
	// REVISE may follow). Skip the completed short-circuits; the stall logic
	// below still reports stale once rework heartbeats stop.
	const reviseActive = reviseReworkTaskId != null;
	if (!reviseActive && allDone) return "completed";

	const hasActive =
		reviseActive ||
		tasks.some(
			(task) => task.classification === "running" || task.classification === "pending",
		);
	if (!hasActive) return "completed";

	// SP-901 (#327/#358): a free slot whose ready work is blocked only by a
	// file-scope conflict is not live "running" and not "stale" (nothing is
	// hung — progress resumes when the conflicting VL settles). Diagnosed
	// lanes keep their batch-level status above.
	if (!reviseActive && conflictWaitActive) return "conflict_wait";

	let referenceMs = null;
	if (lane.lastHeartbeatAt != null) {
		referenceMs =
			typeof lane.lastHeartbeatAt === "number"
				? lane.lastHeartbeatAt
				: new Date(lane.lastHeartbeatAt).getTime();
	}

	if (referenceMs == null || Number.isNaN(referenceMs)) {
		const startedAts = tasks
			.map((task) => task.startedAt)
			.filter((value) => value != null)
			.map((value) =>
				typeof value === "number" ? value : new Date(/** @type {string} */ (value)).getTime(),
			)
			.filter((value) => !Number.isNaN(value));
		referenceMs = startedAts.length ? Math.max(...startedAts) : now;
	}

	if (now - referenceMs > stallConfig.stallTimeoutMs) {
		return "stale";
	}

	return "running";
}

export function computeActiveTaskIdsForLane({ lane, classifiedTasks, currentWaveTaskIds, journalEvents }) {
	const runningTaskId = computeRunningTaskIdForLane({ lane, classifiedTasks, currentWaveTaskIds, journalEvents });
	const queuedTaskIds = computeQueuedTaskIdsForLane({ lane, classifiedTasks, currentWaveTaskIds });
	if (runningTaskId) return [runningTaskId, ...queuedTaskIds];
	return [...queuedTaskIds];
}

export function computeRunningTaskIdForLane({ lane, classifiedTasks, currentWaveTaskIds, journalEvents }) {
	if (currentWaveTaskIds?.length) {
		const waveSet = new Set(currentWaveTaskIds.map(String));
		const running = classifiedTasks.find(
			(task) =>
				task.laneNumber === lane.laneNumber &&
				waveSet.has(task.taskId) &&
				(task.classification === "running" || task.status === "running"),
		);
		if (running) return running.taskId;
	}
	// SP-934 (#400) occupancy honesty: batch-state can disagree with the
	// journal mid-REVISE — status may still read "succeeded" while the rework
	// worker owns the lane, and the task may sit outside the wave slice.
	// Fall back to (1) any running-status task assigned to the lane, then
	// (2) journal-derived REVISE-rework occupancy.
	const laneTaskIds = lane.taskIds ?? [];
	const assignedSet = laneTaskIds.length ? new Set(laneTaskIds.map(String)) : null;
	const laneRunning = classifiedTasks.find(
		(task) =>
			task.laneNumber === lane.laneNumber &&
			(assignedSet === null || assignedSet.has(String(task.taskId))) &&
			(task.classification === "running" || task.status === "running"),
	);
	if (laneRunning) return laneRunning.taskId;
	return resolveLaneReviseReworkTaskId({
		laneNumber: lane.laneNumber,
		laneTaskIds,
		journalEvents,
	});
}

export function computeQueuedTaskIdsForLane({
	lane,
	classifiedTasks,
	currentWaveTaskIds,
	laneTaskIds,
}) {
	if (!currentWaveTaskIds?.length) return [];
	const waveSet = new Set(currentWaveTaskIds.map(String));
	const assignmentOrder = laneTaskIds ?? lane.taskIds ?? [];

	const pendingIds = new Set(
		classifiedTasks
			.filter(
				(task) =>
					task.laneNumber === lane.laneNumber &&
					waveSet.has(task.taskId) &&
					(task.classification === "pending" || task.status === "pending"),
			)
			.map((task) => String(task.taskId)),
	);

	return assignmentOrder.filter((taskId) => pendingIds.has(String(taskId))).map(String);
}

/**
 * Operator-facing wait reason for a lane's queued tasks (SP-942 / #400 item 2).
 *
 * Pending tasks serialized behind a busy VL must not render as an unexplained
 * queue count. Two honest reasons exist:
 *
 * 1. `vl_serial_queue` — the lane's VL is busy: a task is running on this lane
 *    and the queued tasks wait behind it in the same serial queue (overlap
 *    packing puts overlapping File Scope hints on one VL, #399/#400). The
 *    blocking task id is exactly the running task.
 * 2. `scope_overlap` — a free slot cannot take this lane's queued VL because
 *    its scopes overlap a running VL (`lane.slot_conflict_wait` payload,
 *    SP-897). The blocking task id is attributed only when exactly one other
 *    lane holds a running task: with a single running VL, the conflicting
 *    scope must live there. Ambiguous or unknown blockers degrade to the
 *    blocking VL id, then the bare overlap reason — never a guessed task id.
 *
 * Disjoint-scope parallel lanes (running with nothing queued, or queued with
 * nothing running and no active conflict-wait) get `null` — no false reason.
 *
 * @param {object} params
 * @param {Array<string | number>} [params.queuedTaskIds] Queued task ids for the lane row.
 * @param {string | number | null} [params.runningTaskId] Running task on this lane.
 * @param {{ blockedByOverlap?: Array<{ vlId?: string | number | null, overlapsWith?: string | number | null }> } | null} [params.conflictWaitDetail] Formatted `lane.slot_conflict_wait` payload (SP-897).
 * @param {Array<string | number | null>} [params.otherRunningTaskIds] Running task ids on the other lanes.
 * @returns {{ waitReason: string, blockedByTaskId: string | null, waitCause: "vl_serial_queue" | "scope_overlap" } | null}
 */
export function resolveQueuedWaitReason({
	queuedTaskIds = [],
	runningTaskId = null,
	conflictWaitDetail = null,
	otherRunningTaskIds = [],
}) {
	if (!Array.isArray(queuedTaskIds) || queuedTaskIds.length === 0) return null;
	if (runningTaskId != null) {
		const blockedByTaskId = String(runningTaskId);
		return {
			waitReason: `waiting on ${blockedByTaskId} (overlapping File Scope)`,
			blockedByTaskId,
			waitCause: "vl_serial_queue",
		};
	}
	const blockedByOverlap = Array.isArray(conflictWaitDetail?.blockedByOverlap)
		? conflictWaitDetail.blockedByOverlap
		: [];
	if (blockedByOverlap.length === 0) return null;
	const uniqueOtherRunning = [
		...new Set((otherRunningTaskIds ?? []).filter((id) => id != null).map(String)),
	];
	if (uniqueOtherRunning.length === 1) {
		const blockedByTaskId = uniqueOtherRunning[0];
		return {
			waitReason: `waiting on ${blockedByTaskId} (overlapping File Scope)`,
			blockedByTaskId,
			waitCause: "scope_overlap",
		};
	}
	const blockingVlId =
		blockedByOverlap.map((entry) => entry?.overlapsWith ?? entry?.vlId ?? null).find((id) => id != null) ??
		null;
	if (blockingVlId != null) {
		return {
			waitReason: `waiting on ${blockingVlId} (overlapping File Scope)`,
			blockedByTaskId: null,
			waitCause: "scope_overlap",
		};
	}
	return {
		waitReason: "waiting on overlapping File Scope work",
		blockedByTaskId: null,
		waitCause: "scope_overlap",
	};
}

export function laneEventMatches(laneNumber, event) {
	const laneId = `lane-${laneNumber}`;
	const payload = event.payload && typeof event.payload === "object" ? event.payload : {};
	if (payload.laneNumber != null && payload.laneNumber !== laneNumber) return false;
	if (event.laneId && event.laneId !== laneId) return false;
	return true;
}

function journalEventTaskId(event) {
	if (typeof event.taskId === "string" && event.taskId) return event.taskId;
	const payload = event.payload && typeof event.payload === "object" ? event.payload : {};
	return typeof payload.taskId === "string" ? payload.taskId : null;
}

function isReviewClosedForTaskStep(journalEvents, taskId, stepNumber) {
	return journalEvents.some((event) => {
		if (journalEventTaskId(event) !== taskId) return false;
		if (event.type !== "review.completed" && event.type !== "review.failed") return false;
		const payload = event.payload && typeof event.payload === "object" ? event.payload : {};
		return payload.stepNumber === stepNumber;
	});
}

function taskFailedWithoutRestart(journalEvents, taskId) {
	let lastFailedIdx = -1;
	let lastStartedIdx = -1;
	for (let i = 0; i < journalEvents.length; i += 1) {
		const event = journalEvents[i];
		if (journalEventTaskId(event) !== taskId) continue;
		if (event.type === "task.failed") lastFailedIdx = i;
		if (event.type === "task.started") lastStartedIdx = i;
	}
	return lastFailedIdx >= 0 && lastFailedIdx > lastStartedIdx;
}

function taskHasReworkMarker(laneNumber, taskId, journalEvents) {
	for (let i = journalEvents.length - 1; i >= 0; i -= 1) {
		const event = journalEvents[i];
		if (event.type !== "lane.completed") continue;
		if (!laneEventMatches(laneNumber, event)) continue;
		if (journalEventTaskId(event) !== taskId) continue;
		const payload = event.payload && typeof event.payload === "object" ? event.payload : {};
		const phase = payload.phase;
		if (phase === "code_rework" || phase === "final_rework") return true;
	}
	return false;
}

/**
 * Latest conflict-wait state for a physical slot (SP-901 / #327, #358 display AC).
 *
 * Slot-pool dispatch journals `lane.slot_conflict_wait` (payload `slot` = the
 * free physical slot) each time a slot is free but every remaining ready VL
 * is blocked by a file-scope conflict or a same-VL serial queue. A slot is
 * conflict-waiting only while that event is the newest slot-relevant journal
 * signal: any newer lane-scoped occupancy event (bind, task start, worker
 * heartbeat, open review) means the slot took work and the wait is over.
 *
 * @param {number} laneNumber Physical slot / lane row number.
 * @param {Array<object>} journalEvents Journal events in append order.
 * @returns {{ active: boolean, payload: object | null }} `active` is true
 *   only when a conflict-wait for this slot is newer than any occupancy
 *   signal for the lane; `payload` is the raw conflict-wait event payload.
 */
export function resolveLaneConflictWait(laneNumber, journalEvents) {
	const events = journalEvents ?? [];
	for (let i = events.length - 1; i >= 0; i -= 1) {
		const event = events[i];
		if (event.type === VL_SLOT_CONFLICT_WAIT_EVENT) {
			const payload = event.payload && typeof event.payload === "object" ? event.payload : {};
			if (Number(payload.slot) === laneNumber) {
				return { active: true, payload };
			}
			continue; // conflict-wait for a different slot — irrelevant here
		}
		if (LANE_SLOT_OCCUPANCY_EVENTS.has(event.type) && laneEventMatches(laneNumber, event)) {
			return { active: false, payload: null }; // slot took work after the wait
		}
	}
	return { active: false, payload: null };
}

/**
 * @param {object} params
 * @param {object} [params.conflictWait] Result of `resolveLaneConflictWait`.
 * @returns {{ slot: number | null, reason: string, blockedByOverlap: object[], queuedBehindRunning: Array<string | number | null>, runningVlIds: Array<string | number | null>, readyCount: number } | null}
 */
function formatConflictWaitDetail(conflictWait) {
	if (!conflictWait?.active || !conflictWait.payload) return null;
	const payload = conflictWait.payload;
	return {
		slot: payload.slot != null ? Number(payload.slot) : null,
		reason: typeof payload.reason === "string" ? payload.reason : "scope_conflict",
		blockedByOverlap: Array.isArray(payload.blockedByOverlap) ? payload.blockedByOverlap : [],
		queuedBehindRunning: Array.isArray(payload.queuedBehindRunning) ? payload.queuedBehindRunning : [],
		runningVlIds: Array.isArray(payload.runningVlIds) ? payload.runningVlIds : [],
		readyCount: Number(payload.readyCount) || 0,
	};
}

export function resolveLaneActivityPhase({
	laneNumber,
	activeTaskIds = [],
	classifiedTasks = [],
	journalEvents = [],
	conflictWait = null,
}) {
	const activeIds = new Set((activeTaskIds ?? []).map(String));
	if (activeIds.size === 0) {
		return { activityPhase: "idle", activityPhaseLabel: ACTIVITY_PHASE_LABELS.idle };
	}

	const events = journalEvents ?? [];

	for (let i = events.length - 1; i >= 0; i -= 1) {
		const event = events[i];
		if (event.type !== "review.started") continue;
		if (!laneEventMatches(laneNumber, event)) continue;
		const taskId = journalEventTaskId(event);
		if (!taskId || !activeIds.has(String(taskId))) continue;
		const payload = event.payload && typeof event.payload === "object" ? event.payload : {};
		const reviewType = payload.reviewType;
		const stepNumber = payload.stepNumber;
		if (typeof reviewType !== "string") continue;
		if (isReviewClosedForTaskStep(events, taskId, stepNumber)) continue;
		const activityPhase = REVIEW_TYPE_TO_ACTIVITY_PHASE[reviewType];
		if (!activityPhase) continue;
		return {
			activityPhase,
			activityPhaseLabel: ACTIVITY_PHASE_LABELS[activityPhase],
		};
	}

	for (const taskId of activeIds) {
		if (taskFailedWithoutRestart(events, String(taskId))) {
			return { activityPhase: "failed", activityPhaseLabel: ACTIVITY_PHASE_LABELS.failed };
		}
	}

	for (const taskId of activeIds) {
		if (taskHasReworkMarker(laneNumber, String(taskId), events)) {
			return { activityPhase: "rework", activityPhaseLabel: ACTIVITY_PHASE_LABELS.rework };
		}
	}

	// SP-901 (#327): a slot whose newest signal is a conflict-wait has no live
	// worker — do not fall through to heartbeat/worker phases that read as
	// "running" at a round barrier.
	if (conflictWait?.active) {
		return { activityPhase: "conflict_wait", activityPhaseLabel: ACTIVITY_PHASE_LABELS.conflict_wait };
	}

	const heartbeatMeta = resolveLaneHeartbeatMeta(laneNumber, events);
	if (heartbeatMeta.workerPhase === "launching") {
		return { activityPhase: "launching", activityPhaseLabel: ACTIVITY_PHASE_LABELS.launching };
	}
	if (heartbeatMeta.workerPhase === "pi") {
		return { activityPhase: "worker", activityPhaseLabel: ACTIVITY_PHASE_LABELS.worker };
	}
	if (heartbeatMeta.workerPhase === "verify") {
		return { activityPhase: "verifying", activityPhaseLabel: ACTIVITY_PHASE_LABELS.verifying };
	}
	// SP-934 (#400): a long gate subprocess (xcodebuild, spine-gate-*) owns the
	// lane — never read as the generic worker phase. The heartbeat column
	// surfaces the command via enrichLaneRowsWithSubprocessHeartbeat.
	if (heartbeatMeta.workerPhase === "subprocess") {
		return { activityPhase: "subprocess", activityPhaseLabel: ACTIVITY_PHASE_LABELS.subprocess };
	}

	const activeTasks = (classifiedTasks ?? []).filter((task) => activeIds.has(String(task.taskId)));
	if (activeTasks.some((task) => task.classification === "pending")) {
		return { activityPhase: "queued", activityPhaseLabel: ACTIVITY_PHASE_LABELS.queued };
	}

	return { activityPhase: "worker", activityPhaseLabel: ACTIVITY_PHASE_LABELS.worker };
}

export function resolveLaneAlert(laneNumber, journalTail, now = Date.now()) {
	const laneId = `lane-${laneNumber}`;
	for (let i = journalTail.length - 1; i >= 0; i -= 1) {
		const entry = journalTail[i];
		if (entry.laneId && entry.laneId !== laneId) continue;
		const ts = Date.parse(entry.timestamp);
		if (Number.isNaN(ts) || now - ts > LANE_ALERT_RECENT_MS) continue;
		if (entry.type === "lane.stall_killed") return "stall-killed";
		if (entry.type === "lane.checkpoint_warning") return "checkpoint-warning";
	}
	return null;
}

export function resolveLaneHeartbeatMeta(laneNumber, journalEvents) {
	for (let i = journalEvents.length - 1; i >= 0; i -= 1) {
		const event = journalEvents[i];
		if (event.type !== "lane.heartbeat") continue;
		if (!laneEventMatches(laneNumber, event)) continue;
		const payload = event.payload && typeof event.payload === "object" ? event.payload : {};
		return {
			heartbeatKind:
				typeof payload.heartbeatKind === "string" ? payload.heartbeatKind : null,
			workerPhase: typeof payload.workerPhase === "string" ? payload.workerPhase : null,
		};
	}
	return { heartbeatKind: null, workerPhase: null };
}

export function formatLaneHeartbeatDisplay({ workerPhase, heartbeatAgeSeconds }) {
	if (workerPhase === "launching") return "launching";
	if (heartbeatAgeSeconds == null) return "—";
	return `${heartbeatAgeSeconds}s`;
}

function formatJournalTailEntry(event) {
	return {
		eventId: event.eventId,
		type: event.type,
		timestamp: event.timestamp,
		laneId: event.laneId ?? null,
		taskId: event.taskId ?? null,
		summary: summarizeJournalEvent(event),
	};
}

function journalEventScopedToLane(laneNumber, event) {
	const laneId = `lane-${laneNumber}`;
	const payload = event.payload && typeof event.payload === "object" ? event.payload : {};
	if (event.laneId) return event.laneId === laneId;
	if (payload.laneNumber != null) return payload.laneNumber === laneNumber;
	return false;
}

export function buildLaneRecentEvents(laneNumber, journalEvents, limit = LANE_RECENT_EVENTS_LIMIT) {
	const matching = (journalEvents ?? []).filter(
		(event) => journalEventScopedToLane(laneNumber, event) && laneEventMatches(laneNumber, event),
	);
	return readJournalTail(matching, limit).map(formatJournalTailEntry);
}

export function readLogFileTailLines(filePath, lineCount = LANE_LOG_TAIL_LINES) {
	if (!filePath || !fs.existsSync(filePath)) return [];
	const content = fs.readFileSync(filePath, "utf-8");
	const lines = content.split("\n");
	if (lines.at(-1) === "") lines.pop();
	if (lines.length === 0) return [];
	return lines.slice(-lineCount);
}

export function resolveLaneWorkerLog(projectRoot, batchId, laneNumber, activeTaskIds, taskIds) {
	/** @type {string[]} */
	const orderedTaskIds = [];
	const seen = new Set();
	for (const taskId of [...(activeTaskIds ?? []), ...(taskIds ?? [])]) {
		if (!taskId || seen.has(taskId)) continue;
		seen.add(taskId);
		orderedTaskIds.push(String(taskId));
	}

	for (const taskId of orderedTaskIds) {
		const livePath = workerLiveLogPath(projectRoot, batchId, laneNumber, taskId);
		if (fs.existsSync(livePath)) {
			return { path: livePath, ref: workerLiveLogRef(batchId, laneNumber, taskId) };
		}
		const outputPath = workerOutputLogPath(projectRoot, batchId, laneNumber, taskId);
		if (fs.existsSync(outputPath)) {
			return { path: outputPath, ref: workerOutputLogRef(batchId, laneNumber, taskId) };
		}
	}

	const laneDir = path.join(
		projectRoot,
		".spine",
		"runtime",
		batchId,
		"lanes",
		`lane-${laneNumber}`,
	);
	if (!fs.existsSync(laneDir)) return null;

	/** @type {{ path: string, ref: string, mtime: number } | null} */
	let newest = null;
	for (const name of fs.readdirSync(laneDir)) {
		const isLive = name.startsWith("worker-live-") && name.endsWith(".log");
		const isOutput = name.startsWith("worker-output-") && name.endsWith(".log");
		if (!isLive && !isOutput) continue;
		const candidate = path.join(laneDir, name);
		const mtime = fs.statSync(candidate).mtimeMs;
		if (!newest || mtime >= newest.mtime) {
			const taskId = name.replace(/^worker-(?:live|output)-/, "").replace(/\.log$/, "");
			newest = {
				path: candidate,
				ref: isLive
					? workerLiveLogRef(batchId, laneNumber, taskId)
					: workerOutputLogRef(batchId, laneNumber, taskId),
				mtime,
			};
		}
	}

	return newest ? { path: newest.path, ref: newest.ref } : null;
}

/**
 * Discriminate why a lane's Worker log is empty (SP-935 / #347).
 *
 * Empty-state reason codes:
 * - `streaming_disabled`: live streaming is off (`lanes.streamWorkerOutputLive`
 *   unset/false) and no retained output log exists — nothing will stream.
 * - `no_output_yet`: streaming is enabled (or the log file already exists) but
 *   no bytes have been emitted yet.
 * - `log_missing`: streaming is enabled but the expected log file is absent —
 *   e.g. output was not retained for a succeeded worker.
 *
 * @param {object} params
 * @param {{ path: string, ref: string } | null} params.resolved Result of {@link resolveLaneWorkerLog}.
 * @param {boolean} params.hasTail Whether the resolved log produced any tail lines.
 * @param {boolean} [params.streamWorkerOutputLive]
 * @param {boolean} [params.hasRunningTask]
 * @returns {string | null} Reason code, or null when the log tail is non-empty.
 */
export function resolveEmptyLogReason({ resolved, hasTail, streamWorkerOutputLive = false, hasRunningTask = false }) {
	if (hasTail) return null;
	if (resolved) return "no_output_yet";
	if (!streamWorkerOutputLive) return "streaming_disabled";
	return hasRunningTask ? "no_output_yet" : "log_missing";
}

/**
 * Expected worker live-log ref for the running task, even before the file
 * exists (SP-936 / #348). Null when the lane has no running task or the
 * batchId is unknown.
 *
 * @param {string|null|undefined} batchId
 * @param {number} laneNumber
 * @param {string|null|undefined} runningTaskId
 * @returns {string | null}
 */
export function expectedLiveLogRef(batchId, laneNumber, runningTaskId) {
	if (!batchId || !runningTaskId) return null;
	return workerLiveLogRef(batchId, laneNumber, runningTaskId);
}

export function buildLaneLogTail(projectRoot, batchId, laneNumber, activeTaskIds, taskIds, options = {}) {
	const { streamWorkerOutputLive = false, hasRunningTask = false, runningTaskId = null } = options;
	const expectedLogRef = expectedLiveLogRef(batchId, laneNumber, runningTaskId);
	const resolved = resolveLaneWorkerLog(projectRoot, batchId, laneNumber, activeTaskIds, taskIds);
	if (!resolved) {
		return {
			logTail: [],
			workerLogRef: null,
			emptyLogReason: resolveEmptyLogReason({
				resolved: null,
				hasTail: false,
				streamWorkerOutputLive,
				hasRunningTask,
			}),
			expectedLogRef,
		};
	}
	const logTail = readLogFileTailLines(resolved.path, LANE_LOG_TAIL_LINES);
	return {
		logTail,
		workerLogRef: resolved.ref,
		emptyLogReason: resolveEmptyLogReason({
			resolved,
			hasTail: logTail.length > 0,
			streamWorkerOutputLive,
			hasRunningTask,
		}),
		expectedLogRef,
	};
}

export function buildLaneRows({
	lanes,
	classifiedTasks,
	stallConfig,
	currentWaveTaskIds = [],
	journalTail = [],
	journalEvents = [],
	metricsLines = [],
	projectRoot = null,
	batchId = null,
	now = Date.now(),
	diagnosis = null,
	streamWorkerOutputLive = false,
}) {
	const throughputByLane = deriveLanesThroughput({
		lanes,
		journalEvents,
		metricsLines,
		now,
	});
	// SP-942 (#400 item 2): pre-pass so overlap waiters can attribute the
	// blocking task — with exactly one running lane, the conflicting scope
	// must live on it.
	const runningTaskIdByLane = new Map(
		(lanes ?? []).map((lane) => [
			lane.laneNumber,
			computeRunningTaskIdForLane({ lane, classifiedTasks, currentWaveTaskIds, journalEvents }),
		]),
	);

	return (lanes ?? []).map((lane) => {
		const heartbeatMeta = resolveLaneHeartbeatMeta(lane.laneNumber, journalEvents);
		const heartbeatAgeSecondsValue = heartbeatAgeSeconds(lane.lastHeartbeatAt, now);
		const reviseReworkTaskId = resolveLaneReviseReworkTaskId({
			laneNumber: lane.laneNumber,
			laneTaskIds: lane.taskIds ?? [],
			journalEvents,
		});
		const runningTaskId = computeRunningTaskIdForLane({ lane, classifiedTasks, currentWaveTaskIds, journalEvents });
		const queuedTaskIds = computeQueuedTaskIdsForLane({
			lane,
			classifiedTasks,
			currentWaveTaskIds,
			laneTaskIds: lane.taskIds ?? [],
		});
		const activeTaskIds = computeActiveTaskIdsForLane({ lane, classifiedTasks, currentWaveTaskIds, journalEvents });
		const conflictWait = resolveLaneConflictWait(lane.laneNumber, journalEvents);
		const conflictWaitDetail = formatConflictWaitDetail(conflictWait);
		const queuedWait = resolveQueuedWaitReason({
			queuedTaskIds,
			runningTaskId,
			conflictWaitDetail,
			otherRunningTaskIds: [...runningTaskIdByLane.entries()]
				.filter(([laneNumber]) => laneNumber !== lane.laneNumber)
				.map(([, taskId]) => taskId),
		});
		const activity = resolveLaneActivityPhase({
			laneNumber: lane.laneNumber,
			activeTaskIds,
			classifiedTasks,
			journalEvents,
			conflictWait,
		});
		const throughput =
			throughputByLane.get(lane.laneNumber) ?? emptyLaneThroughputStats();
		const recentEvents = buildLaneRecentEvents(lane.laneNumber, journalEvents);
		const logDetail =
			projectRoot && batchId
				? buildLaneLogTail(
						projectRoot,
						batchId,
						lane.laneNumber,
						activeTaskIds,
						lane.taskIds ?? [],
						{
							streamWorkerOutputLive,
							hasRunningTask: runningTaskId != null,
							runningTaskId,
						},
					)
				: {
						logTail: [],
						workerLogRef: null,
						emptyLogReason: resolveEmptyLogReason({
							resolved: null,
							hasTail: false,
							streamWorkerOutputLive,
							hasRunningTask: runningTaskId != null,
						}),
						expectedLogRef: expectedLiveLogRef(batchId, lane.laneNumber, runningTaskId),
					};
		return {
			laneId: lane.laneId ?? `lane-${lane.laneNumber}`,
			laneNumber: lane.laneNumber,
			status: classifyLaneStatus({
				lane,
				classifiedTasks,
				stallConfig,
				now,
				diagnosis,
				conflictWaitActive: conflictWait.active,
				reviseReworkTaskId,
			}),
			activeTaskIds,
			runningTaskId,
			reviseReworkTaskId,
			queuedTaskIds,
			queuedWaitReason: queuedWait?.waitReason ?? null,
			queuedWaitBlockedBy: queuedWait?.blockedByTaskId ?? null,
			queuedWaitCause: queuedWait?.waitCause ?? null,
			activityPhase: activity.activityPhase,
			activityPhaseLabel: activity.activityPhaseLabel,
			conflictWait: conflictWait.active,
			conflictWaitDetail,
			taskIds: lane.taskIds ?? [],
			heartbeatAgeSeconds: heartbeatAgeSecondsValue,
			heartbeatKind: heartbeatMeta.heartbeatKind,
			workerPhase: heartbeatMeta.workerPhase,
			heartbeatDisplay: formatLaneHeartbeatDisplay({
				workerPhase: heartbeatMeta.workerPhase,
				heartbeatAgeSeconds: heartbeatAgeSecondsValue,
			}),
			worktree: truncateWorktreePath(lane.worktreePath),
			laneAlert: resolveLaneAlert(lane.laneNumber, journalTail, now),
			throughput,
			recentEvents,
			logTail: logDetail.logTail,
			workerLogRef: logDetail.workerLogRef,
			emptyLogReason: logDetail.emptyLogReason ?? null,
			expectedLogRef: logDetail.expectedLogRef ?? null,
		};
	});
}
