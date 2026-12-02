import assert from "node:assert/strict";
import test from "node:test";
import { rebindTasksToLane } from "../../src/batch/engine-scope.mjs";
import { createInitialBatchState, validateBatchState } from "../../src/batch/state.mjs";

const BATCH_ID = "20261202T035719";

/**
 * Two lanes, one task each, planning-time assignment (SP-056 on lane 2).
 *
 * @returns {Record<string, any>}
 */
function twoLaneState() {
	return createInitialBatchState({
		batchId: BATCH_ID,
		baseBranch: "main",
		orchBranch: `orch/spine-${BATCH_ID}`,
		wavePlan: [["SP-055", "SP-056"]],
		tasks: [
			{ taskId: "SP-055", laneNumber: 1, status: "pending", taskFolder: "spine-tasks/SP-055", startedAt: null, endedAt: null, doneFileFound: false, exitReason: null },
			{ taskId: "SP-056", laneNumber: 2, status: "pending", taskFolder: "spine-tasks/SP-056", startedAt: null, endedAt: null, doneFileFound: false, exitReason: null },
		],
		lanes: [
			{ laneNumber: 1, laneId: "lane-1", worktreePath: "w/1", branch: "b1", taskIds: ["SP-055"], lastHeartbeatAt: null },
			{ laneNumber: 2, laneId: "lane-2", worktreePath: "w/2", branch: "b2", taskIds: ["SP-056"], lastHeartbeatAt: null },
		],
	});
}

test("rebindTasksToLane moves lane.taskIds with task.laneNumber (#397)", () => {
	const state = twoLaneState();

	const changed = rebindTasksToLane({ state, taskIds: ["SP-056"], laneNumber: 1 });

	assert.deepEqual(changed, ["SP-056"]);
	assert.equal(state.tasks.find((task) => task.taskId === "SP-056").laneNumber, 1);
	assert.deepEqual(state.lanes.find((lane) => lane.laneNumber === 1).taskIds, ["SP-055", "SP-056"]);
	assert.deepEqual(state.lanes.find((lane) => lane.laneNumber === 2).taskIds, []);
});

test("rebindTasksToLane leaves batch-state valid after a resume-style slot rebind (#397)", () => {
	const state = twoLaneState();

	rebindTasksToLane({ state, taskIds: ["SP-056"], laneNumber: 1 });

	assert.deepEqual(validateBatchState(state), { ok: true });
});

test("rebindTasksToLane is a no-op when the task already sits on the target lane", () => {
	const state = twoLaneState();

	const changed = rebindTasksToLane({ state, taskIds: ["SP-055"], laneNumber: 1 });

	assert.deepEqual(changed, []);
	assert.deepEqual(state.lanes.find((lane) => lane.laneNumber === 1).taskIds, ["SP-055"]);
	assert.deepEqual(validateBatchState(state), { ok: true });
});
