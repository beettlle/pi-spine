import assert from "node:assert/strict";
import test from "node:test";
import { findFileCoverageFailures } from "../../scripts/coverage-parse.mjs";
import {
	BRANCH_COVERAGE_THRESHOLD,
	COVERAGE_THRESHOLD,
	FILE_COVERAGE_THRESHOLDS,
	FILE_COVERAGE_VERIFY_TESTS,
} from "../../scripts/coverage-policy.mjs";

const RECOVERY_FILE_FLOORS = Object.freeze({
	"src/batch/integrate.mjs": 77,
	"src/batch/integrate-worktree.mjs": 85,
	"src/batch/resume.mjs": 78,
	"src/batch/resume-multi-lanes.mjs": 55,
	"src/cli/sync-base.mjs": 52,
	// SP-844 deleted lane-dirty-check-commit.mjs and consolidated its logic here.
	"src/batch/lane-dirty-check.mjs": 95,
});

function coverageTable(overrides = {}) {
	return Object.entries({ ...FILE_COVERAGE_THRESHOLDS, ...overrides })
		.map(
			([filePath, linePct]) =>
				`ℹ ${filePath} | ${Number(linePct).toFixed(2)} | 80.00 | 100.00 |`,
		)
		.join("\n");
}

test("coverage policy defines floors just below the measured recovery-module rows", () => {
	for (const [filePath, required] of Object.entries(RECOVERY_FILE_FLOORS)) {
		assert.equal(FILE_COVERAGE_THRESHOLDS[filePath], required, filePath);
	}
});

test("coverage policy preserves aggregate gates and the slash-commands floor", () => {
	assert.equal(COVERAGE_THRESHOLD, 77);
	assert.equal(BRANCH_COVERAGE_THRESHOLD, 75);
	assert.equal(FILE_COVERAGE_THRESHOLDS["extensions/spine/slash-commands.ts"], 70);
});

test("resume.mjs has owning suites for V8 isolation re-verify", () => {
	const verifyGlobs = FILE_COVERAGE_VERIFY_TESTS["src/batch/resume.mjs"];
	assert.ok(Array.isArray(verifyGlobs) && verifyGlobs.length > 0);
	assert.ok(verifyGlobs.includes("tests/batch/resume*.test.mjs"));
});

test("findFileCoverageFailures accepts recovery rows at their floors", () => {
	assert.deepEqual(findFileCoverageFailures(coverageTable(), FILE_COVERAGE_THRESHOLDS), []);
});

test("findFileCoverageFailures reports every below-floor recovery row without the full suite", () => {
	const overrides = Object.fromEntries(
		Object.entries(RECOVERY_FILE_FLOORS).map(([filePath, required]) => [
			filePath,
			(required - 0.01).toFixed(2),
		]),
	);
	const expected = Object.entries(RECOVERY_FILE_FLOORS).map(([filePath, required]) => ({
		path: filePath,
		actual: Number.parseFloat(overrides[filePath]),
		required,
	}));

	assert.deepEqual(
		findFileCoverageFailures(coverageTable(overrides), RECOVERY_FILE_FLOORS),
		expected,
	);
});

test("findFileCoverageFailures fails closed when a recovery row is missing", () => {
	assert.deepEqual(
		findFileCoverageFailures("no coverage table in this output", {
			"src/batch/resume-multi-lanes.mjs": 55,
		}),
		[{ path: "src/batch/resume-multi-lanes.mjs", actual: null, required: 55 }],
	);
});
