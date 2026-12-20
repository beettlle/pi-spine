import assert from "node:assert/strict";
import test from "node:test";

import { assignLanesToWaves } from "../../src/planner/waves.mjs";
import { fileScopesOverlap } from "../../src/planner/file-scope.mjs";

/**
 * Completion-criterion sweep (SP-970): no two distinct virtual lanes that land
 * in the same tick may hold overlapping file scopes. Matrix subtask entries are
 * created by assignLanesToWaves itself, so tasksById already knows their scopes.
 * Pairs of matrix rows sharing one parent are exempt — same-parent rows are
 * allowed to run in parallel by design and never count as overlapping.
 *
 * @param {ReturnType<typeof assignLanesToWaves>[number]} plannedWave
 * @param {Record<string, { fileScope?: string[], parentTaskId?: string }>} tasksById
 */
function assertNoOverlappingLanesShareTick(plannedWave, tasksById) {
	const sameParent = (aId, bId) => {
		const a = tasksById[aId];
		const b = tasksById[bId];
		return Boolean(a?.parentTaskId) && a.parentTaskId === b?.parentTaskId;
	};

	for (const tick of plannedWave.ticks) {
		const lanes = tick.lanes.filter((ids) => ids.length > 0);
		for (let i = 0; i < lanes.length; i++) {
			for (let j = i + 1; j < lanes.length; j++) {
				for (const aId of lanes[i]) {
					for (const bId of lanes[j]) {
						if (sameParent(aId, bId)) continue;
						const aScope = tasksById[aId]?.fileScope ?? [];
						const bScope = tasksById[bId]?.fileScope ?? [];
						assert.ok(
							!fileScopesOverlap(aScope, bScope),
							`lanes sharing tick ${tick.index} overlap: ${aId} ↔ ${bId}`,
						);
					}
				}
			}
		}
	}
}

test("a task overlapping two disjoint lanes merges them into one virtual lane", () => {
	const waves = [["A", "B", "C"]];
	const tasksById = {
		A: { fileScope: ["a/**"] },
		B: { fileScope: ["b/**"] },
		C: { fileScope: ["a/x.mjs", "b/y.mjs"] },
	};

	const planned = assignLanesToWaves({ waves, tasksById, maxParallel: 2, queueExcess: true });

	assert.equal(planned.length, 1);
	const wave = planned[0];
	assert.equal(wave.virtualLaneCount, 1);
	assert.deepEqual(wave.taskIds, ["A", "B", "C"]);
	// A, B, C all serialized onto the single surviving lane (order preserved).
	assert.deepEqual(wave.ticks[0].lanes[0], ["A", "B", "C"]);
	for (const taskId of ["A", "B", "C"]) {
		const assignment = wave.laneAssignments[taskId];
		assert.equal(assignment.virtualLane, 0, `${taskId} virtualLane`);
		assert.equal(assignment.tick, 0, `${taskId} tick`);
		assert.equal(assignment.laneInTick, 0, `${taskId} laneInTick`);
	}
	assertNoOverlappingLanesShareTick(wave, tasksById);
});

test("a task overlapping three disjoint lanes collapses them into a single lane", () => {
	const waves = [["A", "B", "C", "D"]];
	const tasksById = {
		A: { fileScope: ["a/**"] },
		B: { fileScope: ["b/**"] },
		C: { fileScope: ["c/**"] },
		D: { fileScope: ["a/x.mjs", "b/y.mjs", "c/z.mjs"] },
	};

	const planned = assignLanesToWaves({ waves, tasksById, maxParallel: 2, queueExcess: true });

	const wave = planned[0];
	assert.equal(wave.virtualLaneCount, 1);
	assert.deepEqual(wave.ticks[0].lanes[0], ["A", "B", "C", "D"]);
	assert.deepEqual(
		Object.fromEntries(
			Object.entries(wave.laneAssignments).map(([taskId, assignment]) => [taskId, assignment.virtualLane]),
		),
		{ A: 0, B: 0, C: 0, D: 0 },
	);
	assertNoOverlappingLanesShareTick(wave, tasksById);
});

test("surviving lanes are renumbered densely after a merge and tick packing uses the remapped indices", () => {
	const waves = [["A", "B", "C", "D"]];
	const tasksById = {
		A: { fileScope: ["a/**"] },
		B: { fileScope: ["b/**"] },
		C: { fileScope: ["c/**"] },
		D: { fileScope: ["a/x.mjs", "b/y.mjs"] },
	};

	const planned = assignLanesToWaves({ waves, tasksById, maxParallel: 2, queueExcess: true });

	const wave = planned[0];
	// A+B+D merge into lane 0; C shifts from lane 2 down to lane 1.
	assert.equal(wave.virtualLaneCount, 2);
	assert.equal(wave.laneAssignments.A.virtualLane, 0);
	assert.equal(wave.laneAssignments.B.virtualLane, 0);
	assert.equal(wave.laneAssignments.D.virtualLane, 0);
	assert.equal(wave.laneAssignments.C.virtualLane, 1);
	assert.equal(wave.laneAssignments.C.tick, 0);
	assert.equal(wave.laneAssignments.C.laneInTick, 1);
	assert.deepEqual(wave.ticks[0].lanes[0], ["A", "B", "D"]);
	assert.deepEqual(wave.ticks[0].lanes[1], ["C"]);
	assertNoOverlappingLanesShareTick(wave, tasksById);
});

test("matrix rows of one parent still get separate lanes and a disjoint task stays on its own lane", () => {
	const waves = [["SP-M", "SP-D"]];
	const tasksById = {
		"SP-M": {
			taskId: "SP-M",
			fileScope: ["src/m/**"],
			matrix: [{ run_id: "a" }, { run_id: "b" }],
			matrixColumns: ["run_id"],
		},
		"SP-D": { taskId: "SP-D", fileScope: ["src/d/**"] },
	};

	const planned = assignLanesToWaves({ waves, tasksById, maxParallel: 3, queueExcess: true });

	const wave = planned[0];
	assert.deepEqual(wave.taskIds, ["SP-M[a]", "SP-M[b]", "SP-D"]);
	assert.equal(wave.virtualLaneCount, 3);
	// Same-parent rows never count as overlapping: each row keeps its own lane.
	assert.notEqual(
		wave.laneAssignments["SP-M[a]"].virtualLane,
		wave.laneAssignments["SP-M[b]"].virtualLane,
	);
	// The disjoint task stays on its own lane.
	assert.notEqual(wave.laneAssignments["SP-D"].virtualLane, wave.laneAssignments["SP-M[a]"].virtualLane);
	assert.notEqual(wave.laneAssignments["SP-D"].virtualLane, wave.laneAssignments["SP-M[b]"].virtualLane);
	assertNoOverlappingLanesShareTick(wave, tasksById);
});

test("a non-matrix task overlapping both matrix row lanes merges them into its lane", () => {
	const waves = [["SP-M", "SP-X"]];
	const tasksById = {
		"SP-M": {
			taskId: "SP-M",
			fileScope: ["src/m/**"],
			matrix: [{ run_id: "a" }, { run_id: "b" }],
			matrixColumns: ["run_id"],
		},
		"SP-X": { taskId: "SP-X", fileScope: ["src/m/edge.mjs"] },
	};

	const planned = assignLanesToWaves({ waves, tasksById, maxParallel: 4, queueExcess: true });

	const wave = planned[0];
	// SP-X overlaps both row lanes, so the rows merge with it instead of
	// leaving an overlapping lane in another slot of the same tick.
	assert.equal(wave.virtualLaneCount, 1);
	assert.deepEqual(wave.ticks[0].lanes[0], ["SP-M[a]", "SP-M[b]", "SP-X"]);
	assertNoOverlappingLanesShareTick(wave, tasksById);
});
