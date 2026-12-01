import assert from "node:assert/strict";
import test from "node:test";
import {
	resolveLaneActivityPhase,
	resolveLaneConflictWait,
	buildLaneRows,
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

	assert.equal(rows[1].status, "running");
	assert.equal(rows[1].activityPhase, "worker");
	assert.equal(rows[1].conflictWait, false);
	assert.equal(rows[1].conflictWaitDetail, null);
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
