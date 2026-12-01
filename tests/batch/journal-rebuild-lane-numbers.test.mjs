import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { rebuildBatchStateFromJournal } from "../../src/batch/journal-rebuild.mjs";
import { listSalvageableLanes } from "../../src/batch/salvage-batch-list.mjs";
import { appendJournalEvent, readJournalEvents } from "../../src/batch/journal.mjs";
import { applyVlSlotLaneBinding } from "../../src/batch/engine-scope.mjs";
import { loadSpineBatchState } from "../../src/batch/state.mjs";
import { archiveBatchState } from "../../src/batch/lifecycle-archive.mjs";
import { laneTaskBranch, laneWorktreePath } from "../../src/batch/worktree.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

const BATCH_ID = "lanetest001";
const TASK_IDS = ["TP-101", "TP-102", "TP-103"];

/**
 * Seed state for a 3-lane wave: one task per lane, planning-time lane assignment.
 */
function threeLaneSeed() {
	return {
		batchId: BATCH_ID,
		baseBranch: "main",
		orchBranch: `orch/spine-${BATCH_ID}`,
		wavePlan: [TASK_IDS],
		lanes: TASK_IDS.map((taskId, index) => ({
			laneNumber: index + 1,
			laneId: `lane-${index + 1}`,
			taskIds: [taskId],
			branch: laneTaskBranch(BATCH_ID, index + 1),
		})),
		tasks: TASK_IDS.map((taskId, index) => ({
			taskId,
			laneNumber: index + 1,
			taskFolder: `${taskId}-smoke`,
		})),
	};
}

/**
 * #287 timeline: 3-lane wave, task events WITHOUT laneNumber (older journal
 * producers), TP-102 fails DirtyWorktree, operator retries and the batch resumes.
 *
 * @param {boolean} retriedTaskCompleted Whether the retried task ends succeeded.
 */
function lanelessDirtyWorktreeRetryEvents(retriedTaskCompleted = true) {
	return [
		{ type: "batch.started", batchId: BATCH_ID, payload: { baseBranch: "main" } },
		...TASK_IDS.map((_, index) => ({
			type: "lane.provisioned",
			batchId: BATCH_ID,
			payload: { laneNumber: index + 1, laneId: `lane-${index + 1}` },
		})),
		// Older producers omit laneNumber on task.started — the collapse trigger.
		...TASK_IDS.map((taskId) => ({ type: "task.started", taskId, payload: { taskId } })),
		{
			type: "task.failed",
			taskId: "TP-102",
			payload: { classification: "DirtyWorktree", exitReason: "DirtyWorktree" },
		},
		{ type: "batch.failed", payload: { fromPhase: "running", toPhase: "failed" } },
		// spine batch retry TP-102 + spine batch resume
		{ type: "task.retry_requested", taskId: "TP-102", payload: { previousClassification: "DirtyWorktree" } },
		{
			type: "batch.resumed",
			payload: { fromPhase: "failed", toPhase: "running", resumeForced: true },
		},
		{ type: "task.started", taskId: "TP-102", payload: { taskId: "TP-102", resumed: true } },
		...TASK_IDS.map((taskId, index) => ({
			type: "lane.committed",
			taskId,
			payload: { laneNumber: index + 1, commitSha: `sha-${index + 1}` },
		})),
		...TASK_IDS.map((taskId, index) => {
			if (taskId === "TP-102" && !retriedTaskCompleted) return null;
			return { type: "task.completed", taskId, payload: { endedAt: 1000 + index } };
		}).filter(Boolean),
	];
}

function taskLaneMap(rebuilt) {
	return Object.fromEntries((rebuilt.tasks ?? []).map((task) => [task.taskId, task.laneNumber]));
}

test("rebuild keeps 3 tasks on lanes 1-3 after DirtyWorktree retry when task.started lacks laneNumber (#287)", () => {
	const events = lanelessDirtyWorktreeRetryEvents();
	const rebuilt = rebuildBatchStateFromJournal(threeLaneSeed(), events);

	assert.deepEqual(taskLaneMap(rebuilt), {
		"TP-101": 1,
		"TP-102": 2,
		"TP-103": 3,
	});

	// Lane stubs stay distinct and keep their own task after retry.
	const lanesById = Object.fromEntries((rebuilt.lanes ?? []).map((lane) => [lane.laneNumber, lane]));
	assert.deepEqual(Object.keys(lanesById).sort(), ["1", "2", "3"]);
	assert.deepEqual(lanesById[1].taskIds, ["TP-101"]);
	assert.deepEqual(lanesById[2].taskIds, ["TP-102"]);
	assert.deepEqual(lanesById[3].taskIds, ["TP-103"]);

	// Retried task ends succeeded via its task.completed timeline event.
	const retried = rebuilt.tasks.find((task) => task.taskId === "TP-102");
	assert.equal(retried.status, "succeeded");
});

test("rebuild without any seed still keeps explicit journal laneNumbers distinct", () => {
	const events = [
		{ type: "batch.started", batchId: BATCH_ID, payload: { baseBranch: "main" } },
		{ type: "task.started", taskId: "TP-101", payload: { laneNumber: 1 } },
		{ type: "task.started", taskId: "TP-102", payload: { laneNumber: 2 } },
		{ type: "task.started", taskId: "TP-103", payload: { laneNumber: 3 } },
	];
	const rebuilt = rebuildBatchStateFromJournal(null, events);
	assert.deepEqual(taskLaneMap(rebuilt), {
		"TP-101": 1,
		"TP-102": 2,
		"TP-103": 3,
	});
});

test("explicit journal laneNumber still wins over a stale seed (journal-wins preserved)", () => {
	const events = [
		{ type: "task.started", taskId: "TP-102", payload: { laneNumber: 3, laneId: "lane-3" } },
	];
	const seed = {
		batchId: BATCH_ID,
		lanes: [{ laneNumber: 1, laneId: "lane-1", taskIds: ["TP-102"] }],
		tasks: [{ taskId: "TP-102", laneNumber: 1 }],
	};
	const rebuilt = rebuildBatchStateFromJournal(seed, events);
	assert.equal(rebuilt.tasks.find((task) => task.taskId === "TP-102").laneNumber, 3);
});

test("laneless task with no seed lane falls back to lane 1 (last resort)", () => {
	const events = [{ type: "task.started", taskId: "TP-201", payload: { taskId: "TP-201" } }];
	const rebuilt = rebuildBatchStateFromJournal(null, events);
	assert.equal(rebuilt.tasks.find((task) => task.taskId === "TP-201").laneNumber, 1);
});

test("salvage dry-run lists every lane with commits ahead after DirtyWorktree retry rebuild (#287)", async () => {
	const projectRoot = await initGitRepo("journal-rebuild-lanes-");
	try {
		// One worktree + commit ahead of main per lane, as a completed 3-lane wave leaves behind.
		for (const laneNumber of [1, 2, 3]) {
			const wt = laneWorktreePath(projectRoot, BATCH_ID, laneNumber);
			fs.mkdirSync(path.dirname(wt), { recursive: true });
			execFileSync(
				"git",
				["worktree", "add", "-B", laneTaskBranch(BATCH_ID, laneNumber), wt, "main"],
				{ cwd: projectRoot, stdio: "ignore" },
			);
			fs.writeFileSync(path.join(wt, `lane-${laneNumber}.txt`), `${BATCH_ID} lane ${laneNumber}\n`, "utf-8");
			execFileSync("git", ["add", "-A"], { cwd: wt, stdio: "ignore" });
			execFileSync("git", ["commit", "-m", `feat(TP-10${laneNumber}): lane ${laneNumber} work`], {
				cwd: wt,
				stdio: "ignore",
			});
		}

		for (const event of lanelessDirtyWorktreeRetryEvents()) {
			appendJournalEvent(projectRoot, BATCH_ID, event.type, {
				...(event.taskId ? { taskId: event.taskId } : {}),
				...event.payload,
			});
		}

		// Archived seed (post-dismiss salvage path) knows the planning-time lanes.
		archiveBatchState(projectRoot, BATCH_ID, threeLaneSeed());

		const list = listSalvageableLanes(projectRoot, BATCH_ID);
		assert.equal(list.ok, true, `salvage list should succeed: ${JSON.stringify(list)}`);
		assert.deepEqual(
			(list.lanes ?? []).map((lane) => lane.laneNumber),
			[1, 2, 3],
			"all three lanes must be listed, not just lane 1",
		);
		assert.deepEqual(
			(list.lanes ?? []).map((lane) => lane.salvageableTasks),
			[["TP-101"], ["TP-102"], ["TP-103"]],
		);
		for (const lane of list.lanes ?? []) {
			assert.ok(lane.commitsAhead >= 1, `lane ${lane.laneNumber} should have commits ahead`);
		}
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

// SP-898 / #358: task.laneNumber must reflect the physical slot bound at
// dispatch, and the binding must survive journal / state rebuild.

test("applyVlSlotLaneBinding rebinds tasks to the physical slot, journals the bind, and persists state (#358)", async () => {
	const projectRoot = await initGitRepo("vl-bind-");
	try {
		const state = {
			batchId: BATCH_ID,
			baseBranch: "main",
			orchBranch: `orch/spine-${BATCH_ID}`,
			wavePlan: [["TP-101", "TP-102", "TP-103"]],
			// Plan-time layout: TP-101 on lane 1, the VL [TP-102, TP-103] on lane 3.
			lanes: [
				{ laneNumber: 1, laneId: "lane-1", taskIds: ["TP-101"], correlationId: "corr-1" },
				{ laneNumber: 2, laneId: "lane-2", taskIds: [] },
				{ laneNumber: 3, laneId: "lane-3", taskIds: ["TP-102", "TP-103"] },
			],
			tasks: [
				{ taskId: "TP-101", laneNumber: 1, status: "pending" },
				{ taskId: "TP-102", laneNumber: 3, status: "pending" },
				{ taskId: "TP-103", laneNumber: 3, status: "pending" },
			],
		};

		const result = applyVlSlotLaneBinding({
			state,
			taskIds: ["TP-102", "TP-103"],
			slot: 1,
			projectRoot,
			batchId: BATCH_ID,
			waveIndex: 0,
			correlationId: "corr-1",
		});

		assert.deepEqual(result.changed, ["TP-102", "TP-103"]);
		assert.deepEqual(result.boundTaskIds, ["TP-102", "TP-103"]);
		assert.deepEqual(
			taskLaneMap(state),
			{ "TP-101": 1, "TP-102": 1, "TP-103": 1 },
			"post-dispatch laneNumber must match the bound slot",
		);
		assert.deepEqual(
			state.lanes.find((lane) => lane.laneNumber === 1).taskIds,
			["TP-101", "TP-102", "TP-103"],
			"slot lane's serial queue must absorb the VL's tasks",
		);
		assert.deepEqual(
			state.lanes.find((lane) => lane.laneNumber === 3).taskIds,
			[],
			"plan-time lane must drop the rebound tasks",
		);

		const events = readJournalEvents(projectRoot, BATCH_ID);
		const bind = events.find((event) => event.type === "lane.tasks_serialized");
		assert.ok(bind, "bind must be journaled for rebuild");
		assert.equal(bind.laneId, "lane-1");
		assert.equal(bind.payload?.laneNumber, 1);
		assert.equal(bind.payload?.waveIndex, 0);
		assert.deepEqual(bind.payload?.taskIds, ["TP-102", "TP-103"]);
		assert.equal(bind.correlationId, "corr-1");

		const persisted = loadSpineBatchState(projectRoot);
		assert.ok(persisted.raw, "bind must persist batch state before the first run");
		assert.deepEqual(
			taskLaneMap(persisted.raw),
			{ "TP-101": 1, "TP-102": 1, "TP-103": 1 },
			"persisted state must carry the runtime binding, not the plan-time lane",
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("applyVlSlotLaneBinding never overwrites a live running binding (#358)", () => {
	const state = {
		batchId: BATCH_ID,
		lanes: [
			{ laneNumber: 1, laneId: "lane-1", taskIds: [] },
			{ laneNumber: 2, laneId: "lane-2", taskIds: [] },
			{ laneNumber: 3, laneId: "lane-3", taskIds: ["TP-101", "TP-102"] },
		],
		tasks: [
			{ taskId: "TP-101", laneNumber: 3, status: "running" },
			{ taskId: "TP-102", laneNumber: 3, status: "pending" },
		],
	};

	const result = applyVlSlotLaneBinding({ state, taskIds: ["TP-101", "TP-102"], slot: 2 });

	assert.deepEqual(result.changed, ["TP-102"]);
	assert.deepEqual(result.boundTaskIds, ["TP-101", "TP-102"]);
	assert.deepEqual(
		taskLaneMap(state),
		{ "TP-101": 3, "TP-102": 2 },
		"a running task keeps its live binding; only the pending task rebinds",
	);
	assert.deepEqual(state.lanes.find((lane) => lane.laneNumber === 2).taskIds, ["TP-102"]);
	assert.deepEqual(state.lanes.find((lane) => lane.laneNumber === 3).taskIds, ["TP-101"]);
});

test("single-task VL bind with no rebind emits no lane.tasks_serialized (disjoint-lane parity, #358)", async () => {
	const projectRoot = await initGitRepo("vl-bind-noop-");
	try {
		const state = {
			batchId: BATCH_ID,
			lanes: [{ laneNumber: 1, laneId: "lane-1", taskIds: ["TP-101"] }],
			tasks: [{ taskId: "TP-101", laneNumber: 1, status: "pending" }],
		};

		const result = applyVlSlotLaneBinding({
			state,
			taskIds: ["TP-101"],
			slot: 1,
			projectRoot,
			batchId: BATCH_ID,
			waveIndex: 0,
		});

		assert.deepEqual(result.changed, []);
		const events = readJournalEvents(projectRoot, BATCH_ID);
		assert.equal(
			events.filter((event) => event.type === "lane.tasks_serialized").length,
			0,
			"unchanged single-task bind must not journal (parity with tick-loop behavior)",
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("multi-task VL bind journals lane.tasks_serialized even without a rebind (serialization parity, #358)", async () => {
	const projectRoot = await initGitRepo("vl-bind-multi-");
	try {
		const state = {
			batchId: BATCH_ID,
			lanes: [{ laneNumber: 1, laneId: "lane-1", taskIds: ["TP-101", "TP-102"] }],
			tasks: [
				{ taskId: "TP-101", laneNumber: 1, status: "pending" },
				{ taskId: "TP-102", laneNumber: 1, status: "pending" },
			],
		};

		const result = applyVlSlotLaneBinding({
			state,
			taskIds: ["TP-101", "TP-102"],
			slot: 1,
			projectRoot,
			batchId: BATCH_ID,
			waveIndex: 0,
		});

		assert.deepEqual(result.changed, [], "plan layout matching the slot is not a rebind");
		const bind = readJournalEvents(projectRoot, BATCH_ID).find(
			(event) => event.type === "lane.tasks_serialized",
		);
		assert.ok(bind, "multi-task VL serialization must stay journaled (rebind or not)");
		assert.deepEqual(bind.payload?.taskIds, ["TP-101", "TP-102"]);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("rebuild reconstructs the runtime VL→slot binding after dispatch rebinds a plan-time lane (#358)", () => {
	const seed = threeLaneSeed();
	// Dispatch bound the VL [TP-102] (plan-time lane 2) to physical slot 1:
	// journal carries the bind even though the legacy producer's task.started
	// omits laneNumber.
	const events = [
		{ type: "batch.started", batchId: BATCH_ID, payload: { baseBranch: "main" } },
		...TASK_IDS.map((_, index) => ({
			type: "lane.provisioned",
			batchId: BATCH_ID,
			payload: { laneNumber: index + 1, laneId: `lane-${index + 1}` },
		})),
		{
			type: "lane.tasks_serialized",
			batchId: BATCH_ID,
			payload: { laneNumber: 1, laneId: "lane-1", waveIndex: 0, taskIds: ["TP-102"] },
		},
		{ type: "task.started", taskId: "TP-102", payload: { taskId: "TP-102" } },
		{
			type: "lane.committed",
			taskId: "TP-102",
			payload: { laneNumber: 1, commitSha: "bindsha1" },
		},
		{ type: "task.completed", taskId: "TP-102", payload: { endedAt: 1000 } },
	];

	const rebuilt = rebuildBatchStateFromJournal(seed, events);
	assert.equal(
		rebuilt.tasks.find((task) => task.taskId === "TP-102").laneNumber,
		1,
		"rebuild must reconstruct the physical slot, not the provisional plan-time lane",
	);
	assert.ok(
		rebuilt.lanes.find((lane) => lane.laneNumber === 1).taskIds.includes("TP-102"),
		"slot lane's rebuilt queue must include the rebound task",
	);
});

test("journal-only rebuild reconstructs the bound slot from the bind event before any task.started (#358)", () => {
	const events = [
		{ type: "batch.started", batchId: BATCH_ID, payload: { baseBranch: "main" } },
		{
			type: "lane.tasks_serialized",
			batchId: BATCH_ID,
			payload: { laneNumber: 2, laneId: "lane-2", waveIndex: 0, taskIds: ["TP-103"] },
		},
	];

	const rebuilt = rebuildBatchStateFromJournal(null, events);
	assert.equal(
		rebuilt.tasks.find((task) => task.taskId === "TP-103").laneNumber,
		2,
		"the bind event alone must carry the runtime binding into rebuild",
	);
	assert.deepEqual(
		rebuilt.lanes.find((lane) => lane.laneNumber === 2)?.taskIds,
		["TP-103"],
	);
});
