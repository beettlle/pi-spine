/**
 * SP-440 — Supervisor spawn MVP tests.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
	DEFAULT_SUPERVISOR_POLL_INTERVAL_MS,
	buildSupervisorNudgePayload,
	buildSupervisorObservationPayload,
	clearSupervisorState,
	isSupervisorMonitorTerminal,
	isSupervisorSpawnEnabled,
	killSupervisor,
	maybeSpawnSupervisorOnDetachedStart,
	readSupervisorState,
	resolveSupervisorModel,
	resolveSupervisorPollIntervalMs,
	runSupervisorMonitorLoop,
	shouldEmitSupervisorNudge,
	spawnDetachedSupervisor,
	SUPERVISOR_NUDGE_DIAGNOSES,
} from "../../src/batch/supervisor-spawn.mjs";
import {
	DEFAULT_SUPERVISOR_HEARTBEAT_TICKS,
	buildSupervisorObservationSignature,
	resolveSupervisorHeartbeatTicks,
	shouldEmitSupervisorObservation,
} from "../../src/batch/supervisor-observation-policy.mjs";
import { appendJournalEvent, readJournalEvents, journalPath } from "../../src/batch/journal.mjs";
import {
	clearIncrementalJournalCache,
	getIncrementalJournalState,
	readJournalEventsIncremental,
} from "../../src/batch/journal-incremental.mjs";
import { reconcileBatch } from "../../src/batch/reconcile.mjs";
import {
	createInitialBatchState,
	saveSpineBatchState,
} from "../../src/batch/state.mjs";
import { spineBatchStatePath } from "../../src/batch/state-io.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

test("isSupervisorSpawnEnabled defaults to false", () => {
	assert.equal(isSupervisorSpawnEnabled({}), false);
	assert.equal(isSupervisorSpawnEnabled({ agents: { supervisor: {} } }), false);
	assert.equal(
		isSupervisorSpawnEnabled({ agents: { supervisor: { enabled: true } } }),
		true,
	);
});

test("resolveSupervisorPollIntervalMs uses default and honors config", () => {
	assert.equal(resolveSupervisorPollIntervalMs({}), DEFAULT_SUPERVISOR_POLL_INTERVAL_MS);
	assert.equal(
		resolveSupervisorPollIntervalMs({ agents: { supervisor: { pollIntervalMs: 5000 } } }),
		5000,
	);
	assert.equal(
		resolveSupervisorPollIntervalMs({ agents: { supervisor: { pollIntervalMs: 100 } } }),
		DEFAULT_SUPERVISOR_POLL_INTERVAL_MS,
	);
});

test("resolveSupervisorHeartbeatTicks uses default and honors config (SP-1006)", () => {
	assert.equal(resolveSupervisorHeartbeatTicks({}), DEFAULT_SUPERVISOR_HEARTBEAT_TICKS);
	assert.equal(
		resolveSupervisorHeartbeatTicks({ agents: { supervisor: { heartbeatTicks: 5 } } }),
		5,
	);
	assert.equal(
		resolveSupervisorHeartbeatTicks({ agents: { supervisor: { heartbeatTicks: 0 } } }),
		DEFAULT_SUPERVISOR_HEARTBEAT_TICKS,
	);
	assert.equal(
		resolveSupervisorHeartbeatTicks({ agents: { supervisor: { heartbeatTicks: 2.5 } } }),
		DEFAULT_SUPERVISOR_HEARTBEAT_TICKS,
	);
});

/**
 * Atomically swap the on-disk batch state without fsync — used inside
 * runSupervisorMonitorLoop runs where the fsync spy must only see journal
 * appends. writeFileSync + renameSync keeps reconcile's reads all-or-nothing.
 * @param {string} projectRoot
 * @param {object} state
 */
function atomicSwapBatchState(projectRoot, state) {
	const tmpPath = path.join(
		path.dirname(spineBatchStatePath(projectRoot)),
		`batch-state-flip-${process.pid}-${Date.now()}.json`,
	);
	fs.writeFileSync(tmpPath, `${JSON.stringify(state)}\n`, "utf-8");
	fs.renameSync(tmpPath, spineBatchStatePath(projectRoot));
}

/**
 * Run the monitor loop against a running batch that flips to a terminal
 * completed state after `flipAfterMs`, then return journal event types.
 * @param {string} projectRoot
 * @param {string} batchId
 * @param {object} config supervisor config (pollIntervalMs, heartbeatTicks)
 * @param {number} flipAfterMs
 * @returns {Promise<string[]>} journal event types in append order
 */
async function runLoopWithTerminalFlip(projectRoot, batchId, config, flipAfterMs) {
	const base = {
		batchId,
		baseBranch: "main",
		orchBranch: `orch/spine-${batchId}`,
		wavePlan: [["SP-1006"]],
		tasks: [{ taskId: "SP-1006", laneNumber: 1, status: "running" }],
		lanes: [{ laneNumber: 1, taskId: "SP-1006" }],
	};
	const running = createInitialBatchState(base);
	running.phase = "running";
	saveSpineBatchState(projectRoot, running);

	const flip = setTimeout(() => {
		const done = createInitialBatchState(base);
		done.phase = "completed";
		done.endedAt = Date.now();
		atomicSwapBatchState(projectRoot, done);
	}, flipAfterMs);

	try {
		await runSupervisorMonitorLoop({ projectRoot, batchId, config, supervisorPid: 4242 });
	} finally {
		clearTimeout(flip);
	}

	return readJournalEvents(projectRoot, batchId).map((event) => event.type);
}

test("idle unchanged ticks append no duplicate observations (SP-1006)", async () => {
	const projectRoot = await initGitRepo("sp1006-idle-");
	const batchId = "20261227T100000";
	try {
		// resolveSupervisorPollIntervalMs floors polls at 1000ms, so the flip
		// lands between the 2s and 3s ticks; heartbeatTicks is set far above the
		// tick count so no heartbeat can fire in this test.
		const types = await runLoopWithTerminalFlip(
			projectRoot,
			batchId,
			{ agents: { supervisor: { enabled: true, pollIntervalMs: 1_000, heartbeatTicks: 100_000 } } },
			2_200,
		);
		const observations = types.filter((type) => type === "supervisor.observation");
		// Exactly two: the initial picture and the completed transition —
		// not one per unchanged poll tick.
		assert.equal(observations.length, 2, types.join(", "));
		assert.ok(types.includes("supervisor.started"), types.join(", "));
		assert.ok(types.includes("supervisor.stopped"), types.join(", "));
	} finally {
		clearSupervisorState(projectRoot, batchId);
		await destroyGitRepo(projectRoot);
	}
});

test("heartbeat observation still appears on the configured interval (SP-1006)", async () => {
	const projectRoot = await initGitRepo("sp1006-heartbeat-");
	const batchId = "20261227T100100";
	try {
		// Poll floor is 1000ms; ticks at 0–4s are unchanged before the ~4.5s
		// flip. heartbeatTicks: 2 fires a heartbeat every second silent tick.
		const types = await runLoopWithTerminalFlip(
			projectRoot,
			batchId,
			{ agents: { supervisor: { enabled: true, pollIntervalMs: 1_000, heartbeatTicks: 2 } } },
			4_500,
		);
		const observations = types.filter((type) => type === "supervisor.observation");
		// ≥ 3: initial + at least one mid-idle heartbeat + the completed
		// transition; ≤ 6 keeps it far below one-per-tick for the window.
		assert.ok(observations.length >= 3, `expected heartbeat observations: ${observations.length}`);
		assert.ok(observations.length <= 6, `expected no per-tick bloat: ${observations.length}`);
	} finally {
		clearSupervisorState(projectRoot, batchId);
		await destroyGitRepo(projectRoot);
	}
});

test("advisory observations skip fsync; started/stopped keep it (SP-1006)", async () => {
	const projectRoot = await initGitRepo("sp1006-fsync-");
	const batchId = "20261227T100200";
	const { mock } = await import("node:test");
	try {
		const state = createInitialBatchState({
			batchId,
			baseBranch: "main",
			orchBranch: `orch/spine-${batchId}`,
			wavePlan: [["SP-1006"]],
			tasks: [{ taskId: "SP-1006", laneNumber: 1, status: "succeeded" }],
			lanes: [{ laneNumber: 1, taskId: "SP-1006" }],
		});
		state.phase = "completed";
		state.endedAt = Date.now();
		saveSpineBatchState(projectRoot, state);

		const fsyncSpy = mock.method(fs, "fsyncSync", () => {});
		try {
			await runSupervisorMonitorLoop({
				projectRoot,
				batchId,
				config: { agents: { supervisor: { enabled: true, pollIntervalMs: 10 } } },
				supervisorPid: 4242,
			});
		} finally {
			fsyncSpy.mock.restore();
		}

		const types = readJournalEvents(projectRoot, batchId).map((event) => event.type);
		assert.deepEqual(types, [
			"supervisor.started",
			"supervisor.observation",
			"supervisor.stopped",
		]);
		// Only the structural started/stopped appends fsync; the observation
		// append between them must not.
		assert.equal(fsyncSpy.mock.callCount(), 2);
	} finally {
		clearSupervisorState(projectRoot, batchId);
		await destroyGitRepo(projectRoot);
	}
});

test("observation signature tracks diagnosis, phase, and task counts (SP-1006)", () => {
	const base = buildSupervisorObservationSignature({
		diagnosis: "running",
		phase: "running",
		runningTaskCount: 1,
		pendingTaskCount: 2,
	});
	assert.equal(
		buildSupervisorObservationSignature({
			diagnosis: "running",
			phase: "running",
			runningTaskCount: 1,
			pendingTaskCount: 2,
		}),
		base,
	);
	assert.notEqual(
		buildSupervisorObservationSignature({
			diagnosis: "needs_retry",
			phase: "running",
			runningTaskCount: 1,
			pendingTaskCount: 2,
		}),
		base,
	);
	assert.notEqual(
		buildSupervisorObservationSignature({
			diagnosis: "running",
			phase: "reviewing",
			runningTaskCount: 1,
			pendingTaskCount: 2,
		}),
		base,
	);
	assert.notEqual(
		buildSupervisorObservationSignature({
			diagnosis: "running",
			phase: "running",
			runningTaskCount: 2,
			pendingTaskCount: 2,
		}),
		base,
	);
	assert.notEqual(
		buildSupervisorObservationSignature({
			diagnosis: "running",
			phase: "running",
			runningTaskCount: 1,
			pendingTaskCount: 0,
		}),
		base,
	);
});

test("shouldEmitSupervisorObservation emits on first tick, change, and heartbeat due (SP-1006)", () => {
	// First observation of the loop always emits.
	assert.equal(shouldEmitSupervisorObservation({ lastSignature: null, ticksSinceLast: 0 }, "a", 20), true);
	// Unchanged idle ticks stay quiet.
	assert.equal(shouldEmitSupervisorObservation({ lastSignature: "a", ticksSinceLast: 0 }, "a", 20), false);
	assert.equal(shouldEmitSupervisorObservation({ lastSignature: "a", ticksSinceLast: 18 }, "a", 20), false);
	// Heartbeat due at the Nth tick of silence.
	assert.equal(shouldEmitSupervisorObservation({ lastSignature: "a", ticksSinceLast: 19 }, "a", 20), true);
	assert.equal(shouldEmitSupervisorObservation({ lastSignature: "a", ticksSinceLast: 1 }, "a", 2), true);
	// Any change emits immediately.
	assert.equal(shouldEmitSupervisorObservation({ lastSignature: "a", ticksSinceLast: 0 }, "b", 20), true);
});

// SP-1006: runSupervisorMonitorLoop journals supervisor.observation per policy.

test("resolveSupervisorModel returns inherit by default", () => {
	assert.equal(resolveSupervisorModel({}), "inherit");
	assert.equal(
		resolveSupervisorModel({ agents: { supervisor: { model: "google/gemini-flash-latest" } } }),
		"google/gemini-flash-latest",
	);
});

test("shouldEmitSupervisorNudge covers actionable diagnoses", () => {
	for (const diagnosis of SUPERVISOR_NUDGE_DIAGNOSES) {
		assert.equal(shouldEmitSupervisorNudge(diagnosis), true, diagnosis);
	}
	assert.equal(shouldEmitSupervisorNudge("running"), false);
	assert.equal(shouldEmitSupervisorNudge(null), false);
});

test("buildSupervisorObservationPayload shapes reconcile fields", () => {
	const payload = buildSupervisorObservationPayload({
		diagnosis: "running",
		macroPhase: "executing",
		macroPhaseLabel: "Executing",
		phase: "running",
		suggestedCommand: "spine status --diagnose",
		signals: {
			tasks: [
				{ status: "running" },
				{ status: "pending" },
				{ status: "succeeded" },
			],
		},
	});
	assert.equal(payload.diagnosis, "running");
	assert.equal(payload.macroPhase, "executing");
	assert.equal(payload.runningTaskCount, 1);
	assert.equal(payload.pendingTaskCount, 1);
	assert.equal(payload.suggestedCommand, "spine status --diagnose");
});

test("buildSupervisorNudgePayload includes headline and suggestedCommand", () => {
	const payload = buildSupervisorNudgePayload("needs_retry", { batchId: "20260705T120000" });
	assert.equal(payload.diagnosis, "needs_retry");
	assert.ok(payload.headline);
	assert.ok(payload.suggestedCommand);
});

test("isSupervisorMonitorTerminal detects terminal phases and diagnoses", () => {
	assert.equal(isSupervisorMonitorTerminal({ batchId: "x", phase: "completed" }), true);
	assert.equal(isSupervisorMonitorTerminal({ batchId: "x", phase: "failed" }), true);
	assert.equal(
		isSupervisorMonitorTerminal({ batchId: "x", phase: "running", diagnosis: "completed" }),
		true,
	);
	assert.equal(
		isSupervisorMonitorTerminal({ batchId: "x", phase: "running", diagnosis: "running" }),
		false,
	);
	assert.equal(isSupervisorMonitorTerminal({ batchId: null }), true);
});

test("spawnDetachedSupervisor does not spawn when disabled", async () => {
	const projectRoot = await initGitRepo("sp440-disabled-");
	try {
		const batchId = "20260705T100000";
		const result = spawnDetachedSupervisor({
			projectRoot,
			batchId,
			config: { agents: { supervisor: { enabled: false } } },
		});
		assert.equal(result.spawned, false);
		assert.equal(readSupervisorState(projectRoot, batchId), null);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("enabled:true journals supervisor.started and supervisor.stopped on terminal", async () => {
	const projectRoot = await initGitRepo("sp440-enabled-");
	const batchId = "20260705T110000";
	try {
		const state = createInitialBatchState({
			batchId,
			baseBranch: "main",
			orchBranch: `orch/spine-${batchId}`,
			wavePlan: [["SP-440"]],
			tasks: [{ taskId: "SP-440", laneNumber: 1, status: "succeeded" }],
			lanes: [{ laneNumber: 1, taskId: "SP-440" }],
		});
		state.phase = "completed";
		state.endedAt = Date.now();
		saveSpineBatchState(projectRoot, state);

		const config = {
			agents: {
				supervisor: { enabled: true, pollIntervalMs: 10, model: "cursor/auto" },
			},
		};

		await runSupervisorMonitorLoop({
			projectRoot,
			batchId,
			config,
			supervisorPid: 4242,
		});

		const events = readJournalEvents(projectRoot, batchId);
		const types = events.map((event) => event.type);
		assert.ok(types.includes("supervisor.started"), types.join(", "));
		assert.ok(types.includes("supervisor.observation"), types.join(", "));
		assert.ok(types.includes("supervisor.stopped"), types.join(", "));

		const started = events.find((event) => event.type === "supervisor.started");
		assert.equal(started.payload.batchId, batchId);
		assert.equal(started.payload.model, "cursor/auto");
		assert.equal(started.payload.pid, 4242);

		const stopped = events.find((event) => event.type === "supervisor.stopped");
		assert.equal(stopped.payload.reason, "batch_terminal");
		assert.equal(readSupervisorState(projectRoot, batchId), null);
	} finally {
		clearSupervisorState(projectRoot, batchId);
		await destroyGitRepo(projectRoot);
	}
});

test("enabled:false produces no supervisor journal events via maybeSpawnSupervisorOnDetachedStart", async () => {
	const projectRoot = await initGitRepo("sp440-maybe-disabled-");
	const batchId = "20260705T120000";
	try {
		const state = createInitialBatchState({
			batchId,
			baseBranch: "main",
			orchBranch: `orch/spine-${batchId}`,
			wavePlan: [["SP-440"]],
			tasks: [{ taskId: "SP-440", laneNumber: 1, status: "running" }],
			lanes: [{ laneNumber: 1, taskId: "SP-440" }],
		});
		state.phase = "running";
		saveSpineBatchState(projectRoot, state);

		const result = maybeSpawnSupervisorOnDetachedStart({
			projectRoot,
			batchId,
			config: { agents: { supervisor: { enabled: false } } },
		});
		assert.equal(result.spawned, false);

		const events = readJournalEvents(projectRoot, batchId);
		assert.equal(
			events.some((event) => String(event.type).startsWith("supervisor.")),
			false,
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("killSupervisor journals supervisor.stopped and clears state", async () => {
	const projectRoot = await initGitRepo("sp440-kill-");
	const batchId = "20260705T130000";
	try {
		fs.mkdirSync(path.join(projectRoot, ".spine", "runtime", batchId, "journal"), {
			recursive: true,
		});
		fs.writeFileSync(
			path.join(projectRoot, ".spine", "runtime", batchId, "journal", "events.jsonl"),
			"",
			"utf-8",
		);

		const { writeSupervisorState } = await import("../../src/batch/supervisor-spawn.mjs");
		// Use a non-existent PID so killSupervisor does not signal the test runner.
		writeSupervisorState(projectRoot, batchId, { pid: 999_999, model: "inherit" });

		const result = killSupervisor({ projectRoot, batchId, reason: "test_kill" });
		assert.equal(result.killed, true);
		assert.equal(readSupervisorState(projectRoot, batchId), null);

		const events = readJournalEvents(projectRoot, batchId);
		const stopped = events.find((event) => event.type === "supervisor.stopped");
		assert.ok(stopped);
		assert.equal(stopped.payload.reason, "test_kill");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("spawnDetachedSupervisor spawns monitor child when enabled", async () => {
	const projectRoot = await initGitRepo("sp440-spawn-child-");
	const batchId = "20260705T140000";
	try {
		const state = createInitialBatchState({
			batchId,
			baseBranch: "main",
			orchBranch: `orch/spine-${batchId}`,
			wavePlan: [["SP-440"]],
			tasks: [{ taskId: "SP-440", laneNumber: 1, status: "running" }],
			lanes: [{ laneNumber: 1, taskId: "SP-440" }],
		});
		state.phase = "running";
		saveSpineBatchState(projectRoot, state);

		const result = spawnDetachedSupervisor({
			projectRoot,
			batchId,
			config: {
				agents: { supervisor: { enabled: true, pollIntervalMs: 50, model: "inherit" } },
			},
		});
		assert.equal(result.spawned, true);
		assert.ok(result.supervisorPid);

		const supervisorState = readSupervisorState(projectRoot, batchId);
		assert.equal(supervisorState.pid, result.supervisorPid);

		const deadline = Date.now() + 5_000;
		let sawStarted = false;
		while (Date.now() < deadline) {
			const events = readJournalEvents(projectRoot, batchId);
			if (events.some((event) => event.type === "supervisor.started")) {
				sawStarted = true;
				break;
			}
			await new Promise((resolve) => setTimeout(resolve, 50));
		}
		assert.equal(sawStarted, true);

		killSupervisor({ projectRoot, batchId, reason: "test_cleanup" });
	} finally {
		clearSupervisorState(projectRoot, batchId);
		await destroyGitRepo(projectRoot);
	}
});

// SP-1018: supervisor tick reads the journal through the incremental reader and
// reconcile accepts preloaded events so one read serves a tick.

test("SP-1018: supervisor tick reads the journal through the incremental reader", async () => {
	const projectRoot = await initGitRepo("sp1018-supervisor-incr-");
	const batchId = "20261227T101800";
	try {
		clearIncrementalJournalCache();
		const base = {
			batchId,
			baseBranch: "main",
			orchBranch: `orch/spine-${batchId}`,
			wavePlan: [["SP-1018"]],
			tasks: [{ taskId: "SP-1018", laneNumber: 1, status: "running" }],
			lanes: [{ laneNumber: 1, taskId: "SP-1018" }],
		};
		const running = createInitialBatchState(base);
		running.phase = "running";
		saveSpineBatchState(projectRoot, running);

		// Flip to completed once tick 1 has journaled its observation, so tick 2
		// reads those appended bytes through the warm incremental state before
		// the loop stops on the terminal batch.
		const flip = setInterval(() => {
			const events = readJournalEvents(projectRoot, batchId);
			if (events.some((event) => event.type === "supervisor.observation")) {
				clearInterval(flip);
				const done = createInitialBatchState(base);
				done.phase = "completed";
				done.endedAt = Date.now();
				atomicSwapBatchState(projectRoot, done);
			}
		}, 5);

		try {
			await runSupervisorMonitorLoop({
				projectRoot,
				batchId,
				config: { agents: { supervisor: { enabled: true, pollIntervalMs: 10 } } },
				supervisorPid: 4242,
			});
		} finally {
			clearInterval(flip);
		}

		// Nothing else in this process reads the journal incrementally, so a
		// populated warm state proves ticks went through the incremental reader;
		// it consumed tick-1 appends (started + observation) before stopping.
		const incremental = getIncrementalJournalState(journalPath(projectRoot, batchId));
		const fullEvents = readJournalEvents(projectRoot, batchId);
		assert.ok(incremental, "supervisor tick left incremental reader state");
		assert.ok(incremental.eventCount >= 2, `eventCount ${incremental.eventCount} < 2`);
		assert.ok(
			incremental.eventCount <= fullEvents.length,
			`incremental ${incremental.eventCount} exceeded full ${fullEvents.length}`,
		);
	} finally {
		clearIncrementalJournalCache();
		clearSupervisorState(projectRoot, batchId);
		await destroyGitRepo(projectRoot);
	}
});

test("SP-1018: reconcileBatch with preloaded incremental events matches a full-read reconcile", async () => {
	const projectRoot = await initGitRepo("sp1018-preload-parity-");
	const batchId = "20261227T102000";
	try {
		clearIncrementalJournalCache();
		const state = createInitialBatchState({
			batchId,
			baseBranch: "main",
			orchBranch: `orch/spine-${batchId}`,
			wavePlan: [["SP-1018"]],
			tasks: [{ taskId: "SP-1018", laneNumber: 1, status: "succeeded" }],
			lanes: [{ laneNumber: 1, taskId: "SP-1018" }],
		});
		state.phase = "completed";
		state.endedAt = Date.now();
		saveSpineBatchState(projectRoot, state);
		// Inert journal content so both reads parse real events without
		// triggering a drift heal in the middle of the comparison.
		appendJournalEvent(projectRoot, batchId, "supervisor.observation", {
			diagnosis: "running",
			fsync: false,
		});
		appendJournalEvent(projectRoot, batchId, "supervisor.observation", {
			diagnosis: "completed",
			fsync: false,
		});

		const full = reconcileBatch({ projectRoot, verbose: true });
		clearIncrementalJournalCache();
		const preloaded = reconcileBatch({
			projectRoot,
			verbose: true,
			journalEvents: readJournalEventsIncremental(projectRoot, batchId),
			readJournalEvents: readJournalEventsIncremental,
		});

		assert.equal(preloaded.diagnosis, full.diagnosis);
		assert.equal(preloaded.headline, full.headline);
		assert.equal(preloaded.suggestedCommand, full.suggestedCommand);
		assert.equal(preloaded.macroPhase, full.macroPhase);
		assert.deepEqual(preloaded.signals.journalEvents, full.signals.journalEvents);
		assert.deepEqual(preloaded.signals.journalHints, full.signals.journalHints);
	} finally {
		clearIncrementalJournalCache();
		await destroyGitRepo(projectRoot);
	}
});
