// @ts-nocheck
import assert from "node:assert/strict";
import test from "node:test";

import { canStartMultiTaskBatch } from "../../src/batch/engine-scope.mjs";
import { resolveFileScopeMode } from "../../src/config/file-scope-mode.mjs";

// --- fixtures ---

const IMPLICIT_SCOPE = "all";
const EXPLICIT_SCOPE = "SP-901";

/** 2 tasks, one wave, one lane — the shape SP-913 admits in advisory mode. */
const singleLaneSingleWave = {
	waves: [{ virtualLaneCount: 1, taskIds: ["SP-901", "SP-902"] }],
};

/** 2 tasks, one wave, disjoint lanes — already ok in strict mode. */
const multiLaneSingleWave = {
	waves: [{ virtualLaneCount: 1, virtualLanes: [0, 1], taskIds: ["SP-901", "SP-902"] }],
};

/** 2 tasks across two waves — rejected in both modes. */
const multiWavePlan = {
	waves: [
		{ virtualLaneCount: 1, taskIds: ["SP-901"] },
		{ virtualLaneCount: 1, taskIds: ["SP-902"] },
	],
};

const singleTaskPlan = {
	waves: [{ virtualLaneCount: 1, taskIds: ["SP-901"] }],
};

const MODE_STRICT = { fileScopeMode: "strict" };
const MODE_ADVISORY = { fileScopeMode: "advisory" };

// --- strict mode is unchanged (default and explicit) ---

test("strict default rejects single-lane single-wave multi-task plan", () => {
	const result = canStartMultiTaskBatch(singleLaneSingleWave, IMPLICIT_SCOPE);
	assert.equal(result.ok, false);
	assert.equal(result.error, "multi_task_not_allowed");
});

test("explicit strict rejects single-lane single-wave multi-task plan", () => {
	const result = canStartMultiTaskBatch(singleLaneSingleWave, IMPLICIT_SCOPE, MODE_STRICT);
	assert.equal(result.ok, false);
	assert.equal(result.error, "multi_task_not_allowed");
});

test("strict keeps singleWave && multiLane admission", () => {
	const result = canStartMultiTaskBatch(multiLaneSingleWave, IMPLICIT_SCOPE, MODE_STRICT);
	assert.equal(result.ok, true);
	assert.deepEqual(result.taskIds, ["SP-901", "SP-902"]);
});

test("strict rejects multi-wave plan", () => {
	const result = canStartMultiTaskBatch(multiWavePlan, IMPLICIT_SCOPE, MODE_STRICT);
	assert.equal(result.ok, false);
	assert.equal(result.error, "multi_task_not_allowed");
});

// --- advisory mode admits single-wave single-lane (SP-913 / #399) ---

test("advisory admits single-lane single-wave multi-task plan", () => {
	const result = canStartMultiTaskBatch(singleLaneSingleWave, IMPLICIT_SCOPE, MODE_ADVISORY);
	assert.equal(result.ok, true);
	assert.deepEqual(result.taskIds, ["SP-901", "SP-902"]);
});

test("advisory admits multi-lane single-wave multi-task plan", () => {
	const result = canStartMultiTaskBatch(multiLaneSingleWave, IMPLICIT_SCOPE, MODE_ADVISORY);
	assert.equal(result.ok, true);
});

// --- multi-wave gating is not relaxed in either mode ---

test("advisory still rejects multi-wave plan", () => {
	const result = canStartMultiTaskBatch(multiWavePlan, IMPLICIT_SCOPE, MODE_ADVISORY);
	assert.equal(result.ok, false);
	assert.equal(result.error, "multi_task_not_allowed");
});

// --- explicit scope unchanged in both modes ---

test("explicit scope admits single-lane single-wave plan in strict mode", () => {
	const result = canStartMultiTaskBatch(singleLaneSingleWave, EXPLICIT_SCOPE, MODE_STRICT);
	assert.equal(result.ok, true);
	assert.deepEqual(result.taskIds, ["SP-901", "SP-902"]);
});

test("explicit scope admits single-lane single-wave plan in advisory mode", () => {
	const result = canStartMultiTaskBatch(singleLaneSingleWave, EXPLICIT_SCOPE, MODE_ADVISORY);
	assert.equal(result.ok, true);
	assert.deepEqual(result.taskIds, ["SP-901", "SP-902"]);
});

// --- unchanged behaviors ---

test("single-task plan is ok regardless of mode and scope", () => {
	for (const options of [undefined, MODE_STRICT, MODE_ADVISORY]) {
		const result = canStartMultiTaskBatch(singleTaskPlan, IMPLICIT_SCOPE, options);
		assert.equal(result.ok, true);
		assert.deepEqual(result.taskIds, ["SP-901"]);
	}
});

test("unknown fileScopeMode value fails closed to strict", () => {
	const result = canStartMultiTaskBatch(singleLaneSingleWave, IMPLICIT_SCOPE, {
		fileScopeMode: "bogus",
	});
	assert.equal(result.ok, false);
	assert.equal(result.error, "multi_task_not_allowed");
});

// --- engine call-site composition (SP-913 Step 2): gate consumes resolveFileScopeMode(config) ---

test("gate composed with resolveFileScopeMode matches engine call site", () => {
	const advisoryConfig = { lanes: { fileScopeMode: "advisory" } };
	const strictConfig = { lanes: { fileScopeMode: "strict" } };

	const admitted = canStartMultiTaskBatch(singleLaneSingleWave, IMPLICIT_SCOPE, {
		fileScopeMode: resolveFileScopeMode(advisoryConfig),
	});
	assert.equal(admitted.ok, true);

	const blocked = canStartMultiTaskBatch(singleLaneSingleWave, IMPLICIT_SCOPE, {
		fileScopeMode: resolveFileScopeMode(strictConfig),
	});
	assert.equal(blocked.ok, false);
	assert.equal(blocked.error, "multi_task_not_allowed");
});
