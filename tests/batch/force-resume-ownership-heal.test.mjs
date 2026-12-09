import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { appendJournalEvent, readJournalEvents } from "../../src/batch/journal.mjs";
import { reconcileBatch } from "../../src/batch/reconcile.mjs";
import { resumeBatch } from "../../src/batch/resume.mjs";
import { healForceResumeOwnershipCache } from "../../src/batch/resume-multi.mjs";
import {
	createInitialBatchState,
	loadSpineBatchState,
	recordBatchEnginePid,
	saveSpineBatchState,
} from "../../src/batch/state.mjs";
import { laneTaskBranch, provisionLaneWorktree } from "../../src/batch/worktree.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";
import { minimalValidPromptMarkdown } from "../helpers/smoke-task-prompt.mjs";

const BATCH_ID = "20261209T094500";
const LANE_COMPLETE_TASK = "SP-926A";
const PENDING_TASK = "SP-926B";

function writeTaskPacket(projectRoot, taskId) {
	const folder = path.join(projectRoot, "spine-tasks", `${taskId}-smoke`);
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(
		path.join(folder, "PROMPT.md"),
		minimalValidPromptMarkdown(taskId, {
			fileScope: `src/${taskId}.txt`,
			mission: "Force-resume ownership cache regression fixture (#425).",
		}),
		"utf-8",
	);
	return folder;
}

function copyTaskPacketToLane(projectRoot, worktreePath, taskId) {
	const taskFolderRel = path.join("spine-tasks", `${taskId}-smoke`);
	const destination = path.join(worktreePath, taskFolderRel);
	fs.mkdirSync(destination, { recursive: true });
	fs.copyFileSync(
		path.join(projectRoot, taskFolderRel, "PROMPT.md"),
		path.join(destination, "PROMPT.md"),
	);
}

async function createOwnershipFixture(phase) {
	const projectRoot = await initGitRepo("spine-force-resume-ownership-heal-");
	const taskIds = [LANE_COMPLETE_TASK, PENDING_TASK];
	for (const taskId of taskIds) writeTaskPacket(projectRoot, taskId);
	execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
	execFileSync("git", ["commit", "-m", "add SP-926 fixtures"], {
		cwd: projectRoot,
		stdio: "ignore",
	});

	const orchBranch = `orch/spine-${BATCH_ID}`;
	execFileSync("git", ["branch", orchBranch, "main"], {
		cwd: projectRoot,
		stdio: "ignore",
	});
	const lanes = [1, 2].map((laneNumber) =>
		provisionLaneWorktree({ projectRoot, batchId: BATCH_ID, laneNumber, orchBranch }),
	);
	for (const [index, taskId] of taskIds.entries()) {
		copyTaskPacketToLane(projectRoot, lanes[index].worktreePath, taskId);
	}

	const completeLanePath = lanes[0].worktreePath;
	fs.writeFileSync(
		path.join(completeLanePath, "spine-tasks", `${LANE_COMPLETE_TASK}-smoke`, ".DONE"),
		JSON.stringify({ taskId: LANE_COMPLETE_TASK, completedAt: new Date().toISOString() }),
		"utf-8",
	);
	execFileSync("git", ["add", "-A"], { cwd: completeLanePath, stdio: "ignore" });
	execFileSync("git", ["commit", "-m", "complete SP-926A lane"], {
		cwd: completeLanePath,
		stdio: "ignore",
	});

	const state = createInitialBatchState({
		batchId: BATCH_ID,
		baseBranch: "main",
		orchBranch,
		wavePlan: [taskIds],
		tasks: taskIds.map((taskId, index) => ({
			taskId,
			laneNumber: index + 1,
			status: "running",
			taskFolder: path.join("spine-tasks", `${taskId}-smoke`),
			startedAt: Date.now(),
			endedAt: null,
			doneFileFound: false,
			exitReason: null,
		})),
		lanes: lanes.map((lane, index) => ({
			laneNumber: index + 1,
			laneId: `lane-${index + 1}`,
			worktreePath: lane.worktreePath,
			branch: laneTaskBranch(BATCH_ID, index + 1),
			taskIds: [taskIds[index]],
			lastHeartbeatAt: null,
		})),
	});
	state.phase = phase;
	saveSpineBatchState(projectRoot, state);
	appendJournalEvent(projectRoot, BATCH_ID, "lane.completed", {
		taskId: LANE_COMPLETE_TASK,
		laneNumber: 1,
		laneId: "lane-1",
	});

	return { projectRoot, state, orchBranch };
}

test("force-resume ownership heal clears state_drift and verifies the lane .DONE marker", async () => {
	const { projectRoot, state } = await createOwnershipFixture("running");
	try {
		recordBatchEnginePid(state, process.pid);
		saveSpineBatchState(projectRoot, state);
		const before = reconcileBatch({ projectRoot });
		assert.equal(before.diagnosis, "state_drift", before.headline ?? before.diagnosis);

		const staleState = loadSpineBatchState(projectRoot).raw;
		const healed = healForceResumeOwnershipCache({
			projectRoot,
			state: staleState,
			journalEvents: readJournalEvents(projectRoot, BATCH_ID),
			tasksRoot: path.join(projectRoot, "spine-tasks"),
		});
		assert.deepEqual(healed, { reconciled: true, taskIds: [LANE_COMPLETE_TASK] });

		const healedTask = staleState.tasks.find((task) => task.taskId === LANE_COMPLETE_TASK);
		assert.equal(healedTask.status, "succeeded");
		assert.equal(healedTask.doneFileFound, true);
		assert.ok(healedTask.endedAt > 0);
		assert.equal(healedTask.exitReason, "done");
		assert.equal(
			staleState.segments.find((segment) => segment.taskId === LANE_COMPLETE_TASK).status,
			"succeeded",
		);
		assert.equal(staleState.succeededTasks, 1);
		assert.equal(
			staleState.tasks.find((task) => task.taskId === PENDING_TASK).status,
			"running",
		);

		saveSpineBatchState(projectRoot, staleState);
		const after = reconcileBatch({ projectRoot });
		assert.notEqual(after.diagnosis, "state_drift", after.headline ?? after.diagnosis);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("forced multi-task handoff persists healed ownership before scheduling remaining work", async () => {
	const { projectRoot } = await createOwnershipFixture("failed");
	const previousWorkerStub = process.env.SPINE_WORKER_STUB;
	const previousReviewStub = process.env.SPINE_REVIEW_STUB;
	process.env.SPINE_WORKER_STUB = "1";
	process.env.SPINE_REVIEW_STUB = "1";

	try {
		const result = await resumeBatch({ projectRoot, force: true });
		assert.equal(result.ok, true, result.output ?? result.error);

		const events = readJournalEvents(projectRoot, BATCH_ID);
		const resumed = events.find((event) => event.type === "batch.resumed");
		assert.ok(resumed, "expected batch.resumed");
		assert.deepEqual(resumed.payload?.pendingTaskIds, [PENDING_TASK]);
		assert.equal(
			resumed.payload?.pendingSegments,
			1,
			"the handoff must count only the genuinely pending task segment",
		);

		const finalState = loadSpineBatchState(projectRoot).raw;
		const healedTask = finalState.tasks.find((task) => task.taskId === LANE_COMPLETE_TASK);
		assert.equal(healedTask.status, "succeeded");
		assert.equal(healedTask.doneFileFound, true);
		assert.ok(healedTask.endedAt > 0);
		assert.equal(finalState.succeededTasks, 2);
		assert.equal(
			finalState.segments.find((segment) => segment.taskId === LANE_COMPLETE_TASK).status,
			"succeeded",
		);
		const diagnosis = reconcileBatch({ projectRoot });
		assert.notEqual(diagnosis.diagnosis, "state_drift", diagnosis.headline ?? diagnosis.diagnosis);
	} finally {
		if (previousWorkerStub === undefined) delete process.env.SPINE_WORKER_STUB;
		else process.env.SPINE_WORKER_STUB = previousWorkerStub;
		if (previousReviewStub === undefined) delete process.env.SPINE_REVIEW_STUB;
		else process.env.SPINE_REVIEW_STUB = previousReviewStub;
		await destroyGitRepo(projectRoot);
	}
});
