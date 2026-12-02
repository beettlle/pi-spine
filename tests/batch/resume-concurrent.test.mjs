/**
 * SP-533 — concurrent resume --force fail-fast (GitHub #167).
 */

import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
	enforceAttachedEngineSingleOwner,
	releaseResumeHandoffLock,
	tryAcquireResumeHandoffLock,
} from "../../src/batch/attached-runner.mjs";
import { readJournalEvents } from "../../src/batch/journal.mjs";
import { resumeBatchDetached } from "../../src/batch/detached-start.mjs";
import { isProcessAlive } from "../../src/process/liveness.mjs";
import { resumeBatch } from "../../src/batch/resume.mjs";
import {
	createInitialBatchState,
	loadSpineBatchState,
	recordBatchEnginePid,
	saveSpineBatchState,
	validateBatchState,
} from "../../src/batch/state.mjs";
import {
	laneTaskBranch,
	laneWorktreePath,
	provisionLaneWorktree,
} from "../../src/batch/worktree.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";
import { minimalValidPromptMarkdown } from "../helpers/smoke-task-prompt.mjs";

/**
 * @param {string} projectRoot
 * @param {object} [options]
 */
function writePausedBatchWithEngine(projectRoot, { batchId = "20260707T230106", enginePid } = {}) {
	const taskId = "SP-533";
	const state = createInitialBatchState({
		batchId,
		baseBranch: "main",
		orchBranch: `orch/spine-${batchId}`,
		wavePlan: [[taskId]],
		tasks: [
			{
				taskId,
				laneNumber: 1,
				status: "running",
				taskFolder: `spine-tasks/${taskId}-concurrent-resume`,
			},
		],
		lanes: [
			{
				laneNumber: 1,
				laneId: "lane-1",
				worktreePath: laneWorktreePath(projectRoot, batchId, 1),
				branch: laneTaskBranch(batchId, 1),
				taskIds: [taskId],
			},
		],
	});
	state.phase = "paused";
	recordBatchEnginePid(state, enginePid);
	saveSpineBatchState(projectRoot, state);
	return { batchId, taskId, state };
}

test("tryAcquireResumeHandoffLock rejects second holder while first lock is held", async () => {
	const projectRoot = await initGitRepo("spine-resume-concurrent-lock-");
	const batchId = "20260707T230106";
	try {
		const first = tryAcquireResumeHandoffLock(projectRoot, batchId);
		assert.equal(first.ok, true);

		const second = tryAcquireResumeHandoffLock(projectRoot, batchId);
		assert.equal(second.ok, false);
		assert.equal(second.holderPid, process.pid);

		first.release();
		const third = tryAcquireResumeHandoffLock(projectRoot, batchId);
		assert.equal(third.ok, true);
		third.release();
	} finally {
		releaseResumeHandoffLock(projectRoot, batchId);
		await destroyGitRepo(projectRoot);
	}
});

test("enforceAttachedEngineSingleOwner blocks concurrent resume --force", async () => {
	const staleEngine = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"]);
	const projectRoot = await initGitRepo("spine-resume-concurrent-enforce-");
	const batchId = "20260707T230106";
	try {
		writePausedBatchWithEngine(projectRoot, { batchId, enginePid: staleEngine.pid });

		const first = enforceAttachedEngineSingleOwner({ projectRoot, force: true, operation: "resume" });
		assert.equal(first.ok, true);
		assert.equal(first.handoff, true);
		assert.equal(typeof first.releaseResumeLock, "function");

		const second = enforceAttachedEngineSingleOwner({ projectRoot, force: true, operation: "resume" });
		assert.equal(second.ok, false);
		assert.equal(second.error, "concurrent_resume_blocked");
		assert.match(second.output ?? "", /already in progress/i);
		assert.equal(second.batchId, batchId);

		first.releaseResumeLock?.();
	} finally {
		try {
			staleEngine.kill("SIGKILL");
		} catch {
			/* ignore */
		}
		releaseResumeHandoffLock(projectRoot, batchId);
		await destroyGitRepo(projectRoot);
	}
});

test("enforceAttachedEngineSingleOwner journals resume handoff start on forced resume", async () => {
	const projectRoot = await initGitRepo("spine-resume-concurrent-journal-");
	const batchId = "20260707T230106";
	try {
		writePausedBatchWithEngine(projectRoot, { batchId, enginePid: process.pid + 999_999 });

		const lock = enforceAttachedEngineSingleOwner({ projectRoot, force: true, operation: "resume" });
		assert.equal(lock.ok, true);
		lock.releaseResumeLock?.();

		const events = readJournalEvents(projectRoot, batchId);
		assert.ok(events.some((event) => event.type === "batch.resume_handoff_started"));
	} finally {
		releaseResumeHandoffLock(projectRoot, batchId);
		await destroyGitRepo(projectRoot);
	}
});

test("resumeBatch rejects concurrent resume --force while handoff lock is held", async () => {
	const staleEngine = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"]);
	const projectRoot = await initGitRepo("spine-resume-concurrent-attached-");
	try {
		writePausedBatchWithEngine(projectRoot, { enginePid: staleEngine.pid });

		const first = tryAcquireResumeHandoffLock(projectRoot, "20260707T230106");
		assert.equal(first.ok, true);

		const result = await resumeBatch({ projectRoot, force: true });
		assert.equal(result.ok, false);
		assert.equal(result.error, "concurrent_resume_blocked");

		first.release();
	} finally {
		try {
			staleEngine.kill("SIGKILL");
		} catch {
			/* ignore */
		}
		await destroyGitRepo(projectRoot);
	}
});

test("resumeBatchDetached rejects concurrent resume --force while handoff lock is held", async () => {
	const staleEngine = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"]);
	const projectRoot = await initGitRepo("spine-resume-concurrent-detached-");
	try {
		writePausedBatchWithEngine(projectRoot, { enginePid: staleEngine.pid });

		const first = tryAcquireResumeHandoffLock(projectRoot, "20260707T230106");
		assert.equal(first.ok, true);

		const detached = await resumeBatchDetached({
			projectRoot,
			spineBin: "bin/spine.mjs",
			force: true,
		});
		assert.equal(detached.ok, false);
		assert.equal(detached.result?.error, "concurrent_resume_blocked");
		assert.match(detached.output ?? "", /already in progress/i);

		first.release();
	} finally {
		try {
			staleEngine.kill("SIGKILL");
		} catch {
			/* ignore */
		}
		await destroyGitRepo(projectRoot);
	}
});

test("first forced resume succeeds and releases lock for a follow-up resume", async () => {
	const staleEngine = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"]);
	const projectRoot = await initGitRepo("spine-resume-concurrent-handoff-");
	const batchId = "20260707T230106";
	try {
		writePausedBatchWithEngine(projectRoot, { batchId, enginePid: staleEngine.pid });

		const first = enforceAttachedEngineSingleOwner({ projectRoot, force: true, operation: "resume" });
		assert.equal(first.ok, true);
		assert.equal(first.terminated, true);
		await new Promise((resolve, reject) => {
			if (staleEngine.exitCode !== null) {
				resolve();
				return;
			}
			const timer = setTimeout(() => reject(new Error("stale engine did not exit")), 3000);
			staleEngine.once("exit", () => {
				clearTimeout(timer);
				resolve();
			});
		});
		assert.equal(isProcessAlive(staleEngine.pid), false);
		first.releaseResumeLock?.();

		const second = enforceAttachedEngineSingleOwner({ projectRoot, force: true, operation: "resume" });
		assert.equal(second.ok, true);
		second.releaseResumeLock?.();
	} finally {
		try {
			staleEngine.kill("SIGKILL");
		} catch {
			/* ignore */
		}
		releaseResumeHandoffLock(projectRoot, batchId);
		await destroyGitRepo(projectRoot);
	}
});

/* ------------------------------------------------------------------ */
/* SP-899 — resume VL slot-pool dispatch (#358 partial)                 */
/* ------------------------------------------------------------------ */

/**
 * @param {string} projectRoot
 * @param {string} taskId
 * @param {string} fileScopePath
 */
function writeSlotPoolSmokeTask(projectRoot, taskId, fileScopePath) {
	const folder = path.join(projectRoot, "spine-tasks", `${taskId}-smoke`);
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(
		path.join(folder, "PROMPT.md"),
		minimalValidPromptMarkdown(taskId, {
			fileScope: fileScopePath,
			mission: "SP-899 resume slot-pool dispatch fixture.",
		}),
		"utf-8",
	);
	return folder;
}

/**
 * @param {string} projectRoot
 * @param {string[]} taskIds
 */
function writeSlotPoolDependencies(projectRoot, taskIds) {
	const tasks = Object.fromEntries(taskIds.map((taskId) => [taskId, []]));
	fs.writeFileSync(
		path.join(projectRoot, "spine-tasks", "dependencies.json"),
		JSON.stringify({ version: 1, tasks }, null, 2),
		"utf-8",
	);
}

/**
 * Paused multi-lane batch state with sticky plan-time lane bindings.
 *
 * @param {object} params
 * @param {string} params.projectRoot
 * @param {string} params.batchId
 * @param {string} params.orchBranch
 * @param {string[]} params.worktreePaths Indexed by laneNumber - 1.
 * @param {Array<{ taskId: string, laneNumber: number }>} params.taskSpecs
 */
function buildSlotPoolPausedState({ projectRoot, batchId, orchBranch, worktreePaths, taskSpecs }) {
	const tasks = taskSpecs.map((spec) => ({
		taskId: spec.taskId,
		laneNumber: spec.laneNumber,
		status: "running",
		taskFolder: `spine-tasks/${spec.taskId}-smoke`,
		startedAt: Date.now(),
		endedAt: null,
		doneFileFound: false,
		exitReason: null,
	}));

	const lanesByNumber = new Map();
	for (const spec of taskSpecs) {
		if (!lanesByNumber.has(spec.laneNumber)) {
			lanesByNumber.set(spec.laneNumber, {
				laneNumber: spec.laneNumber,
				laneId: `lane-${spec.laneNumber}`,
				worktreePath: worktreePaths[spec.laneNumber - 1],
				branch: laneTaskBranch(batchId, spec.laneNumber),
				taskIds: [],
				lastHeartbeatAt: null,
			});
		}
		lanesByNumber.get(spec.laneNumber).taskIds.push(spec.taskId);
	}

	const state = createInitialBatchState({
		batchId,
		baseBranch: "main",
		orchBranch,
		wavePlan: [taskSpecs.map((spec) => spec.taskId)],
		tasks,
		lanes: [...lanesByNumber.values()],
	});
	state.phase = "paused";
	state.currentWaveIndex = 0;
	saveSpineBatchState(projectRoot, state);
	return state;
}

/**
 * Journal start/end ordering for one lane (same shape resume-multi-sequential uses).
 *
 * @param {object[]} events
 * @param {string} laneId
 */
function slotPoolLaneStartOrder(events, laneId) {
	const ordered = [];
	for (const event of events) {
		if (event.laneId !== laneId) continue;
		if (event.type === "task.started") {
			ordered.push({ phase: "started", taskId: event.taskId, at: event.timestamp });
		}
		if (event.type === "task.completed" || event.type === "task.skipped_done_on_disk") {
			ordered.push({ phase: "ended", taskId: event.taskId, at: event.timestamp });
		}
	}
	return ordered;
}

test("resume dispatches disjoint-scope VLs onto free slots without sticky lane serialization", async () => {
	const projectRoot = await initGitRepo("spine-resume-slotpool-disjoint-");
	const prevStub = process.env.SPINE_WORKER_STUB;
	process.env.SPINE_WORKER_STUB = "1";
	const taskIds = ["TP-911", "TP-912", "TP-913"];
	try {
		writeSlotPoolSmokeTask(projectRoot, taskIds[0], "src/one/**");
		writeSlotPoolSmokeTask(projectRoot, taskIds[1], "src/two/**");
		writeSlotPoolSmokeTask(projectRoot, taskIds[2], "src/three/**");
		writeSlotPoolDependencies(projectRoot, taskIds);
		execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "slot pool disjoint fixtures"], { cwd: projectRoot, stdio: "ignore" });

		const batchId = "20261201T080001";
		const orchBranch = `orch/spine-${batchId}`;
		execFileSync("git", ["branch", orchBranch, "main"], { cwd: projectRoot, stdio: "ignore" });

		const lane1 = provisionLaneWorktree({ projectRoot, batchId, laneNumber: 1, orchBranch });
		const lane2 = provisionLaneWorktree({ projectRoot, batchId, laneNumber: 2, orchBranch });
		// Sticky plan binding puts A and B on lane 1 — the pre-#358 queue ran
		// them as one serial lane queue even though their scopes are disjoint.
		buildSlotPoolPausedState({
			projectRoot,
			batchId,
			orchBranch,
			worktreePaths: [lane1.worktreePath, lane2.worktreePath],
			taskSpecs: [
				{ taskId: taskIds[0], laneNumber: 1 },
				{ taskId: taskIds[1], laneNumber: 1 },
				{ taskId: taskIds[2], laneNumber: 2 },
			],
		});

		const result = await resumeBatch({ projectRoot });
		assert.equal(result.ok, true, result.output ?? result.error);

		const events = readJournalEvents(projectRoot, batchId);
		// Slot-pool dispatch: disjoint-scope ready VLs never share a serial
		// queue, so no lane queue reports more than one task.
		const serialized = events.filter((event) => event.type === "lane.tasks_serialized");
		assert.equal(serialized.length, 0, "disjoint-scope VLs must not serialize onto one lane queue");
		// Overlap exclusion held: no slot ever sat idle waiting on a conflict.
		const conflictWaits = events.filter((event) => event.type === "lane.slot_conflict_wait");
		assert.equal(conflictWaits.length, 0);

		const final = loadSpineBatchState(projectRoot).raw;
		assert.equal(final?.phase, "completed");
		for (const taskId of taskIds) {
			const task = final?.tasks?.find((entry) => entry.taskId === taskId);
			assert.equal(task?.status, "succeeded", `${taskId} must succeed`);
			assert.ok(
				task?.laneNumber === 1 || task?.laneNumber === 2,
				`${taskId} must run on a provisioned slot lane`,
			);
		}
	} finally {
		if (prevStub === undefined) delete process.env.SPINE_WORKER_STUB;
		else process.env.SPINE_WORKER_STUB = prevStub;
		await destroyGitRepo(projectRoot);
	}
});

test("resume serializes scope-overlapping tasks into one VL and rebinds lane affinity", async () => {
	const projectRoot = await initGitRepo("spine-resume-slotpool-overlap-");
	const prevStub = process.env.SPINE_WORKER_STUB;
	process.env.SPINE_WORKER_STUB = "1";
	const taskA = "TP-921";
	const taskB = "TP-922";
	try {
		writeSlotPoolSmokeTask(projectRoot, taskA, "src/shared/**");
		writeSlotPoolSmokeTask(projectRoot, taskB, "src/shared/**");
		writeSlotPoolDependencies(projectRoot, [taskA, taskB]);
		execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "slot pool overlap fixtures"], { cwd: projectRoot, stdio: "ignore" });

		const batchId = "20261201T080002";
		const orchBranch = `orch/spine-${batchId}`;
		execFileSync("git", ["branch", orchBranch, "main"], { cwd: projectRoot, stdio: "ignore" });

		const lane1 = provisionLaneWorktree({ projectRoot, batchId, laneNumber: 1, orchBranch });
		const lane2 = provisionLaneWorktree({ projectRoot, batchId, laneNumber: 2, orchBranch });
		// The pair was planned onto different sticky lanes, but their scopes
		// overlap — slot-pool dispatch must still serialize them (same-VL
		// ordering) and co-locate the pair on the slot that runs the work so
		// merge lane-branch affinity matches the runtime binding.
		buildSlotPoolPausedState({
			projectRoot,
			batchId,
			orchBranch,
			worktreePaths: [lane1.worktreePath, lane2.worktreePath],
			taskSpecs: [
				{ taskId: taskA, laneNumber: 1 },
				{ taskId: taskB, laneNumber: 2 },
			],
		});

		const result = await resumeBatch({ projectRoot });
		assert.equal(result.ok, true, result.output ?? result.error);

		const events = readJournalEvents(projectRoot, batchId);
		const serialized = events.find((event) => event.type === "lane.tasks_serialized");
		assert.ok(serialized, "scope-overlapping ready tasks must share one VL queue");
		assert.equal(serialized.laneId, "lane-1");
		assert.deepEqual(serialized.payload?.taskIds, [taskA, taskB]);

		const order = slotPoolLaneStartOrder(events, "lane-1");
		const aEnd = order.find((entry) => entry.taskId === taskA && entry.phase === "ended");
		const bStart = order.find((entry) => entry.taskId === taskB && entry.phase === "started");
		assert.ok(aEnd && bStart, `expected ${taskA} to end before ${taskB} starts`);
		assert.ok(bStart.at >= aEnd.at, `${taskB} must start after ${taskA} ends on the shared slot`);

		const final = loadSpineBatchState(projectRoot).raw;
		assert.equal(final?.phase, "completed");
		const finalA = final?.tasks?.find((entry) => entry.taskId === taskA);
		const finalB = final?.tasks?.find((entry) => entry.taskId === taskB);
		// VL→slot rebind: both tasks ran on lane 1, so merge affinity follows.
		assert.equal(finalA?.laneNumber, 1);
		assert.equal(finalB?.laneNumber, 1);
		assert.equal(finalA?.status, "succeeded");
		assert.equal(finalB?.status, "succeeded");
		// #397: the rebind must also move lane.taskIds, or batch-state validation
		// rejects the saved state and blocks later retry/resume.
		const lane1Ids = final?.lanes?.find((lane) => lane.laneNumber === 1)?.taskIds ?? [];
		const lane2Ids = final?.lanes?.find((lane) => lane.laneNumber === 2)?.taskIds ?? [];
		assert.ok(lane1Ids.includes(taskB), `${taskB} must be listed on lane 1 after rebind`);
		assert.ok(!lane2Ids.includes(taskB), `${taskB} must not remain on lane 2`);
		assert.deepEqual(validateBatchState(final), { ok: true });
	} finally {
		if (prevStub === undefined) delete process.env.SPINE_WORKER_STUB;
		else process.env.SPINE_WORKER_STUB = prevStub;
		await destroyGitRepo(projectRoot);
	}
});

test("resume keeps quota-fallback retry hooks armed on the slot-pool path", async () => {
	const projectRoot = await initGitRepo("spine-resume-slotpool-quota-");
	const prevStub = process.env.SPINE_WORKER_STUB;
	process.env.SPINE_WORKER_STUB = "1";
	const taskId = "TP-931";
	const dummyTaskId = "TP-932";
	try {
		writeSlotPoolSmokeTask(projectRoot, taskId, "src/quota/**");
		writeSlotPoolSmokeTask(projectRoot, dummyTaskId, "src/quota-two/**");
		writeSlotPoolDependencies(projectRoot, [taskId, dummyTaskId]);
		// Arm a sticky fallback profile so runWithQuotaFallback's model pin is
		// observable: every resumed run must pass through the wrapper.
		const configPath = path.join(projectRoot, ".spine", "spine-config.json");
		const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
		config.agents = {
			...config.agents,
			profiles: {
				...config.agents?.profiles,
				"codex-fallback": { ...(config.agents?.profiles?.["codex-fallback"] ?? {}), worker: { model: "fallback-model" } },
			},
		};
		fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf-8");
		execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "slot pool quota fixture"], { cwd: projectRoot, stdio: "ignore" });

		const batchId = "20261201T080003";
		const orchBranch = `orch/spine-${batchId}`;
		execFileSync("git", ["branch", orchBranch, "main"], { cwd: projectRoot, stdio: "ignore" });

		const lane1 = provisionLaneWorktree({ projectRoot, batchId, laneNumber: 1, orchBranch });
		const lane2 = provisionLaneWorktree({ projectRoot, batchId, laneNumber: 2, orchBranch });
		const state = buildSlotPoolPausedState({
			projectRoot,
			batchId,
			orchBranch,
			worktreePaths: [lane1.worktreePath, lane2.worktreePath],
			taskSpecs: [
				{ taskId, laneNumber: 1 },
				{ taskId: dummyTaskId, laneNumber: 2 },
			],
		});
		state.resilience = {
			...state.resilience,
			quotaFallback: {
				toProfile: "codex-fallback",
				resetAt: Date.now() + 3_600_000,
			},
		};
		saveSpineBatchState(projectRoot, state);

		const result = await resumeBatch({ projectRoot });
		assert.equal(result.ok, true, result.output ?? result.error);

		const final = loadSpineBatchState(projectRoot).raw;
		assert.equal(final?.phase, "completed");
		const finalTask = final?.tasks?.find((entry) => entry.taskId === taskId);
		assert.equal(finalTask?.status, "succeeded");
		// Pinned by runWithQuotaFallback before the resumed worker spawn.
		assert.equal(finalTask?.workerModel, "fallback-model");
		assert.ok(final?.resilience?.quotaFallback, "unexpired sticky hop must survive the resumed run");
	} finally {
		if (prevStub === undefined) delete process.env.SPINE_WORKER_STUB;
		else process.env.SPINE_WORKER_STUB = prevStub;
		await destroyGitRepo(projectRoot);
	}
});
