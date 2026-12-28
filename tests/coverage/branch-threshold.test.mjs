import assert from "node:assert/strict";
import test from "node:test";
import {
	checkAggregateBranchCoverage,
	parseAggregateBranchCoverage,
} from "../../scripts/coverage-parse.mjs";
import {
	BRANCH_COVERAGE_THRESHOLD,
	COVERAGE_THRESHOLD,
	FILE_COVERAGE_THRESHOLDS,
} from "../../scripts/coverage-policy.mjs";

test("parseAggregateBranchCoverage reads the branch column from a coverage table", () => {
	const output = "ℹ all files                             |  91.95 |    79.70 |   95.38 |";

	assert.equal(parseAggregateBranchCoverage(output), 79.7);
});

test("parseAggregateBranchCoverage reads the summary fallback", () => {
	const output = "Branch coverage (in-scope): 76.25% (threshold: 75%)";

	assert.equal(parseAggregateBranchCoverage(output), 76.25);
});

test("parseAggregateBranchCoverage returns null when the branch column is absent", () => {
	assert.equal(parseAggregateBranchCoverage("no coverage table in this output"), null);
});

test("checkAggregateBranchCoverage reports a threshold failure", () => {
	const output = "all files | 91.95 | 74.99 | 95.38 |";

	assert.deepEqual(checkAggregateBranchCoverage(output, BRANCH_COVERAGE_THRESHOLD), {
		actual: 74.99,
		required: 75,
		ok: false,
	});
});

test("checkAggregateBranchCoverage accepts coverage at or above the threshold", () => {
	assert.equal(
		checkAggregateBranchCoverage("all files | 91.95 | 75.00 | 95.38 |", 75).ok,
		true,
	);
	assert.equal(
		checkAggregateBranchCoverage("all files | 91.95 | 79.70 | 95.38 |", 75).ok,
		true,
	);
});

test("checkAggregateBranchCoverage fails closed when branch coverage is missing", () => {
	assert.deepEqual(checkAggregateBranchCoverage("all files | no numeric columns", 75), {
		actual: null,
		required: 75,
		ok: false,
	});
});

test("coverage policy preserves the line gate and slash-commands file floor", () => {
	assert.equal(COVERAGE_THRESHOLD, 77);
	assert.equal(BRANCH_COVERAGE_THRESHOLD, 75);
	assert.equal(FILE_COVERAGE_THRESHOLDS["extensions/spine/slash-commands.ts"], 70);
});
