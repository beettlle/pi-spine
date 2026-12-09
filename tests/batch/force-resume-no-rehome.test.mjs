import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { appendJournalEvent, readJournalEvents } from "../../src/batch/journal.mjs";
import { resumeBatch } from "../../src/batch/resume.mjs";
import {
	createInitialBatchState,
	loadSpineBatchState,
	saveSpineBatchState,
} from "../../src/batch/state.mjs";
import { laneTaskBranch, provisionLaneWorktree } from "../../src/batch/worktree.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";
import { minimalValidPromptMarkdown } from "../helpers/smoke-task-prompt.mjs";

const BATCH_ID = "20261208T203137";
const PENDING_TASK = "SP-166";
const LIVE_TASK = "SP-167";

function writeTask(projectRoot, taskId) {
	const folder = path.join(projectRoot, "spine-tasks", `${taskId}-smoke`);
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(
		path.join(folder, "PROMPT.md"),
		minimalValidPromptMarkdown(taskId, {
			fileScope: "src/shared/**",
			mission: "Forced resume must preserve live task ownership.",
		}),
		"utf-8",
	);
}

test("force resume refuses to re-home a running task with a live sticky-lane worker (#426)", async () => {
	const projectRoot = await initGitRepo("spine-force-resume-no-rehome-");
	const worker = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], {
		stdio: "ignore",
	});
	const previousStub = process.env.SPINE_WORKER_STUB;
	process.env.SPINE_WORKER_STUB = "1";

	try {
		assert.ok(worker.pid > 0, "live worker fixture must have a PID");
		writeTask(projectRoot, PENDING_TASK);
		writeTask(projectRoot, LIVE_TASK);
		execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "add force-resume fixtures"], {
			cwd: projectRoot,
			stdio: "ignore",
		});

		const orchBranch = `orch/spine-${BATCH_ID}`;
		execFileSync("git", ["branch", orchBranch, "main"], { cwd: projectRoot, stdio: "ignore" });
		const lane1 = provisionLaneWorktree({ projectRoot, batchId: BATCH_ID, laneNumber: 1, orchBranch });
		const lane2 = provisionLaneWorktree({ projectRoot, batchId: BATCH_ID, laneNumber: 2, orchBranch });
		const state = createInitialBatchState({
			batchId: BATCH_ID,
			baseBranch: "main",
			orchBranch,
			wavePlan: [[PENDING_TASK, LIVE_TASK]],
			tasks: [
				{
					taskId: PENDING_TASK,
					laneNumber: 1,
					status: "pending",
					taskFolder: `spine-tasks/${PENDING_TASK}-smoke`,
					startedAt: null,
					endedAt: null,
					doneFileFound: false,
					exitReason: null,
				},
				{
					taskId: LIVE_TASK,
					laneNumber: 2,
					status: "running",
					taskFolder: `spine-tasks/${LIVE_TASK}-smoke`,
					startedAt: Date.now(),
					endedAt: null,
					doneFileFound: false,
					exitReason: null,
				},
			],
			lanes: [
				{
					laneNumber: 1,
					laneId: "lane-1",
					worktreePath: lane1.worktreePath,
					branch: laneTaskBranch(BATCH_ID, 1),
					taskIds: [PENDING_TASK],
					lastHeartbeatAt: null,
				},
				{
					laneNumber: 2,
					laneId: "lane-2",
					worktreePath: lane2.worktreePath,
					branch: laneTaskBranch(BATCH_ID, 2),
					taskIds: [LIVE_TASK],
					lastHeartbeatAt: Date.now(),
					workerPid: worker.pid,
				},
			],
		});
		state.phase = "paused";
		saveSpineBatchState(projectRoot, state);
		appendJournalEvent(projectRoot, BATCH_ID, "task.started", {
			taskId: LIVE_TASK,
			laneNumber: 2,
			laneId: "lane-2",
			correlationId: "original-live-attempt",
			resumed: true,
		});

		const result = await resumeBatch({ projectRoot, force: true });
		assert.equal(result.ok, false, "forced resume must fail closed while the original worker is live");
		assert.equal(result.error, "live_task_resume_blocked");
		assert.equal(result.taskId, LIVE_TASK);
		assert.match(result.output ?? "", /lane 2/i);
		assert.match(result.output ?? "", /second worker/i);

		const final = loadSpineBatchState(projectRoot).raw;
		const liveTask = final?.tasks?.find((task) => task.taskId === LIVE_TASK);
		assert.equal(liveTask?.status, "running");
		assert.equal(liveTask?.laneNumber, 2, "live task must retain its sticky lane");
		assert.deepEqual(final?.lanes?.find((lane) => lane.laneNumber === 2)?.taskIds, [LIVE_TASK]);
		assert.equal(final?.lanes?.find((lane) => lane.laneNumber === 1)?.taskIds?.includes(LIVE_TASK), false);

		const events = readJournalEvents(projectRoot, BATCH_ID);
		const starts = events.filter((event) => event.type === "task.started" && event.taskId === LIVE_TASK);
		assert.equal(starts.length, 1, "the live attempt must not emit a second task.started");
		assert.equal(starts[0].laneId, "lane-2");
		const blocked = events.find(
			(event) => event.type === "task.resume_rehome_blocked" && event.taskId === LIVE_TASK,
		);
		assert.ok(
			blocked,
			`refusal must leave a journal/diagnose signal; events: ${events.map((event) => `${event.type}:${event.taskId ?? ""}`).join(", ")}`,
		);
		assert.equal(blocked.laneId, "lane-2");
		assert.equal(blocked.payload?.workerPid, worker.pid);
	} finally {
		if (previousStub === undefined) delete process.env.SPINE_WORKER_STUB;
		else process.env.SPINE_WORKER_STUB = previousStub;
		if (worker.exitCode === null && worker.signalCode === null) {
			const exited = new Promise((resolve) => worker.once("exit", resolve));
			worker.kill("SIGKILL");
			await exited;
		}
		await destroyGitRepo(projectRoot);
	}
});
