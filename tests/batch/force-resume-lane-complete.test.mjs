import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { appendJournalEvent, readJournalEvents } from "../../src/batch/journal.mjs";
import { resumeBatch } from "../../src/batch/resume.mjs";
import { journalHasTaskTerminalSuccess } from "../../src/batch/resume-validation.mjs";
import {
	createInitialBatchState,
	loadSpineBatchState,
	saveSpineBatchState,
} from "../../src/batch/state.mjs";
import { laneTaskBranch, provisionLaneWorktree } from "../../src/batch/worktree.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";
import { minimalValidPromptMarkdown } from "../helpers/smoke-task-prompt.mjs";

const BATCH_ID = "20261209T092500";
const LANE_COMPLETE_TASK = "SP-925A";
const PENDING_TASK = "SP-925B";

function writeTaskPacket(projectRoot, taskId) {
	const folder = path.join(projectRoot, "spine-tasks", `${taskId}-smoke`);
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(
		path.join(folder, "PROMPT.md"),
		minimalValidPromptMarkdown(taskId, {
			fileScope: `src/${taskId}.txt`,
			mission: "Force-resume lane-complete regression fixture (#425).",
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

test("journal terminal-success evidence matches lane.completed and task.completed", () => {
	assert.equal(
		journalHasTaskTerminalSuccess(
			[{ type: "lane.completed", taskId: LANE_COMPLETE_TASK }],
			LANE_COMPLETE_TASK,
		),
		true,
	);
	assert.equal(
		journalHasTaskTerminalSuccess(
			[{ type: "task.completed", taskId: LANE_COMPLETE_TASK }],
			LANE_COMPLETE_TASK,
		),
		true,
	);
	assert.equal(
		journalHasTaskTerminalSuccess(
			[{ type: "lane.completed", taskId: LANE_COMPLETE_TASK }],
			PENDING_TASK,
		),
		false,
	);
});

test("forced multi-task resume omits lane-complete task from pendingTaskIds and worker queue (#425)", async () => {
	const projectRoot = await initGitRepo("spine-force-resume-lane-complete-");
	const previousWorkerStub = process.env.SPINE_WORKER_STUB;
	const previousReviewStub = process.env.SPINE_REVIEW_STUB;
	process.env.SPINE_WORKER_STUB = "1";
	process.env.SPINE_REVIEW_STUB = "1";

	try {
		for (const taskId of [LANE_COMPLETE_TASK, PENDING_TASK]) {
			writeTaskPacket(projectRoot, taskId);
		}
		execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "add SP-925 fixtures"], {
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
		for (const [index, taskId] of [LANE_COMPLETE_TASK, PENDING_TASK].entries()) {
			copyTaskPacketToLane(projectRoot, lanes[index].worktreePath, taskId);
		}
		// The worker finished and committed its marker; only the batch-state cache is stale.
		const completeLanePath = lanes[0].worktreePath;
		fs.writeFileSync(
			path.join(completeLanePath, "spine-tasks", `${LANE_COMPLETE_TASK}-smoke`, ".DONE"),
			JSON.stringify({ taskId: LANE_COMPLETE_TASK, completedAt: new Date().toISOString() }),
			"utf-8",
		);
		execFileSync("git", ["add", "-A"], { cwd: completeLanePath, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "complete SP-925A lane"], {
			cwd: completeLanePath,
			stdio: "ignore",
		});

		const state = createInitialBatchState({
			batchId: BATCH_ID,
			baseBranch: "main",
			orchBranch,
			wavePlan: [[LANE_COMPLETE_TASK, PENDING_TASK]],
			tasks: [LANE_COMPLETE_TASK, PENDING_TASK].map((taskId, index) => ({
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
				taskIds: [[LANE_COMPLETE_TASK], [PENDING_TASK]][index],
				lastHeartbeatAt: null,
			})),
		});
		state.phase = "failed";
		saveSpineBatchState(projectRoot, state);
		appendJournalEvent(projectRoot, BATCH_ID, "lane.completed", {
			taskId: LANE_COMPLETE_TASK,
			laneNumber: 1,
			laneId: "lane-1",
		});

		const result = await resumeBatch({ projectRoot, force: true });
		assert.equal(result.ok, true, result.output ?? result.error);

		const events = readJournalEvents(projectRoot, BATCH_ID);
		const resumedIndex = events.findIndex((event) => event.type === "batch.resumed");
		assert.ok(resumedIndex >= 0, "expected batch.resumed");
		const resumed = events[resumedIndex];
		assert.deepEqual(resumed.payload?.pendingTaskIds, [PENDING_TASK]);

		const handoff = events.find((event) => event.type === "batch.resume_handoff_started");
		assert.ok(handoff, "expected batch.resume_handoff_started");
		assert.equal(handoff.payload?.pendingTaskIds?.includes(LANE_COMPLETE_TASK) ?? false, false);

		assert.equal(
			events
				.slice(resumedIndex + 1)
				.some((event) => event.type === "task.started" && event.taskId === LANE_COMPLETE_TASK),
			false,
			"lane.completed task must not re-enter the resumable worker queue",
		);
		assert.ok(
			events
				.slice(resumedIndex + 1)
				.some((event) => event.type === "task.started" && event.taskId === PENDING_TASK),
			"the genuinely pending task should still resume",
		);

		const finalState = loadSpineBatchState(projectRoot).raw;
		assert.equal(
			finalState?.tasks?.find((task) => task.taskId === LANE_COMPLETE_TASK)?.status,
			"succeeded",
		);
		assert.equal(
			finalState?.tasks?.find((task) => task.taskId === PENDING_TASK)?.status,
			"succeeded",
		);
	} finally {
		if (previousWorkerStub === undefined) delete process.env.SPINE_WORKER_STUB;
		else process.env.SPINE_WORKER_STUB = previousWorkerStub;
		if (previousReviewStub === undefined) delete process.env.SPINE_REVIEW_STUB;
		else process.env.SPINE_REVIEW_STUB = previousReviewStub;
		await destroyGitRepo(projectRoot);
	}
});
