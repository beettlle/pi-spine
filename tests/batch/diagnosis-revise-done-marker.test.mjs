// @ts-nocheck
/** SP-915 / #401 — fail-closed diagnose semantics during REVISE. */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { classifyTaskDoneSemantics } from "../../src/batch/diagnosis-task-done.mjs";
import { appendJournalEvent } from "../../src/batch/journal.mjs";
import { alignTaskClassificationWithStatus } from "../../src/batch/reconcile-classify.mjs";
import { reconcileBatch } from "../../src/batch/reconcile.mjs";
import { runSpineStatus } from "../../bin/spine-status.mjs";
import {
	createInitialBatchState,
	loadSpineBatchState,
	readBatchEnginePid,
	recordBatchEnginePid,
	saveSpineBatchState,
	updateSegmentForTask,
} from "../../src/batch/state.mjs";
import { laneWorktreePath } from "../../src/batch/worktree.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

const TASK_ID = "SP-915";
const TASK_FOLDER = `${TASK_ID}-diagnose-revise`;

function classificationContext(projectRoot, batchId, laneWorktree) {
	return {
		tasksRoot: path.join(projectRoot, "spine-tasks"),
		projectRoot,
		batchId,
		lanes: [{ laneNumber: 1, worktreePath: laneWorktree }],
	};
}

test("cached doneFileFound cannot succeed a mid-REVISE task without a real .DONE", async () => {
	const projectRoot = await mkdtemp(path.join(os.tmpdir(), "spine-915-no-done-"));
	try {
		const batchId = "20261205T050136-ed82";
		const actualLane = path.join(projectRoot, "actual-lane");
		const decoyDefaultLane = laneWorktreePath(projectRoot, batchId, 1);
		const decoyDone = path.join(decoyDefaultLane, "spine-tasks", TASK_FOLDER, ".DONE");
		fs.mkdirSync(path.dirname(decoyDone), { recursive: true });
		fs.writeFileSync(decoyDone, "stale marker on an unused path\n", "utf-8");

		const classified = classifyTaskDoneSemantics(
			{
				taskId: TASK_ID,
				taskFolder: TASK_FOLDER,
				laneNumber: 1,
				status: "running",
				classification: "terminal-success",
				doneFileFound: true,
			},
			classificationContext(projectRoot, batchId, actualLane),
		);
		const aligned = alignTaskClassificationWithStatus(classified);

		assert.equal(aligned.doneFileFound, false);
		assert.equal(aligned.doneOnMain, false);
		assert.equal(aligned.doneInLane, false);
		assert.equal(aligned.classification, "running");
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});

test("a real .DONE on the configured lane worktree is sufficient done evidence", async () => {
	const projectRoot = await mkdtemp(path.join(os.tmpdir(), "spine-915-lane-done-"));
	try {
		const batchId = "20261205T050136-ed82";
		const actualLane = path.join(projectRoot, "actual-lane");
		const donePath = path.join(actualLane, "spine-tasks", TASK_FOLDER, ".DONE");
		fs.mkdirSync(path.dirname(donePath), { recursive: true });
		fs.writeFileSync(donePath, "done\n", "utf-8");

		const classified = classifyTaskDoneSemantics(
			{
				taskId: TASK_ID,
				taskFolder: TASK_FOLDER,
				laneNumber: 1,
				status: "running",
				doneFileFound: false,
			},
			classificationContext(projectRoot, batchId, actualLane),
		);

		assert.equal(classified.doneFileFound, true);
		assert.equal(classified.doneOnMain, false);
		assert.equal(classified.doneInLane, true);
		assert.equal(classified.classification, "terminal-success");
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});

test("a real .DONE on the integration checkout is sufficient done evidence", async () => {
	const projectRoot = await mkdtemp(path.join(os.tmpdir(), "spine-915-main-done-"));
	try {
		const donePath = path.join(projectRoot, "spine-tasks", TASK_FOLDER, ".DONE");
		fs.mkdirSync(path.dirname(donePath), { recursive: true });
		fs.writeFileSync(donePath, "done\n", "utf-8");

		const classified = classifyTaskDoneSemantics(
			{
				taskId: TASK_ID,
				taskFolder: TASK_FOLDER,
				laneNumber: 1,
				status: "succeeded",
				doneFileFound: false,
			},
			classificationContext(projectRoot, "20261205T050136-ed82", path.join(projectRoot, "lane")),
		);

		assert.equal(classified.doneFileFound, true);
		assert.equal(classified.doneOnMain, true);
		assert.equal(classified.doneInLane, false);
		assert.equal(classified.classification, "terminal-success");
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});

test("status succeeded stays terminal-success without on-disk .DONE (limbo fixtures)", async () => {
	const projectRoot = await mkdtemp(path.join(os.tmpdir(), "spine-915-limbo-succeeded-"));
	try {
		const classified = classifyTaskDoneSemantics(
			{
				taskId: TASK_ID,
				taskFolder: TASK_FOLDER,
				laneNumber: 1,
				status: "succeeded",
				classification: "terminal-success",
				doneFileFound: true,
			},
			classificationContext(projectRoot, "20261205T050136-ed82", path.join(projectRoot, "lane")),
		);
		const aligned = alignTaskClassificationWithStatus(classified);

		assert.equal(aligned.doneFileFound, false);
		assert.equal(aligned.classification, "terminal-success");
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});

test("reconcile does not promote task.completed to success when REVISE follows without .DONE", async () => {
	const projectRoot = await initGitRepo("spine-915-revise-reconcile-");
	try {
		const batchId = "20261205T050136-ed82";
		const laneWorktree = path.join(projectRoot, "actual-lane");
		const laneTaskFolder = path.join(laneWorktree, "spine-tasks", TASK_FOLDER);
		fs.mkdirSync(laneTaskFolder, { recursive: true });
		fs.writeFileSync(
			path.join(laneTaskFolder, "STATUS.md"),
			"**Status:** In progress — REVISE 1\n",
			"utf-8",
		);

		const state = createInitialBatchState({
			batchId,
			baseBranch: "main",
			orchBranch: `orch/spine-${batchId}`,
			wavePlan: [[TASK_ID]],
			tasks: [
				{
					taskId: TASK_ID,
					laneNumber: 1,
					status: "running",
					taskFolder: TASK_FOLDER,
					doneFileFound: true,
					classification: "terminal-success",
				},
			],
			lanes: [
				{
					laneNumber: 1,
					laneId: "lane-1",
					worktreePath: laneWorktree,
					branch: `task/spine-lane-1-${batchId}`,
					taskIds: [TASK_ID],
				},
			],
		});
		state.phase = "running";
		updateSegmentForTask(state, TASK_ID, "running");
		recordBatchEnginePid(state, process.pid);
		saveSpineBatchState(projectRoot, state);

		appendJournalEvent(projectRoot, batchId, "task.started", { taskId: TASK_ID, laneNumber: 1 });
		appendJournalEvent(projectRoot, batchId, "task.completed", {
			taskId: TASK_ID,
			laneNumber: 1,
			doneFileFound: true,
		});
		appendJournalEvent(projectRoot, batchId, "review.completed", {
			taskId: TASK_ID,
			laneNumber: 1,
			reviewType: "code",
			verdict: "REVISE",
		});

		const result = reconcileBatch({ projectRoot, verbose: true });
		const diagnosed = result.signals?.tasks?.find((task) => task.taskId === TASK_ID);
		assert.ok(diagnosed);
		assert.equal(diagnosed.status, "running");
		assert.equal(diagnosed.classification, "running");
		assert.equal(diagnosed.doneFileFound, false);
		assert.equal(diagnosed.doneOnMain, false);
		assert.equal(diagnosed.doneInLane, false);
		assert.equal(result.signals?.allTasksTerminalSuccess, false);

		const persisted = loadSpineBatchState(projectRoot).raw?.tasks?.find(
			(task) => task.taskId === TASK_ID,
		);
		assert.equal(persisted?.status, "running");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("live resilience.enginePid remains authoritative when top-level enginePid is absent", async () => {
	const owner = spawn(process.execPath, ["-e", "setInterval(() => {}, 60_000)"], {
		stdio: "ignore",
	});
	const projectRoot = await initGitRepo("spine-915-resilience-pid-");
	try {
		const batchId = "20261205T050136-ed82";
		const state = createInitialBatchState({
			batchId,
			baseBranch: "main",
			orchBranch: `orch/spine-${batchId}`,
			wavePlan: [[TASK_ID]],
			tasks: [
				{
					taskId: TASK_ID,
					laneNumber: 1,
					status: "running",
					taskFolder: TASK_FOLDER,
					doneFileFound: false,
				},
			],
			lanes: [
				{
					laneNumber: 1,
					laneId: "lane-1",
					worktreePath: path.join(projectRoot, "actual-lane"),
					branch: `task/spine-lane-1-${batchId}`,
					taskIds: [TASK_ID],
				},
			],
		});
		state.phase = "running";
		updateSegmentForTask(state, TASK_ID, "running");
		recordBatchEnginePid(state, owner.pid);
		delete state.enginePid;
		saveSpineBatchState(projectRoot, state, { bypassOwnerCheck: true });

		const result = reconcileBatch({ projectRoot, verbose: true });
		assert.equal(readBatchEnginePid(loadSpineBatchState(projectRoot).raw), owner.pid);
		assert.ok(
			result.background?.includes(`Engine PID ${owner.pid} is still running`),
			JSON.stringify(result.background),
		);
		assert.ok(!result.background?.includes(`Engine PID ${owner.pid} is stale (process not alive)`));
	} finally {
		try {
			owner.kill("SIGKILL");
		} catch {
			/* process already exited */
		}
		await destroyGitRepo(projectRoot);
	}
});

test("stale_engine_pid write refusal is first-class in same-pass human and JSON diagnose", async () => {
	const owner = spawn(process.execPath, ["-e", "setInterval(() => {}, 60_000)"], {
		stdio: "ignore",
	});
	const projectRoot = await initGitRepo("spine-915-refusal-signal-");
	try {
		const batchId = "20261205T050136-ed82";
		const state = createInitialBatchState({
			batchId,
			baseBranch: "main",
			orchBranch: `orch/spine-${batchId}`,
			wavePlan: [[TASK_ID]],
			tasks: [
				{
					taskId: TASK_ID,
					laneNumber: 1,
					status: "failed",
					taskFolder: TASK_FOLDER,
					doneFileFound: false,
					classification: "terminal-success",
				},
			],
			lanes: [
				{
					laneNumber: 1,
					laneId: "lane-1",
					worktreePath: path.join(projectRoot, "actual-lane"),
					branch: `task/spine-lane-1-${batchId}`,
					taskIds: [TASK_ID],
				},
			],
		});
		state.phase = "running";
		state.failedTasks = 1;
		updateSegmentForTask(state, TASK_ID, "failed");
		recordBatchEnginePid(state, owner.pid);
		delete state.enginePid;
		saveSpineBatchState(projectRoot, state, { bypassOwnerCheck: true });

		// Reconcile tries to clear the stale failed-task classification. The live
		// foreign owner refuses that write; this same diagnose pass must show it.
		const human = runSpineStatus({ projectRoot, diagnose: true });
		assert.equal(human.exitCode, 0);
		assert.match(human.output, /State write refused \(stale_engine_pid\)/);
		assert.match(human.output, new RegExp(`authoritative PID ${owner.pid}`));
		assert.match(human.output, /on-disk enginePid absent/);
		assert.match(human.output, new RegExp(`resilience\\.enginePid ${owner.pid}`));
		assert.equal(
			loadSpineBatchState(projectRoot).raw?.tasks?.[0]?.classification,
			"terminal-success",
			"refused reconcile write must keep the on-disk state",
		);

		const json = runSpineStatus({ projectRoot, diagnose: true, json: true });
		const parsed = JSON.parse(json.output);
		const refusal = parsed.signals?.stateWriteRefusal;
		assert.ok(refusal);
		assert.equal(refusal.reason, "stale_engine_pid");
		assert.equal(refusal.authoritativePid, owner.pid);
		assert.equal(refusal.onDiskPid, null);
		assert.equal(refusal.resiliencePid, owner.pid);
		assert.equal(refusal.incomingPhase, "running");
		assert.equal(refusal.rejectedCount, 1);
	} finally {
		try {
			owner.kill("SIGKILL");
		} catch {
			/* process already exited */
		}
		await destroyGitRepo(projectRoot);
	}
});
