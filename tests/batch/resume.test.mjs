import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { readJournalEvents } from "../../src/batch/journal.mjs";
import { reconcileBatch } from "../../src/batch/reconcile.mjs";
import { pauseBatch, resumeBatch } from "../../src/batch/resume.mjs";
import {
	createInitialBatchState,
	defaultSegmentId,
	loadSpineBatchState,
	saveSpineBatchState,
	spineBatchStatePath,
	validateBatchState,
} from "../../src/batch/state.mjs";
import { laneTaskBranch, laneWorktreePath, provisionLaneWorktree } from "../../src/batch/worktree.mjs";
import { minimalValidPromptMarkdown } from "../helpers/smoke-task-prompt.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

function writeSmokeTask(projectRoot, taskId = "TP-999") {
	const folder = path.join(projectRoot, "spine-tasks", `${taskId}-smoke`);
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(
		path.join(folder, "PROMPT.md"),
		minimalValidPromptMarkdown(taskId),
		"utf-8",
	);
	fs.writeFileSync(
		path.join(projectRoot, "spine-tasks", "dependencies.json"),
		JSON.stringify({ version: 1, tasks: { [taskId]: [] } }, null, 2),
		"utf-8",
	);
	return folder;
}

function writeFailingMatrixTask(projectRoot, taskId) {
	const folder = path.join(projectRoot, "spine-tasks", `${taskId}-matrix`);
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(
		path.join(folder, "PROMPT.md"),
		`# Task: ${taskId} — Matrix fail
**Size:** S
**Type:** execute

## Mission
One row fails so the whole matrix task fails.

## Dependencies
**None**

## File Scope
- \`out/\`

## Matrix
| run_id | value |
|--------|-------|
| a | alpha |
| b | beta |

## Steps
### Step 1: Run per row

## Contract
| Field | Value |
|-------|-------|
| runCommand | \`mkdir -p out && echo {matrix.value} > out/{matrix.run_id}.txt && test "{matrix.value}" != "beta"\` |
| fileScopeMustChange | \`out/{matrix.run_id}.txt\` |
| testCommand | \`test -f out/{matrix.run_id}.txt\` |

## Testing
Row b exits non-zero.

## Completion Criteria
- [ ] Matrix task fails when row b fails

## Do NOT
- Succeed when a row fails
`,
		"utf-8",
	);
	fs.writeFileSync(
		path.join(projectRoot, "spine-tasks", "dependencies.json"),
		JSON.stringify({ version: 1, tasks: { [taskId]: [] } }, null, 2),
		"utf-8",
	);
	return folder;
}

test("pauseBatch sets phase paused and journals batch.paused", async () => {
	const projectRoot = await initGitRepo("spine-resume-pause-");
	try {
		const batchId = "20260601T160000";
		const state = createInitialBatchState({
			batchId,
			baseBranch: "main",
			orchBranch: `orch/spine-${batchId}`,
			wavePlan: [["TP-999"]],
			tasks: [
				{
					taskId: "TP-999",
					laneNumber: 1,
					status: "running",
					taskFolder: "spine-tasks/TP-999-smoke",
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
					worktreePath: laneWorktreePath(projectRoot, batchId, 1),
					branch: laneTaskBranch(batchId, 1),
					taskIds: ["TP-999"],
					lastHeartbeatAt: null,
				},
			],
		});
		state.phase = "running";
		saveSpineBatchState(projectRoot, state);

		const result = await pauseBatch({ projectRoot });
		assert.equal(result.ok, true);
		assert.equal(loadSpineBatchState(projectRoot).raw?.phase, "paused");

		const events = readJournalEvents(projectRoot, batchId);
		assert.ok(events.some((event) => event.type === "batch.paused"));
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("resumeBatch continues paused single-lane batch", async () => {
	const projectRoot = await initGitRepo("spine-resume-run-");
	const prevStub = process.env.SPINE_WORKER_STUB;
	process.env.SPINE_WORKER_STUB = "1";
	try {
		const taskId = "TP-999";
		writeSmokeTask(projectRoot, taskId);
		execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "task"], { cwd: projectRoot, stdio: "ignore" });

		const batchId = "20260601T160001";
		const orchBranch = `orch/spine-${batchId}`;
		const taskBranch = laneTaskBranch(batchId, 1);
		execFileSync("git", ["branch", orchBranch, "main"], { cwd: projectRoot, stdio: "ignore" });
		const { worktreePath } = provisionLaneWorktree({
			projectRoot,
			batchId,
			laneNumber: 1,
			orchBranch,
		});

		const state = createInitialBatchState({
			batchId,
			baseBranch: "main",
			orchBranch,
			wavePlan: [[taskId]],
			tasks: [
				{
					taskId,
					laneNumber: 1,
					status: "running",
					taskFolder: path.join("spine-tasks", `${taskId}-smoke`),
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
					worktreePath,
					branch: taskBranch,
					taskIds: [taskId],
					lastHeartbeatAt: null,
				},
			],
		});
		state.phase = "paused";
		saveSpineBatchState(projectRoot, state);

		const result = await resumeBatch({ projectRoot });
		assert.equal(result.ok, true, result.output ?? result.error);
		assert.equal(loadSpineBatchState(projectRoot).raw?.phase, "completed");

		const events = readJournalEvents(projectRoot, batchId);
		const resumed = events.find((event) => event.type === "batch.resumed");
		assert.ok(resumed);
		assert.ok(resumed.payload?.pendingSegments != null);
	} finally {
		if (prevStub === undefined) delete process.env.SPINE_WORKER_STUB;
		else process.env.SPINE_WORKER_STUB = prevStub;
		await destroyGitRepo(projectRoot);
	}
});

test("resumeBatch records worker failure and salvage when the stub worker fails", async () => {
	const projectRoot = await initGitRepo("spine-resume-worker-fail-");
	const prevStub = process.env.SPINE_WORKER_STUB;
	const prevFail = process.env.SPINE_WORKER_STUB_FAIL_TASKS;
	process.env.SPINE_WORKER_STUB = "1";
	try {
		const taskId = "TP-998";
		process.env.SPINE_WORKER_STUB_FAIL_TASKS = taskId;
		writeSmokeTask(projectRoot, taskId);
		execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "task"], { cwd: projectRoot, stdio: "ignore" });

		const batchId = "20260601T160004";
		const orchBranch = `orch/spine-${batchId}`;
		const taskBranch = laneTaskBranch(batchId, 1);
		execFileSync("git", ["branch", orchBranch, "main"], { cwd: projectRoot, stdio: "ignore" });
		const { worktreePath } = provisionLaneWorktree({
			projectRoot,
			batchId,
			laneNumber: 1,
			orchBranch,
		});

		const state = createInitialBatchState({
			batchId,
			baseBranch: "main",
			orchBranch,
			wavePlan: [[taskId]],
			tasks: [
				{
					taskId,
					laneNumber: 1,
					status: "running",
					taskFolder: path.join("spine-tasks", `${taskId}-smoke`),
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
					worktreePath,
					branch: taskBranch,
					taskIds: [taskId],
					lastHeartbeatAt: null,
				},
			],
		});
		state.phase = "paused";
		saveSpineBatchState(projectRoot, state);

		const result = await resumeBatch({ projectRoot });
		assert.equal(result.ok, false);
		assert.equal(result.error, "worker_failed");

		const saved = loadSpineBatchState(projectRoot).raw;
		assert.equal(saved?.phase, "failed");
		assert.equal(saved?.failedTasks, 1);
		assert.equal(saved?.tasks?.[0]?.status, "failed");
		assert.equal(saved?.tasks?.[0]?.exitReason, "failed");

		const events = readJournalEvents(projectRoot, batchId);
		assert.ok(events.some((event) => event.type === "task.failed"));
	} finally {
		if (prevStub === undefined) delete process.env.SPINE_WORKER_STUB;
		else process.env.SPINE_WORKER_STUB = prevStub;
		if (prevFail === undefined) delete process.env.SPINE_WORKER_STUB_FAIL_TASKS;
		else process.env.SPINE_WORKER_STUB_FAIL_TASKS = prevFail;
		await destroyGitRepo(projectRoot);
	}
});

test("resumeBatch --force fails closed when live state is corrupt and batch-meta is missing", async () => {
	const projectRoot = await initGitRepo("spine-resume-force-reconstruct-fail-");
	try {
		const statePath = spineBatchStatePath(projectRoot);
		fs.mkdirSync(path.dirname(statePath), { recursive: true });
		fs.writeFileSync(statePath, "{not-json", "utf-8");

		const result = await resumeBatch({ projectRoot, force: true });
		assert.equal(result.ok, false);
		assert.equal(result.attempted, true);
		assert.equal(result.error, "batch_meta_missing");
		assert.match(result.output ?? "", /no \.spine\/runtime\/\*\/batch-meta\.json/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("resumeBatch returns the matrix failure result when a resumed matrix row fails", async () => {
	const projectRoot = await initGitRepo("spine-resume-matrix-fail-");
	try {
		const taskId = "TP-997";
		const folder = writeFailingMatrixTask(projectRoot, taskId);
		execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "matrix task"], { cwd: projectRoot, stdio: "ignore" });

		const batchId = "20260601T160005";
		const orchBranch = `orch/spine-${batchId}`;
		const taskBranch = laneTaskBranch(batchId, 1);
		execFileSync("git", ["branch", orchBranch, "main"], { cwd: projectRoot, stdio: "ignore" });
		const { worktreePath } = provisionLaneWorktree({
			projectRoot,
			batchId,
			laneNumber: 1,
			orchBranch,
		});

		const state = createInitialBatchState({
			batchId,
			baseBranch: "main",
			orchBranch,
			wavePlan: [[taskId]],
			tasks: [
				{
					taskId,
					laneNumber: 1,
					status: "running",
					taskFolder: path.relative(projectRoot, folder),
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
					worktreePath,
					branch: taskBranch,
					taskIds: [taskId],
					lastHeartbeatAt: null,
				},
			],
		});
		state.phase = "paused";
		saveSpineBatchState(projectRoot, state);

		const result = await resumeBatch({ projectRoot });
		assert.equal(result.ok, false, result.output ?? result.error);
		assert.equal(result.taskId, taskId);
		assert.equal(loadSpineBatchState(projectRoot).raw?.phase, "failed");
		assert.match(String(result.output ?? result.error ?? ""), /fail|beta|row/i);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("paused spine batch reconciliation suggests spine batch resume", async () => {
	const projectRoot = await initGitRepo("spine-resume-reconcile-");
	try {
		const batchId = "20260601T160002";
		const state = createInitialBatchState({
			batchId,
			baseBranch: "main",
			orchBranch: `orch/spine-${batchId}`,
			wavePlan: [["TP-999"]],
			tasks: [
				{
					taskId: "TP-999",
					laneNumber: 1,
					status: "running",
					taskFolder: "spine-tasks/TP-999-smoke",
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
					worktreePath: laneWorktreePath(projectRoot, batchId, 1),
					branch: laneTaskBranch(batchId, 1),
					taskIds: ["TP-999"],
					lastHeartbeatAt: null,
				},
			],
		});
		state.phase = "paused";
		saveSpineBatchState(projectRoot, state);

		const result = reconcileBatch({ projectRoot });
		assert.equal(result.diagnosis, "paused");
		assert.equal(result.suggestedCommand, "spine batch resume");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("validateBatchState requires segments aligned with tasks", () => {
	const state = createInitialBatchState({
		batchId: "20260601T160003",
		baseBranch: "main",
		orchBranch: "orch/spine-20260601T160003",
		wavePlan: [["TP-999"]],
		tasks: [
			{
				taskId: "TP-999",
				laneNumber: 1,
				status: "pending",
				taskFolder: "spine-tasks/TP-999-smoke",
				startedAt: null,
				endedAt: null,
				doneFileFound: false,
				exitReason: null,
			},
		],
		lanes: [
			{
				laneNumber: 1,
				laneId: "lane-1",
				worktreePath: ".worktrees/spine-20260601T160003/lane-1",
				branch: "task/spine-lane-1-20260601T160003",
				taskIds: ["TP-999"],
				lastHeartbeatAt: null,
			},
		],
	});

	assert.equal(state.segments[0].segmentId, defaultSegmentId("TP-999"));
	const result = validateBatchState(state);
	assert.equal(result.ok, true);
});
