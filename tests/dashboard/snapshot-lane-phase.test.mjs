import assert from "node:assert/strict";
import test from "node:test";
import {
	buildLaneRows,
	classifyLaneStatus,
	computeRunningTaskIdForLane,
	resolveLaneActivityPhase,
	resolveLaneConflictWait,
	resolveLaneReviseReworkTaskId,
} from "../../src/dashboard/snapshot-lanes.mjs";
import { resolveStallConfig } from "../../src/batch/heartbeat.mjs";

const classifiedRunning = [
	{ taskId: "TP-001", laneNumber: 1, status: "running", classification: "running" },
];

test("resolveLaneActivityPhase: heartbeat pi → worker", () => {
	const result = resolveLaneActivityPhase({
		laneNumber: 1,
		activeTaskIds: ["TP-001"],
		classifiedTasks: classifiedRunning,
		journalEvents: [
			{
				type: "lane.heartbeat",
				laneId: "lane-1",
				payload: { laneNumber: 1, workerPhase: "pi" },
			},
		],
	});
	assert.equal(result.activityPhase, "worker");
	assert.equal(result.activityPhaseLabel, "worker");
});

test("resolveLaneActivityPhase: open code review.started → code review", () => {
	const result = resolveLaneActivityPhase({
		laneNumber: 1,
		activeTaskIds: ["TP-001"],
		classifiedTasks: classifiedRunning,
		journalEvents: [
			{
				type: "lane.heartbeat",
				laneId: "lane-1",
				payload: { laneNumber: 1, workerPhase: "pi" },
			},
			{
				type: "review.started",
				laneId: "lane-1",
				taskId: "TP-001",
				payload: { laneNumber: 1, reviewType: "code", stepNumber: 2 },
			},
		],
	});
	assert.equal(result.activityPhase, "code_review");
	assert.equal(result.activityPhaseLabel, "code review");
});

test("resolveLaneActivityPhase: open final review.started → final review", () => {
	const result = resolveLaneActivityPhase({
		laneNumber: 1,
		activeTaskIds: ["TP-001"],
		classifiedTasks: classifiedRunning,
		journalEvents: [
			{
				type: "review.started",
				laneId: "lane-1",
				taskId: "TP-001",
				payload: { laneNumber: 1, reviewType: "final", stepNumber: 4 },
			},
		],
	});
	assert.equal(result.activityPhase, "final_review");
	assert.equal(result.activityPhaseLabel, "final review");
});

test("resolveLaneActivityPhase: closed review.started falls through to worker heartbeat", () => {
	const result = resolveLaneActivityPhase({
		laneNumber: 1,
		activeTaskIds: ["TP-001"],
		classifiedTasks: classifiedRunning,
		journalEvents: [
			{
				type: "review.started",
				laneId: "lane-1",
				taskId: "TP-001",
				payload: { laneNumber: 1, reviewType: "code", stepNumber: 2 },
			},
			{
				type: "review.completed",
				laneId: "lane-1",
				taskId: "TP-001",
				payload: { laneNumber: 1, reviewType: "code", stepNumber: 2, verdict: "APPROVE" },
			},
			{
				type: "lane.heartbeat",
				laneId: "lane-1",
				payload: { laneNumber: 1, workerPhase: "pi" },
			},
		],
	});
	assert.equal(result.activityPhase, "worker");
});

test("resolveLaneActivityPhase: lane.completed code_rework → rework", () => {
	const result = resolveLaneActivityPhase({
		laneNumber: 1,
		activeTaskIds: ["TP-001"],
		classifiedTasks: classifiedRunning,
		journalEvents: [
			{
				type: "lane.completed",
				laneId: "lane-1",
				taskId: "TP-001",
				payload: { laneNumber: 1, phase: "code_rework" },
			},
		],
	});
	assert.equal(result.activityPhase, "rework");
	assert.equal(result.activityPhaseLabel, "rework");
});

test("resolveLaneActivityPhase: no active tasks → em dash", () => {
	const result = resolveLaneActivityPhase({
		laneNumber: 1,
		activeTaskIds: [],
		classifiedTasks: [],
		journalEvents: [
			{
				type: "lane.heartbeat",
				laneId: "lane-1",
				payload: { laneNumber: 1, workerPhase: "pi" },
			},
		],
	});
	assert.equal(result.activityPhase, "idle");
	assert.equal(result.activityPhaseLabel, "—");
});

test("buildLaneRows exposes activityPhase fields", () => {
	const stallConfig = resolveStallConfig({});
	const rows = buildLaneRows({
		lanes: [
			{ laneNumber: 1, laneId: "lane-1", taskIds: ["TP-001"], lastHeartbeatAt: Date.now() },
		],
		classifiedTasks: classifiedRunning,
		stallConfig,
		currentWaveTaskIds: ["TP-001"],
		journalEvents: [
			{
				type: "lane.heartbeat",
				laneId: "lane-1",
				payload: { laneNumber: 1, workerPhase: "pi" },
			},
		],
	});
	assert.equal(rows[0].activityPhase, "worker");
	assert.equal(rows[0].activityPhaseLabel, "worker");
});

// SP-901 (#327/#358): free-slot conflict-wait vs live worker vs idle.
const conflictWaitEvent = {
	type: "lane.slot_conflict_wait",
	timestamp: new Date(Date.parse("2026-06-20T12:05:00.000Z")).toISOString(),
	payload: {
		event: "lane.slot_conflict_wait",
		slot: 1,
		reason: "scope_conflict",
		blockedByOverlap: [{ vlId: "vl-2", overlapsWith: "vl-1" }],
		queuedBehindRunning: [],
		runningVlIds: ["vl-1"],
		readyCount: 1,
	},
};

test("resolveLaneActivityPhase: slot conflict-wait → conflict wait, not worker/queued", () => {
	const result = resolveLaneActivityPhase({
		laneNumber: 1,
		activeTaskIds: ["TP-001"],
		classifiedTasks: [
			{ taskId: "TP-001", laneNumber: 1, status: "pending", classification: "pending" },
		],
		journalEvents: [
			{
				type: "lane.heartbeat",
				laneId: "lane-1",
				payload: { laneNumber: 1, workerPhase: "pi" },
			},
			conflictWaitEvent,
		],
		conflictWait: resolveLaneConflictWait(1, [conflictWaitEvent]),
	});
	assert.equal(result.activityPhase, "conflict_wait");
	assert.equal(result.activityPhaseLabel, "conflict wait");
});

test("resolveLaneActivityPhase: occupancy newer than conflict-wait → worker heartbeat", () => {
	const events = [
		conflictWaitEvent,
		{ type: "task.started", laneId: "lane-1", payload: { laneNumber: 1, taskId: "TP-002" } },
		{
			type: "lane.heartbeat",
			laneId: "lane-1",
			payload: { laneNumber: 1, workerPhase: "pi" },
		},
	];
	const result = resolveLaneActivityPhase({
		laneNumber: 1,
		activeTaskIds: ["TP-002"],
		classifiedTasks: classifiedRunning,
		journalEvents: events,
		conflictWait: resolveLaneConflictWait(1, events),
	});
	assert.equal(result.activityPhase, "worker");
});

test("resolveLaneActivityPhase: conflict-wait for another slot does not leak", () => {
	const result = resolveLaneActivityPhase({
		laneNumber: 2,
		activeTaskIds: ["TP-009"],
		classifiedTasks: [
			{ taskId: "TP-009", laneNumber: 2, status: "pending", classification: "pending" },
		],
		journalEvents: [conflictWaitEvent],
		conflictWait: resolveLaneConflictWait(2, [conflictWaitEvent]),
	});
	assert.equal(result.activityPhase, "queued");
});

test("buildLaneRows: conflict-wait lane row is distinguishable from live worker row", () => {
	const stallConfig = resolveStallConfig({});
	const rows = buildLaneRows({
		lanes: [
			{ laneNumber: 1, laneId: "lane-1", taskIds: ["TP-001"], lastHeartbeatAt: Date.now() - 10 * 60 * 1000 },
			{ laneNumber: 2, laneId: "lane-2", taskIds: ["TP-002"], lastHeartbeatAt: Date.now() },
		],
		classifiedTasks: [
			{ taskId: "TP-001", laneNumber: 1, status: "pending", classification: "pending" },
			{ taskId: "TP-002", laneNumber: 2, status: "running", classification: "running" },
		],
		stallConfig,
		currentWaveTaskIds: ["TP-001", "TP-002"],
		journalEvents: [
			{
				type: "lane.heartbeat",
				laneId: "lane-2",
				payload: { laneNumber: 2, workerPhase: "pi" },
			},
			conflictWaitEvent, // lane-2 heartbeat is newer but must not suppress lane-1's wait
		],
	});

	assert.equal(rows[0].status, "conflict_wait");
	assert.equal(rows[0].activityPhase, "conflict_wait");
	assert.equal(rows[0].activityPhaseLabel, "conflict wait");
	assert.equal(rows[0].conflictWait, true);
	assert.equal(rows[0].conflictWaitDetail.slot, 1);
	assert.equal(rows[0].conflictWaitDetail.reason, "scope_conflict");
	assert.deepEqual(rows[0].conflictWaitDetail.runningVlIds, ["vl-1"]);
	// SP-942 (#400 item 2): the overlap waiter names the single running
	// blocker's task, not just an unexplained queue count.
	assert.equal(rows[0].queuedWaitReason, "waiting on TP-002 (overlapping File Scope)");
	assert.equal(rows[0].queuedWaitBlockedBy, "TP-002");
	assert.equal(rows[0].queuedWaitCause, "scope_overlap");

	assert.equal(rows[1].status, "running");
	assert.equal(rows[1].activityPhase, "worker");
	assert.equal(rows[1].conflictWait, false);
	assert.equal(rows[1].conflictWaitDetail, null);
	// Disjoint parallel worker lane: busy with nothing queued — no waiter copy.
	assert.equal(rows[1].queuedWaitReason, null);
});

test("buildLaneRows: fully idle lane with stale conflict-wait signal stays honest idle", () => {
	const stallConfig = resolveStallConfig({});
	const rows = buildLaneRows({
		lanes: [{ laneNumber: 1, laneId: "lane-1", taskIds: ["TP-001"] }],
		classifiedTasks: [
			{ taskId: "TP-001", laneNumber: 1, status: "succeeded", classification: "terminal-success" },
		],
		stallConfig,
		currentWaveTaskIds: [],
		journalEvents: [
			{ type: "task.started", laneId: "lane-1", payload: { laneNumber: 1, taskId: "TP-001" } },
			conflictWaitEvent,
		],
	});
	// Task done + no active work: completed/idle wins over the historical wait.
	assert.equal(rows[0].status, "completed");
	assert.equal(rows[0].activityPhase, "idle");
});

// SP-934 (#400): lane occupancy honesty during REVISE rework / long verify.
// Batch-state status can drift terminal while the rework worker still owns
// the lane; the journal is the occupancy source of truth.
const reviseReworkJournal = [
	{ type: "task.started", laneId: "lane-1", payload: { laneNumber: 1, taskId: "SP-109" } },
	{ type: "review.started", laneId: "lane-1", taskId: "SP-109", payload: { laneNumber: 1, reviewType: "code", stepNumber: 2 } },
	{ type: "review.completed", laneId: "lane-1", taskId: "SP-109", payload: { laneNumber: 1, reviewType: "code", stepNumber: 2, verdict: "REVISE" } },
	{ type: "lane.heartbeat", laneId: "lane-1", payload: { laneNumber: 1, workerPhase: "pi" } },
];

test("resolveLaneReviseReworkTaskId: REVISE verdict as newest review event → rework occupies lane", () => {
	assert.equal(
		resolveLaneReviseReworkTaskId({
			laneNumber: 1,
			laneTaskIds: ["SP-109"],
			journalEvents: reviseReworkJournal,
		}),
		"SP-109",
	);
});

test("resolveLaneReviseReworkTaskId: open review.started occupies the lane", () => {
	assert.equal(
		resolveLaneReviseReworkTaskId({
			laneNumber: 1,
			laneTaskIds: ["SP-109"],
			journalEvents: [
				{ type: "task.started", laneId: "lane-1", payload: { laneNumber: 1, taskId: "SP-109" } },
				{ type: "review.started", laneId: "lane-1", taskId: "SP-109", payload: { laneNumber: 1, reviewType: "final", stepNumber: 4 } },
			],
		}),
		"SP-109",
	);
});

test("resolveLaneReviseReworkTaskId: APPROVE verdict, exhausted review, and terminal lane events do not occupy", () => {
	const base = { laneNumber: 1, laneTaskIds: ["SP-109"] };
	const closedReview = [
		{ type: "review.started", laneId: "lane-1", taskId: "SP-109", payload: { laneNumber: 1, reviewType: "code", stepNumber: 2 } },
		{ type: "review.completed", laneId: "lane-1", taskId: "SP-109", payload: { laneNumber: 1, reviewType: "code", stepNumber: 2, verdict: "APPROVE" } },
	];
	assert.equal(resolveLaneReviseReworkTaskId({ ...base, journalEvents: closedReview }), null);
	assert.equal(
		resolveLaneReviseReworkTaskId({
			...base,
			journalEvents: [...closedReview, { type: "lane.completed", laneId: "lane-1", taskId: "SP-109", payload: { laneNumber: 1 } }],
		}),
		null,
	);
	assert.equal(
		resolveLaneReviseReworkTaskId({
			...base,
			journalEvents: [...closedReview, { type: "task.completed", laneId: "lane-1", taskId: "SP-109", payload: { laneNumber: 1 } }],
		}),
		null,
	);
	assert.equal(
		resolveLaneReviseReworkTaskId({
			...base,
			journalEvents: [{ type: "review.exhausted", laneId: "lane-1", taskId: "SP-109", payload: { laneNumber: 1, reviewType: "code" } }],
		}),
		null,
	);
});

test("resolveLaneReviseReworkTaskId: rework lane.completed marker occupies until re-review starts", () => {
	const events = [
		...reviseReworkJournal,
		{ type: "lane.completed", laneId: "lane-1", taskId: "SP-109", payload: { laneNumber: 1, phase: "code_rework" } },
	];
	assert.equal(
		resolveLaneReviseReworkTaskId({ laneNumber: 1, laneTaskIds: ["SP-109"], journalEvents: events }),
		"SP-109",
	);
	// Re-review starting owns occupancy instead (open review cycle).
	const reReview = [
		...events,
		{ type: "review.started", laneId: "lane-1", taskId: "SP-109", payload: { laneNumber: 1, reviewType: "code", stepNumber: 2, attempt: 2 } },
	];
	assert.equal(
		resolveLaneReviseReworkTaskId({ laneNumber: 1, laneTaskIds: ["SP-109"], journalEvents: reReview }),
		"SP-109",
	);
});

test("resolveLaneReviseReworkTaskId: unassigned task ids and other lanes are ignored", () => {
	// Task not assigned to this lane → no occupancy leak.
	assert.equal(
		resolveLaneReviseReworkTaskId({ laneNumber: 1, laneTaskIds: ["SP-113"], journalEvents: reviseReworkJournal }),
		null,
	);
	// Other lane's REVISE event does not leak to this lane.
	assert.equal(
		resolveLaneReviseReworkTaskId({
			laneNumber: 1,
			laneTaskIds: ["SP-109"],
			journalEvents: [
				{ type: "review.completed", laneId: "lane-2", taskId: "SP-109", payload: { laneNumber: 2, reviewType: "code", stepNumber: 2, verdict: "REVISE" } },
			],
		}),
		null,
	);
});

test("computeRunningTaskIdForLane: REVISE rework keeps occupancy when batch-state drifted succeeded", () => {
	assert.equal(
		computeRunningTaskIdForLane({
			lane: { laneNumber: 1, laneId: "lane-1", taskIds: ["SP-109"] },
			classifiedTasks: [{ taskId: "SP-109", laneNumber: 1, status: "succeeded", classification: "terminal-success" }],
			currentWaveTaskIds: ["SP-109"],
			journalEvents: reviseReworkJournal,
		}),
		"SP-109",
	);
});

test("computeRunningTaskIdForLane: running-status task keeps occupancy outside the wave slice", () => {
	const lane = { laneNumber: 1, laneId: "lane-1", taskIds: ["SP-109"] };
	assert.equal(
		computeRunningTaskIdForLane({
			lane,
			classifiedTasks: [{ taskId: "SP-109", laneNumber: 1, status: "running", classification: "running" }],
			currentWaveTaskIds: ["SP-999"],
			journalEvents: [],
		}),
		"SP-109",
	);
	// No journal and no running status → unchanged null.
	assert.equal(
		computeRunningTaskIdForLane({
			lane,
			classifiedTasks: [{ taskId: "SP-109", laneNumber: 1, status: "succeeded", classification: "terminal-success" }],
			currentWaveTaskIds: [],
			journalEvents: [],
		}),
		null,
	);
});

test("buildLaneRows: mid-REVISE lane with drifted succeeded status shows running + worker phase, not idle", () => {
	const stallConfig = resolveStallConfig({});
	const rows = buildLaneRows({
		lanes: [{ laneNumber: 1, laneId: "lane-1", taskIds: ["SP-109"], lastHeartbeatAt: Date.now() }],
		classifiedTasks: [{ taskId: "SP-109", laneNumber: 1, status: "succeeded", classification: "terminal-success" }],
		stallConfig,
		currentWaveTaskIds: ["SP-109"],
		journalEvents: reviseReworkJournal,
	});
	assert.equal(rows[0].status, "running");
	assert.equal(rows[0].runningTaskId, "SP-109");
	assert.equal(rows[0].reviseReworkTaskId, "SP-109");
	assert.equal(rows[0].activityPhase, "worker");
	assert.equal(rows[0].activityPhaseLabel, "worker");
});

test("buildLaneRows: rework occupancy goes stale when rework heartbeats stop", () => {
	const stallConfig = resolveStallConfig({ lanes: { stallTimeoutMinutes: 1 } });
	const rows = buildLaneRows({
		lanes: [{ laneNumber: 1, laneId: "lane-1", taskIds: ["SP-109"], lastHeartbeatAt: Date.now() - 5 * 60 * 1000 }],
		classifiedTasks: [{ taskId: "SP-109", laneNumber: 1, status: "succeeded", classification: "terminal-success" }],
		stallConfig,
		currentWaveTaskIds: ["SP-109"],
		journalEvents: reviseReworkJournal,
	});
	assert.equal(rows[0].status, "stale");
	assert.equal(rows[0].runningTaskId, "SP-109");
});

test("buildLaneRows: closed review pipeline stays honest completed/idle (no false occupancy)", () => {
	const stallConfig = resolveStallConfig({});
	const rows = buildLaneRows({
		lanes: [{ laneNumber: 1, laneId: "lane-1", taskIds: ["SP-109"] }],
		classifiedTasks: [{ taskId: "SP-109", laneNumber: 1, status: "succeeded", classification: "terminal-success" }],
		stallConfig,
		currentWaveTaskIds: ["SP-109"],
		journalEvents: [
			{ type: "task.started", laneId: "lane-1", payload: { laneNumber: 1, taskId: "SP-109" } },
			{ type: "review.started", laneId: "lane-1", taskId: "SP-109", payload: { laneNumber: 1, reviewType: "code", stepNumber: 2 } },
			{ type: "review.completed", laneId: "lane-1", taskId: "SP-109", payload: { laneNumber: 1, reviewType: "code", stepNumber: 2, verdict: "APPROVE" } },
		],
	});
	assert.equal(rows[0].status, "completed");
	assert.equal(rows[0].runningTaskId, null);
	assert.equal(rows[0].activityPhase, "idle");
});

test("resolveLaneActivityPhase: subprocess heartbeat → subprocess phase", () => {
	const result = resolveLaneActivityPhase({
		laneNumber: 1,
		activeTaskIds: ["SP-109"],
		classifiedTasks: [{ taskId: "SP-109", laneNumber: 1, status: "running", classification: "running" }],
		journalEvents: [
			{ type: "lane.heartbeat", laneId: "lane-1", payload: { laneNumber: 1, workerPhase: "subprocess", subprocessCommand: "xcodebuild test" } },
		],
	});
	assert.equal(result.activityPhase, "subprocess");
	assert.equal(result.activityPhaseLabel, "subprocess");
});

test("classifyLaneStatus: REVISE rework overrides drifted completed status", () => {
	const stallConfig = resolveStallConfig({});
	const lane = { laneNumber: 1, laneId: "lane-1", taskIds: ["SP-109"], lastHeartbeatAt: Date.now() };
	const classifiedTasks = [{ taskId: "SP-109", laneNumber: 1, status: "succeeded", classification: "terminal-success" }];
	assert.equal(
		classifyLaneStatus({ lane, classifiedTasks, stallConfig, reviseReworkTaskId: "SP-109" }),
		"running",
	);
	assert.equal(classifyLaneStatus({ lane, classifiedTasks, stallConfig, reviseReworkTaskId: null }), "completed");
});
