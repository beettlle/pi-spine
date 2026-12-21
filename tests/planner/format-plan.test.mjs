import assert from "node:assert/strict";
import test from "node:test";

import { formatPlanHuman } from "../../src/planner/format-plan.mjs";

test("formatPlanHuman shows serial lane as bullet list with titles", () => {
	const plan = {
		scope: { mode: "pending" },
		metadata: { tasksSelected: 3, tasksExcluded: 41 },
		laneConfig: { maxParallel: 3 },
		tasks: {
			"TP-044": { title: "Adoption fixture" },
			"TP-045": { title: "Coexistence guard" },
			"TP-046": { title: "Env overrides" },
		},
		waves: [
			{
				index: 1,
				taskIds: ["TP-044", "TP-045", "TP-046"],
				ticks: [{ index: 0, lanes: [["TP-044", "TP-045", "TP-046"], [], []] }],
			},
		],
	};

	const output = formatPlanHuman(plan);
	assert.match(output, /serial · 3 tasks \(overlapping file scope\)/);
	assert.match(output, /Lane 1 \(serial\):/);
	assert.match(output, /TP-044 — Adoption fixture/);
	assert.doesNotMatch(output, /Tick/);
});

test("formatPlanHuman shows parallel lanes and omits tick jargon", () => {
	const plan = {
		scope: { mode: "custom" },
		metadata: { tasksSelected: 2 },
		laneConfig: { maxParallel: 3 },
		tasks: {
			"TP-049": { title: "Runbook" },
			"TP-050": { title: "Spike" },
		},
		waves: [
			{
				index: 4,
				taskIds: ["TP-049", "TP-050"],
				ticks: [{ index: 0, lanes: [["TP-049"], ["TP-050"], []] }],
			},
		],
	};

	const output = formatPlanHuman(plan);
	assert.match(output, /2 tasks · 2 lanes in parallel/);
	assert.match(output, /Lane 1: TP-049 — Runbook/);
	assert.match(output, /Lane 2: TP-050 — Spike/);
	assert.doesNotMatch(output, /Tick/);
});

test("formatPlanHuman includes start hints for multi-wave plans", () => {
	const plan = {
		scope: { mode: "pending" },
		metadata: { tasksSelected: 2 },
		laneConfig: { maxParallel: 1 },
		tasks: {
			"TP-043": { title: "Install" },
			"TP-044": { title: "Fixture" },
		},
		waves: [
			{ index: 0, taskIds: ["TP-043"], ticks: [{ index: 0, lanes: [["TP-043"]] }] },
			{ index: 1, taskIds: ["TP-044"], ticks: [{ index: 0, lanes: [["TP-044"]] }] },
		],
	};

	const output = formatPlanHuman(plan);
	assert.match(output, /Start: spine batch start pending --wave 0/);
	assert.match(output, /Wave 1: spine batch start pending --wave 1/);
	assert.doesNotMatch(output, /Start: spine batch start TP-043/);
});

test("formatPlanHuman uses post-chunk indices and JSON retains chunk metadata", () => {
	const plan = {
		scope: { mode: "pending" },
		metadata: { tasksSelected: 6 },
		laneConfig: { maxParallel: 4 },
		tasks: {},
		waves: [
			{
				index: 0,
				sourceWaveIndex: 0,
				chunkIndex: 0,
				chunkCount: 2,
				taskIds: ["TP-001", "TP-002", "TP-003", "TP-004"],
				ticks: [],
			},
			{
				index: 1,
				sourceWaveIndex: 0,
				chunkIndex: 1,
				chunkCount: 2,
				taskIds: ["TP-005"],
				ticks: [],
			},
			{
				index: 2,
				sourceWaveIndex: 1,
				chunkIndex: 0,
				chunkCount: 1,
				taskIds: ["TP-006"],
				ticks: [],
			},
		],
	};

	const output = formatPlanHuman(plan);
	assert.match(output, /Wave 0 · 4 tasks/);
	assert.match(output, /Wave 1 · 1 task/);
	assert.match(output, /Wave 2 · 1 task/);
	assert.match(output, /Chunked from ready-set 0 · chunk 1 of 2/);
	assert.match(output, /Chunked from ready-set 0 · chunk 2 of 2/);
	assert.doesNotMatch(output, /Chunked from ready-set 1/);
	assert.match(output, /Wave 1: spine batch start pending --wave 1/);

	const jsonPlan = JSON.parse(JSON.stringify(plan));
	assert.deepEqual(jsonPlan.waves.map((wave) => wave.index), [0, 1, 2]);
	assert.deepEqual(
		jsonPlan.waves.map(({ sourceWaveIndex, chunkIndex, chunkCount }) => ({
			sourceWaveIndex,
			chunkIndex,
			chunkCount,
		})),
		[
			{ sourceWaveIndex: 0, chunkIndex: 0, chunkCount: 2 },
			{ sourceWaveIndex: 0, chunkIndex: 1, chunkCount: 2 },
			{ sourceWaveIndex: 1, chunkIndex: 0, chunkCount: 1 },
		],
	);
});

test("formatPlanHuman shows per-task weights and wave summary lines (SP-974)", () => {
	const plan = {
		scope: { mode: "custom" },
		metadata: { tasksSelected: 3 },
		laneConfig: { maxParallel: 2 },
		tasks: {
			"TP-060": { title: "Light", weight: 1 },
			"TP-061": { title: "Heavy", weight: 4 },
			"TP-062": { title: "Tail", weight: 2 },
		},
		waves: [
			{
				index: 0,
				taskIds: ["TP-060", "TP-061"],
				weight: 5,
				reviewLevel2Count: 1,
				profileCounts: { worker: 2 },
				chunkReason: "count",
				ticks: [{ index: 0, lanes: [["TP-060"], ["TP-061"]] }],
			},
			{
				index: 1,
				taskIds: ["TP-062"],
				weight: 2,
				reviewLevel2Count: 0,
				profileCounts: {},
				chunkReason: null,
				ticks: [{ index: 0, lanes: [["TP-062"]] }],
			},
		],
	};

	const output = formatPlanHuman(plan);
	assert.match(output, /TP-060 \(w1\) — Light/);
	assert.match(output, /TP-061 \(w4\) — Heavy/);
	assert.match(output, /weight 5 · L2 1 · profiles worker=2 · split: count/);
	assert.match(output, /weight 2 · L2 0$/m);
	assert.doesNotMatch(output, /split: null/);
	assert.doesNotMatch(output, /profiles $/m);
});
