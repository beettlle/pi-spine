import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
	buildLaneLogTail,
	buildLaneRows,
	classifyLaneStatus,
	computeActiveTaskIdsForLane,
	computeQueuedTaskIdsForLane,
	computeRunningTaskIdForLane,
	resolveLaneConflictWait,
	resolveEmptyLogReason,
	resolveQueuedWaitReason,
} from "../../src/dashboard/snapshot-lanes.mjs";
import { resolveStallConfig } from "../../src/batch/heartbeat.mjs";

const BASE_TS = Date.parse("2026-06-20T12:00:00.000Z");

test("computeActiveTaskIdsForLane returns running/pending tasks in current wave only", () => {
	const classifiedTasks = [
		{ taskId: "TP-001", laneNumber: 1, status: "succeeded", classification: "terminal-success" },
		{ taskId: "TP-002", laneNumber: 1, status: "running", classification: "running" },
		{ taskId: "TP-003", laneNumber: 2, status: "pending", classification: "pending" },
	];
	const lane = { laneNumber: 1, laneId: "lane-1", taskIds: ["TP-001", "TP-002"] };

	assert.deepEqual(
		computeActiveTaskIdsForLane({
			lane,
			classifiedTasks,
			currentWaveTaskIds: ["TP-002", "TP-003"],
		}),
		["TP-002"],
	);
});

test("computeRunningTaskIdForLane returns at most one running task in current wave", () => {
	const classifiedTasks = [
		{ taskId: "TP-001", laneNumber: 1, status: "succeeded", classification: "terminal-success" },
		{ taskId: "TP-002", laneNumber: 1, status: "running", classification: "running" },
		{ taskId: "TP-003", laneNumber: 1, status: "pending", classification: "pending" },
	];
	const lane = { laneNumber: 1, laneId: "lane-1", taskIds: ["TP-001", "TP-002", "TP-003"] };

	assert.equal(
		computeRunningTaskIdForLane({
			lane,
			classifiedTasks,
			currentWaveTaskIds: ["TP-002", "TP-003"],
		}),
		"TP-002",
	);
	assert.equal(
		computeRunningTaskIdForLane({
			lane,
			classifiedTasks: [
				{ taskId: "TP-001", laneNumber: 1, status: "succeeded", classification: "terminal-success" },
			],
			currentWaveTaskIds: ["TP-001"],
		}),
		null,
	);
});

test("computeQueuedTaskIdsForLane returns pending tasks in lane.taskIds order", () => {
	const classifiedTasks = [
		{ taskId: "TP-001", laneNumber: 1, status: "succeeded", classification: "terminal-success" },
		{ taskId: "TP-002", laneNumber: 1, status: "running", classification: "running" },
		{ taskId: "TP-003", laneNumber: 1, status: "pending", classification: "pending" },
		{ taskId: "TP-004", laneNumber: 1, status: "pending", classification: "pending" },
	];
	const lane = { laneNumber: 1, laneId: "lane-1", taskIds: ["TP-001", "TP-004", "TP-002", "TP-003"] };

	assert.deepEqual(
		computeQueuedTaskIdsForLane({
			lane,
			classifiedTasks,
			currentWaveTaskIds: ["TP-002", "TP-003", "TP-004"],
		}),
		["TP-004", "TP-003"],
	);
});

// SP-942 (#400 item 2): serialized-waiter reason.

test("resolveQueuedWaitReason: no queued tasks or no blocker → null", () => {
	assert.equal(resolveQueuedWaitReason({ queuedTaskIds: [], runningTaskId: "TP-2" }), null);
	assert.equal(
		resolveQueuedWaitReason({ queuedTaskIds: ["TP-3"], runningTaskId: null, conflictWaitDetail: null }),
		null,
	);
});

test("resolveQueuedWaitReason: busy VL serial queue names the running blocker", () => {
	assert.deepEqual(
		resolveQueuedWaitReason({ queuedTaskIds: ["TP-3", "TP-4"], runningTaskId: "TP-2" }),
		{
			waitReason: "waiting on TP-2 (overlapping File Scope)",
			blockedByTaskId: "TP-2",
			waitCause: "vl_serial_queue",
		},
	);
});

test("resolveQueuedWaitReason: single running lane attributes the overlap blocker", () => {
	assert.deepEqual(
		resolveQueuedWaitReason({
			queuedTaskIds: ["TP-3"],
			runningTaskId: null,
			conflictWaitDetail: { blockedByOverlap: [{ vlId: "vl-2", overlapsWith: "vl-1" }] },
			otherRunningTaskIds: ["TP-1"],
		}),
		{
			waitReason: "waiting on TP-1 (overlapping File Scope)",
			blockedByTaskId: "TP-1",
			waitCause: "scope_overlap",
		},
	);
});

test("resolveQueuedWaitReason: ambiguous running lanes degrade to the blocking VL id", () => {
	assert.deepEqual(
		resolveQueuedWaitReason({
			queuedTaskIds: ["TP-3"],
			runningTaskId: null,
			conflictWaitDetail: { blockedByOverlap: [{ vlId: "vl-2", overlapsWith: "vl-1" }] },
			otherRunningTaskIds: ["TP-1", "TP-9"],
		}),
		{
			waitReason: "waiting on vl-1 (overlapping File Scope)",
			blockedByTaskId: null,
			waitCause: "scope_overlap",
		},
	);
});

test("resolveQueuedWaitReason: unknown blocker degrades to the bare overlap reason", () => {
	assert.deepEqual(
		resolveQueuedWaitReason({
			queuedTaskIds: ["TP-3"],
			runningTaskId: null,
			conflictWaitDetail: { blockedByOverlap: [{ vlId: null, overlapsWith: null }] },
			otherRunningTaskIds: [],
		}),
		{
			waitReason: "waiting on overlapping File Scope work",
			blockedByTaskId: null,
			waitCause: "scope_overlap",
		},
	);
});

test("buildLaneRows exposes runningTaskId, queuedTaskIds, and deprecated activeTaskIds union", () => {
	const stallConfig = resolveStallConfig({});
	const rows = buildLaneRows({
		lanes: [
			{
				laneNumber: 1,
				laneId: "lane-1",
				taskIds: ["TP-001", "TP-002", "TP-003", "TP-004"],
				lastHeartbeatAt: Date.now(),
			},
		],
		classifiedTasks: [
			{ taskId: "TP-001", laneNumber: 1, status: "succeeded", classification: "terminal-success" },
			{ taskId: "TP-002", laneNumber: 1, status: "running", classification: "running" },
			{ taskId: "TP-003", laneNumber: 1, status: "pending", classification: "pending" },
			{ taskId: "TP-004", laneNumber: 1, status: "pending", classification: "pending" },
		],
		stallConfig,
		currentWaveTaskIds: ["TP-002", "TP-003", "TP-004"],
	});

	assert.equal(rows[0].runningTaskId, "TP-002");
	assert.deepEqual(rows[0].queuedTaskIds, ["TP-003", "TP-004"]);
	assert.deepEqual(rows[0].activeTaskIds, ["TP-002", "TP-003", "TP-004"]);
	// SP-942: the serialized waiter names its blocking task, not just a count.
	assert.equal(rows[0].queuedWaitReason, "waiting on TP-002 (overlapping File Scope)");
	assert.equal(rows[0].queuedWaitBlockedBy, "TP-002");
	assert.equal(rows[0].queuedWaitCause, "vl_serial_queue");
});

test("buildLaneRows exposes activeTaskIds separate from batch assignment", () => {
	const stallConfig = resolveStallConfig({});
	const rows = buildLaneRows({
		lanes: [
			{ laneNumber: 1, laneId: "lane-1", taskIds: ["TP-001", "TP-002"], lastHeartbeatAt: Date.now() },
			{ laneNumber: 2, laneId: "lane-2", taskIds: ["TP-003"], lastHeartbeatAt: Date.now() },
		],
		classifiedTasks: [
			{ taskId: "TP-001", laneNumber: 1, status: "succeeded", classification: "terminal-success" },
			{ taskId: "TP-002", laneNumber: 1, status: "running", classification: "running" },
			{ taskId: "TP-003", laneNumber: 2, status: "pending", classification: "pending" },
		],
		stallConfig,
		currentWaveTaskIds: ["TP-002", "TP-003"],
	});

	assert.deepEqual(rows[0].activeTaskIds, ["TP-002"]);
	assert.equal(rows[0].runningTaskId, "TP-002");
	assert.deepEqual(rows[0].queuedTaskIds, []);
	assert.deepEqual(rows[0].taskIds, ["TP-001", "TP-002"]);
	assert.deepEqual(rows[1].activeTaskIds, ["TP-003"]);
	assert.equal(rows[1].runningTaskId, null);
	assert.deepEqual(rows[1].queuedTaskIds, ["TP-003"]);
});

test("buildLaneRows: disjoint-scope busy lane and reasonless queue get no false waiter reason (SP-942)", () => {
	const stallConfig = resolveStallConfig({});
	const rows = buildLaneRows({
		lanes: [
			{ laneNumber: 1, laneId: "lane-1", taskIds: ["TP-001", "TP-002"], lastHeartbeatAt: Date.now() },
			{ laneNumber: 2, laneId: "lane-2", taskIds: ["TP-003"], lastHeartbeatAt: Date.now() },
		],
		classifiedTasks: [
			{ taskId: "TP-001", laneNumber: 1, status: "succeeded", classification: "terminal-success" },
			{ taskId: "TP-002", laneNumber: 1, status: "running", classification: "running" },
			{ taskId: "TP-003", laneNumber: 2, status: "pending", classification: "pending" },
		],
		stallConfig,
		currentWaveTaskIds: ["TP-002", "TP-003"],
	});

	// Lane 1: disjoint parallel work, busy with nothing queued — no reason.
	assert.deepEqual(rows[0].queuedTaskIds, []);
	assert.equal(rows[0].queuedWaitReason, null);
	// Lane 2: queued with nothing running and no active conflict-wait — no reason.
	assert.deepEqual(rows[1].queuedTaskIds, ["TP-003"]);
	assert.equal(rows[1].queuedWaitReason, null);
	assert.equal(rows[1].queuedWaitBlockedBy, null);
	assert.equal(rows[1].queuedWaitCause, null);
});

test("buildLaneRows attaches per-lane throughput stats from journal", () => {
	const stallConfig = resolveStallConfig({});
	const rows = buildLaneRows({
		lanes: [{ laneNumber: 1, laneId: "lane-1", taskIds: ["TP-001"], lastHeartbeatAt: Date.now() }],
		classifiedTasks: [
			{ taskId: "TP-001", laneNumber: 1, status: "succeeded", classification: "terminal-success" },
		],
		stallConfig,
		currentWaveTaskIds: [],
		journalEvents: [
			{
				type: "task.started",
				laneId: "lane-1",
				taskId: "TP-001",
				timestamp: new Date(BASE_TS).toISOString(),
			},
			{
				type: "task.completed",
				laneId: "lane-1",
				taskId: "TP-001",
				timestamp: new Date(BASE_TS + 60 * 60 * 1000).toISOString(),
			},
		],
	});

	assert.equal(rows[0].throughput.completedCount, 1);
	assert.equal(rows[0].throughput.activeElapsedMs, 60 * 60 * 1000);
	assert.equal(rows[0].throughput.throughputTasksPerHour, 1);
});

// SP-901 (#327/#358): free-slot conflict-wait honesty.
const conflictWaitPayload = {
	slot: 1,
	reason: "scope_conflict",
	blockedByOverlap: [{ vlId: "vl-2", overlapsWith: "vl-1" }],
	queuedBehindRunning: [],
	runningVlIds: ["vl-1"],
	readyCount: 1,
};

test("resolveLaneConflictWait: active when conflict-wait is the newest slot signal", () => {
	const result = resolveLaneConflictWait(1, [
		{ type: "task.started", laneId: "lane-1", payload: { laneNumber: 1, taskId: "TP-001" } },
		{
			type: "lane.slot_conflict_wait",
			payload: { ...conflictWaitPayload, event: "lane.slot_conflict_wait" },
		},
	]);
	assert.equal(result.active, true);
	assert.equal(result.payload.slot, 1);
	assert.deepEqual(result.payload.blockedByOverlap, [{ vlId: "vl-2", overlapsWith: "vl-1" }]);
});

test("resolveLaneConflictWait: inactive when lane occupancy is newer than the wait", () => {
	const result = resolveLaneConflictWait(1, [
		{ type: "lane.slot_conflict_wait", payload: { ...conflictWaitPayload } },
		// Blocker settled: the slot took a VL and its worker started.
		{ type: "task.started", laneId: "lane-1", payload: { laneNumber: 1, taskId: "TP-002" } },
	]);
	assert.equal(result.active, false);
	assert.equal(result.payload, null);
});

test("resolveLaneConflictWait: ignores other-slot waits and slot-less payloads", () => {
	const events = [
		{ type: "lane.slot_conflict_wait", payload: { ...conflictWaitPayload, slot: 2 } },
		{ type: "lane.slot_conflict_wait", payload: { ...conflictWaitPayload, slot: null } },
		{ type: "lane.slot_conflict_wait", payload: {} },
		{ type: "lane.heartbeat", laneId: "lane-2", payload: { laneNumber: 2, workerPhase: "pi" } },
	];
	const result = resolveLaneConflictWait(1, events);
	assert.equal(result.active, false);
	assert.equal(result.payload, null);
});

test("classifyLaneStatus: conflict-wait is distinguishable from stale (stuck)", () => {
	const stallConfig = resolveStallConfig({ lanes: { stallTimeoutMinutes: 1 } });
	const lane = {
		laneNumber: 1,
		laneId: "lane-1",
		taskIds: ["TP-001"],
		lastHeartbeatAt: Date.now() - 5 * 60 * 1000, // past stall timeout, no live worker
	};
	const classifiedTasks = [
		{ taskId: "TP-001", laneNumber: 1, status: "pending", classification: "pending" },
	];
	const params = { lane, classifiedTasks, stallConfig };

	assert.equal(classifyLaneStatus(params), "stale");
	assert.equal(classifyLaneStatus({ ...params, conflictWaitActive: true }), "conflict_wait");
});

// --- SP-935: empty Worker log reason discrimination (#347) ---

function makeLaneRuntime(batchId) {
	const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spine-empty-log-"));
	const laneDir = path.join(projectRoot, ".spine", "runtime", batchId, "lanes", "lane-1");
	fs.mkdirSync(laneDir, { recursive: true });
	return { projectRoot, laneDir };
}

test("resolveEmptyLogReason maps the three empty Worker log states (SP-935)", () => {
	// Non-empty tail → no reason.
	assert.equal(
		resolveEmptyLogReason({ resolved: { path: "/x", ref: "ref" }, hasTail: true }),
		null,
	);
	// (1) Live streaming disabled, nothing retained.
	assert.equal(
		resolveEmptyLogReason({ resolved: null, hasTail: false, streamWorkerOutputLive: false }),
		"streaming_disabled",
	);
	// (2) Streaming enabled, no output yet (file exists but empty, or running worker
	// whose live log has not been created yet).
	assert.equal(
		resolveEmptyLogReason({ resolved: { path: "/x", ref: "ref" }, hasTail: false }),
		"no_output_yet",
	);
	assert.equal(
		resolveEmptyLogReason({
			resolved: null,
			hasTail: false,
			streamWorkerOutputLive: true,
			hasRunningTask: true,
		}),
		"no_output_yet",
	);
	// (3) Streaming enabled but expected log file missing / not retained.
	assert.equal(
		resolveEmptyLogReason({
			resolved: null,
			hasTail: false,
			streamWorkerOutputLive: true,
			hasRunningTask: false,
		}),
		"log_missing",
	);
});

test("buildLaneLogTail: streaming disabled with no retained output → streaming_disabled (SP-935)", () => {
	const batchId = "batch-empty-disabled";
	const { projectRoot } = makeLaneRuntime(batchId);
	try {
		const tail = buildLaneLogTail(projectRoot, batchId, 1, ["TP-1"], ["TP-1"], {
			streamWorkerOutputLive: false,
		});
		assert.deepEqual(tail.logTail, []);
		assert.equal(tail.workerLogRef, null);
		assert.equal(tail.emptyLogReason, "streaming_disabled");
	} finally {
		fs.rmSync(projectRoot, { recursive: true, force: true });
	}
});

test("buildLaneLogTail: live log exists but empty → no_output_yet (SP-935)", () => {
	const batchId = "batch-empty-live";
	const { projectRoot, laneDir } = makeLaneRuntime(batchId);
	try {
		fs.writeFileSync(path.join(laneDir, "worker-live-TP-1.log"), "", "utf-8");
		const tail = buildLaneLogTail(projectRoot, batchId, 1, ["TP-1"], ["TP-1"], {
			streamWorkerOutputLive: true,
			hasRunningTask: true,
		});
		assert.deepEqual(tail.logTail, []);
		assert.match(tail.workerLogRef ?? "", /worker-live-TP-1\.log/);
		assert.equal(tail.emptyLogReason, "no_output_yet");
	} finally {
		fs.rmSync(projectRoot, { recursive: true, force: true });
	}
});

test("buildLaneLogTail: streaming on, no file, worker running → no_output_yet (SP-935)", () => {
	const batchId = "batch-empty-running";
	const { projectRoot } = makeLaneRuntime(batchId);
	try {
		const tail = buildLaneLogTail(projectRoot, batchId, 1, ["TP-1"], ["TP-1"], {
			streamWorkerOutputLive: true,
			hasRunningTask: true,
		});
		assert.deepEqual(tail.logTail, []);
		assert.equal(tail.emptyLogReason, "no_output_yet");
	} finally {
		fs.rmSync(projectRoot, { recursive: true, force: true });
	}
});

test("buildLaneLogTail: streaming on, no file, no running worker → log_missing (SP-935)", () => {
	const batchId = "batch-empty-missing";
	const { projectRoot } = makeLaneRuntime(batchId);
	try {
		const tail = buildLaneLogTail(projectRoot, batchId, 1, ["TP-1"], ["TP-1"], {
			streamWorkerOutputLive: true,
			hasRunningTask: false,
		});
		assert.deepEqual(tail.logTail, []);
		assert.equal(tail.workerLogRef, null);
		assert.equal(tail.emptyLogReason, "log_missing");
	} finally {
		fs.rmSync(projectRoot, { recursive: true, force: true });
	}
});

test("buildLaneLogTail: non-empty tail carries no reason code (SP-935)", () => {
	const batchId = "batch-nonempty";
	const { projectRoot, laneDir } = makeLaneRuntime(batchId);
	try {
		fs.writeFileSync(path.join(laneDir, "worker-live-TP-1.log"), "line-1\nline-2", "utf-8");
		const tail = buildLaneLogTail(projectRoot, batchId, 1, ["TP-1"], ["TP-1"]);
		assert.deepEqual(tail.logTail, ["line-1", "line-2"]);
		assert.equal(tail.emptyLogReason, null);
	} finally {
		fs.rmSync(projectRoot, { recursive: true, force: true });
	}
});

test("buildLaneRows threads emptyLogReason onto lane rows (SP-935)", () => {
	const batchId = "batch-empty-rows";
	const { projectRoot } = makeLaneRuntime(batchId);
	try {
		// Default (config flag not passed): streaming treated as disabled.
		const rowsDefault = buildLaneRows({
			lanes: [{ laneNumber: 1, laneId: "lane-1", taskIds: ["TP-1"] }],
			classifiedTasks: [],
			stallConfig: resolveStallConfig({}),
			projectRoot,
			batchId,
		});
		assert.equal(rowsDefault[0].emptyLogReason, "streaming_disabled");

		// Streaming enabled with a running task but no bytes yet → no_output_yet.
		const rowsRunning = buildLaneRows({
			lanes: [{ laneNumber: 1, laneId: "lane-1", taskIds: ["TP-1"] }],
			classifiedTasks: [
				{ taskId: "TP-1", laneNumber: 1, status: "running", classification: "running" },
			],
			stallConfig: resolveStallConfig({}),
			currentWaveTaskIds: ["TP-1"],
			projectRoot,
			batchId,
			streamWorkerOutputLive: true,
		});
		assert.equal(rowsRunning[0].emptyLogReason, "no_output_yet");
	} finally {
		fs.rmSync(projectRoot, { recursive: true, force: true });
	}
});

test("buildLaneLogTail exposes expectedLogRef before the live file exists (SP-936)", () => {
	const batchId = "batch-expected-ref";
	const { projectRoot } = makeLaneRuntime(batchId);
	try {
		// Streaming on, running worker, no file yet → expected ref is still surfaced.
		const tail = buildLaneLogTail(projectRoot, batchId, 1, ["TP-1"], ["TP-1"], {
			streamWorkerOutputLive: true,
			hasRunningTask: true,
			runningTaskId: "TP-1",
		});
		assert.deepEqual(tail.logTail, []);
		assert.equal(tail.workerLogRef, null);
		assert.equal(tail.emptyLogReason, "no_output_yet");
		assert.match(
			tail.expectedLogRef ?? "",
			/\.spine\/runtime\/batch-expected-ref\/lanes\/lane-1\/worker-live-TP-1\.log$/,
		);

		// No running task → no expected ref.
		const idle = buildLaneLogTail(projectRoot, batchId, 1, ["TP-1"], ["TP-1"], {
			streamWorkerOutputLive: true,
			hasRunningTask: false,
			runningTaskId: null,
		});
		assert.equal(idle.expectedLogRef, null);
	} finally {
		fs.rmSync(projectRoot, { recursive: true, force: true });
	}
});

test("buildLaneLogTail exposes expectedLogRef alongside an existing resolved ref (SP-936)", () => {
	const batchId = "batch-expected-live";
	const { projectRoot, laneDir } = makeLaneRuntime(batchId);
	try {
		fs.writeFileSync(path.join(laneDir, "worker-live-TP-1.log"), "line-1", "utf-8");
		const tail = buildLaneLogTail(projectRoot, batchId, 1, ["TP-1"], ["TP-1"], {
			streamWorkerOutputLive: true,
			hasRunningTask: true,
			runningTaskId: "TP-1",
		});
		assert.deepEqual(tail.logTail, ["line-1"]);
		assert.match(tail.workerLogRef ?? "", /worker-live-TP-1\.log/);
		assert.match(tail.expectedLogRef ?? "", /worker-live-TP-1\.log/);
	} finally {
		fs.rmSync(projectRoot, { recursive: true, force: true });
	}
});

test("buildLaneRows threads expectedLogRef onto lane rows (SP-936)", () => {
	const batchId = "batch-expected-rows";
	const { projectRoot } = makeLaneRuntime(batchId);
	try {
		const rowsRunning = buildLaneRows({
			lanes: [{ laneNumber: 1, laneId: "lane-1", taskIds: ["TP-1"] }],
			classifiedTasks: [
				{ taskId: "TP-1", laneNumber: 1, status: "running", classification: "running" },
			],
			stallConfig: resolveStallConfig({}),
			currentWaveTaskIds: ["TP-1"],
			projectRoot,
			batchId,
			streamWorkerOutputLive: true,
		});
		assert.match(
			rowsRunning[0].expectedLogRef ?? "",
			/\.spine\/runtime\/batch-expected-rows\/lanes\/lane-1\/worker-live-TP-1\.log$/,
		);

		// Idle lane (no classified tasks) → no expected ref.
		const rowsIdle = buildLaneRows({
			lanes: [{ laneNumber: 1, laneId: "lane-1", taskIds: ["TP-1"] }],
			classifiedTasks: [],
			stallConfig: resolveStallConfig({}),
			projectRoot,
			batchId,
		});
		assert.equal(rowsIdle[0].expectedLogRef, null);
	} finally {
		fs.rmSync(projectRoot, { recursive: true, force: true });
	}
});
