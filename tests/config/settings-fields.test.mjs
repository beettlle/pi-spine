import assert from "node:assert/strict";
import test from "node:test";

import {
	listEditableFields,
	parseSettingPath,
	SETTINGS_FIELDS,
	validateSettingValue,
} from "../../src/config/settings-fields.mjs";

const EXPECTED_PATHS = [
	"agents.activeProfile",
	"agents.quotaFallbackProfile",
	"agents.reviewer.code.model",
	"agents.reviewer.code.thinking",
	"agents.reviewer.final.model",
	"agents.reviewer.final.thinking",
	"agents.reviewer.loadUserExtensions",
	"agents.reviewer.model",
	"agents.reviewer.plan.model",
	"agents.reviewer.plan.thinking",
	"agents.reviewer.thinking",
	"agents.reviewerProfile",
	"agents.supervisor.autoNudge",
	"agents.supervisor.enabled",
	"agents.supervisor.model",
	"agents.supervisor.pollIntervalMs",
	"agents.worker.model",
	"agents.worker.thinking",
	"contract.enforceFileScope",
	"contract.reviewPolicy",
	"contract.reviewTimeoutMs",
	"contract.testCommandMaxLength",
	"contract.testTimeoutMs",
	"dashboard.port",
	"gates.requireBeforeIntegrate",
	"lanes.autoIntegrateBetweenWaves",
	"lanes.laneCommitKeepPaths",
	"lanes.maxParallel",
	"lanes.workerBackend",
	"review.maxCodeReviewAttempts",
	"review.maxPlanReviewAttempts",
	"waveStrategy",
	"waves.heavyVerifyPatterns",
	"waves.honorSoftEdges",
	"waves.maxReviewLevel2",
	"waves.maxTasks",
	"waves.maxWeight",
	"waves.mode",
	"waves.reviewLevel2MaxPartners",
];

test("SETTINGS_FIELDS lists editable paths including reviewer per-type pins", () => {
	assert.ok(SETTINGS_FIELDS.length >= 5);
	const paths = SETTINGS_FIELDS.map((f) => f.path);
	assert.deepEqual(paths.sort(), EXPECTED_PATHS.sort());
	assert.ok(paths.includes("contract.reviewTimeoutMs"));
	assert.ok(paths.includes("contract.reviewPolicy"));
});

test("agents.reviewer.loadUserExtensions is a registered boolean setting (SP-819)", () => {
	const field = SETTINGS_FIELDS.find((f) => f.path === "agents.reviewer.loadUserExtensions");
	assert.ok(field, "expected agents.reviewer.loadUserExtensions in SETTINGS_FIELDS");
	assert.equal(field.type, "boolean");
	assert.equal(field.label, "Reviewer loads user pi extensions");

	for (const [raw, expected] of [
		[true, true],
		[false, false],
		["true", true],
		["false", false],
		["yes", true],
		["no", false],
	]) {
		const result = validateSettingValue("agents.reviewer.loadUserExtensions", raw);
		assert.equal(result.ok, true, String(raw));
		if (result.ok) assert.equal(result.normalizedValue, expected);
	}

	const invalid = validateSettingValue("agents.reviewer.loadUserExtensions", "maybe");
	assert.equal(invalid.ok, false);
});

test("contract.enforceFileScope is a registered warn/fail enum setting (SP-953)", () => {
	const field = SETTINGS_FIELDS.find((f) => f.path === "contract.enforceFileScope");
	assert.ok(field, "expected contract.enforceFileScope in SETTINGS_FIELDS");
	assert.equal(field.type, "enum");
	assert.deepEqual(field.enum, ["warn", "fail"]);

	for (const [raw, expected] of [
		["warn", "warn"],
		["fail", "fail"],
		["WARN", "warn"],
	]) {
		const result = validateSettingValue("contract.enforceFileScope", raw);
		assert.equal(result.ok, true, String(raw));
		if (result.ok) assert.equal(result.normalizedValue, expected);
	}

	for (const invalid of ["enforce", "off", "", "   ", null]) {
		const result = validateSettingValue("contract.enforceFileScope", invalid);
		assert.equal(result.ok, false, String(invalid));
	}
});

test("listEditableFields returns shallow copies", () => {
	const listed = listEditableFields();
	assert.equal(listed.length, SETTINGS_FIELDS.length);
	listed[0].label = "mutated";
	assert.notEqual(SETTINGS_FIELDS[0].label, "mutated");
});

test("parseSettingPath rejects unknown path", () => {
	const result = parseSettingPath("lanes.unknown");
	assert.equal(result.ok, false);
	if (!result.ok) {
		assert.match(result.error, /Unknown setting path/);
	}
});

test("parseSettingPath accepts registered path", () => {
	const result = parseSettingPath("lanes.maxParallel");
	assert.equal(result.ok, true);
	if (result.ok) {
		assert.equal(result.path, "lanes.maxParallel");
		assert.equal(result.field.type, "number");
	}
});

test("lanes.maxParallel accepts valid integer and coerces string", () => {
	for (const value of [3, "4"]) {
		const result = validateSettingValue("lanes.maxParallel", value);
		assert.equal(result.ok, true, String(value));
		if (result.ok) {
			assert.equal(result.normalizedValue, typeof value === "string" ? 4 : 3);
		}
	}
});

test("lanes.maxParallel rejects below min and above max", () => {
	const low = validateSettingValue("lanes.maxParallel", 0);
	assert.equal(low.ok, false);
	if (!low.ok) assert.match(low.error, />= 1/);

	const high = validateSettingValue("lanes.maxParallel", 33);
	assert.equal(high.ok, false);
	if (!high.ok) assert.match(high.error, /<= 32/);

	const badType = validateSettingValue("lanes.maxParallel", "abc");
	assert.equal(badType.ok, false);
});

test("gates.requireBeforeIntegrate accepts booleans and CLI strings", () => {
	for (const [raw, expected] of [
		[true, true],
		[false, false],
		["true", true],
		["0", false],
		["no", false],
	]) {
		const result = validateSettingValue("gates.requireBeforeIntegrate", raw);
		assert.equal(result.ok, true, String(raw));
		if (result.ok) assert.equal(result.normalizedValue, expected);
	}

	const invalid = validateSettingValue("gates.requireBeforeIntegrate", "maybe");
	assert.equal(invalid.ok, false);
});

test("agents.worker.model accepts inherit and optional empty", () => {
	const inherit = validateSettingValue("agents.worker.model", "inherit");
	assert.equal(inherit.ok, true);
	if (inherit.ok) assert.equal(inherit.normalizedValue, "inherit");

	const empty = validateSettingValue("agents.worker.model", "");
	assert.equal(empty.ok, true);
	if (empty.ok) assert.equal(empty.normalizedValue, "");
});

test("agents.worker.thinking accepts enum values case-insensitively", () => {
	const result = validateSettingValue("agents.worker.thinking", "HIGH");
	assert.equal(result.ok, true);
	if (result.ok) assert.equal(result.normalizedValue, "high");

	const invalid = validateSettingValue("agents.worker.thinking", "turbo");
	assert.equal(invalid.ok, false);
	if (!invalid.ok) assert.match(invalid.error, /off, low, medium, high/);
});

test("agents.reviewer.model accepts inherit and optional empty", () => {
	const inherit = validateSettingValue("agents.reviewer.model", "inherit");
	assert.equal(inherit.ok, true);
	if (inherit.ok) assert.equal(inherit.normalizedValue, "inherit");

	const empty = validateSettingValue("agents.reviewer.model", "");
	assert.equal(empty.ok, true);
	if (empty.ok) assert.equal(empty.normalizedValue, "");
});

test("agents.reviewer.thinking accepts inherit and enum values", () => {
	const inherit = validateSettingValue("agents.reviewer.thinking", "inherit");
	assert.equal(inherit.ok, true);
	if (inherit.ok) assert.equal(inherit.normalizedValue, "inherit");

	const high = validateSettingValue("agents.reviewer.thinking", "HIGH");
	assert.equal(high.ok, true);
	if (high.ok) assert.equal(high.normalizedValue, "high");
});

test("agents.reviewer.plan.model accepts per-type override values", () => {
	const result = validateSettingValue(
		"agents.reviewer.plan.model",
		"google/gemini-flash-latest",
	);
	assert.equal(result.ok, true);
	if (result.ok) {
		assert.equal(result.normalizedValue, "google/gemini-flash-latest");
	}
});

test("agents.reviewer.code.thinking accepts per-type inherit", () => {
	const result = validateSettingValue("agents.reviewer.code.thinking", "inherit");
	assert.equal(result.ok, true);
	if (result.ok) assert.equal(result.normalizedValue, "inherit");
});

test("dashboard.port accepts valid port range", () => {
	const ok = validateSettingValue("dashboard.port", "8109");
	assert.equal(ok.ok, true);
	if (ok.ok) assert.equal(ok.normalizedValue, 8109);

	const low = validateSettingValue("dashboard.port", 80);
	assert.equal(low.ok, false);
	if (!low.ok) assert.match(low.error, />= 1024/);

	const high = validateSettingValue("dashboard.port", 70000);
	assert.equal(high.ok, false);
	if (!high.ok) assert.match(high.error, /<= 65535/);
});

test("lanes.workerBackend accepts registered enum values", () => {
	for (const value of ["subprocess", "agentSession"]) {
		const result = validateSettingValue("lanes.workerBackend", value);
		assert.equal(result.ok, true, value);
		if (result.ok) assert.equal(result.normalizedValue, value);
	}
	const invalid = validateSettingValue("lanes.workerBackend", "agentsession");
	assert.equal(invalid.ok, false);
});

test("review per-phase attempt caps accept integers within range (SP-725)", () => {
	for (const field of ["review.maxCodeReviewAttempts", "review.maxPlanReviewAttempts"]) {
		const coerced = validateSettingValue(field, "2");
		assert.equal(coerced.ok, true, field);
		if (coerced.ok) assert.equal(coerced.normalizedValue, 2);

		const low = validateSettingValue(field, 0);
		assert.equal(low.ok, false, field);
		if (!low.ok) assert.match(low.error, />= 1/);

		const high = validateSettingValue(field, 11);
		assert.equal(high.ok, false, field);
		if (!high.ok) assert.match(high.error, /<= 10/);
	}
});

test("waves.maxReviewLevel2 accepts integers >= 1 and rejects the rest (SP-980)", () => {
	const field = SETTINGS_FIELDS.find((f) => f.path === "waves.maxReviewLevel2");
	assert.ok(field, "expected waves.maxReviewLevel2 in SETTINGS_FIELDS");
	assert.equal(field.type, "number");
	assert.equal(field.min, 1);

	for (const [raw, expected] of [
		[1, 1],
		["2", 2],
		[64, 64],
	]) {
		const result = validateSettingValue("waves.maxReviewLevel2", raw);
		assert.equal(result.ok, true, String(raw));
		if (result.ok) assert.equal(result.normalizedValue, expected);
	}

	for (const invalid of [0, "0", -1, 1.5, "abc", 65]) {
		const result = validateSettingValue("waves.maxReviewLevel2", invalid);
		assert.equal(result.ok, false, String(invalid));
	}
	assert.match(validateSettingValue("waves.maxReviewLevel2", 0).error, />= 1/);
	assert.match(validateSettingValue("waves.maxReviewLevel2", 65).error, /<= 64/);
	assert.match(validateSettingValue("waves.maxReviewLevel2", 1.5).error, /Expected an integer/);
});

test("waves.reviewLevel2MaxPartners accepts integers >= 0 and rejects the rest (SP-980)", () => {
	const field = SETTINGS_FIELDS.find((f) => f.path === "waves.reviewLevel2MaxPartners");
	assert.ok(field, "expected waves.reviewLevel2MaxPartners in SETTINGS_FIELDS");
	assert.equal(field.type, "number");
	assert.equal(field.min, 0);

	for (const [raw, expected] of [
		[0, 0],
		["1", 1],
		[64, 64],
	]) {
		const result = validateSettingValue("waves.reviewLevel2MaxPartners", raw);
		assert.equal(result.ok, true, String(raw));
		if (result.ok) assert.equal(result.normalizedValue, expected);
	}

	for (const invalid of [-1, "-1", 0.5, "abc", 65]) {
		const result = validateSettingValue("waves.reviewLevel2MaxPartners", invalid);
		assert.equal(result.ok, false, String(invalid));
	}
	assert.match(validateSettingValue("waves.reviewLevel2MaxPartners", -1).error, />= 0/);
	assert.match(validateSettingValue("waves.reviewLevel2MaxPartners", 65).error, /<= 64/);
	assert.match(validateSettingValue("waves.reviewLevel2MaxPartners", 0.5).error, /Expected an integer/);
});

test("validateSettingValue rejects unknown path", () => {
	const result = validateSettingValue("project.name", "x");
	assert.equal(result.ok, false);
	if (!result.ok) assert.match(result.error, /Unknown setting path/);
});

test("agents.activeProfile accepts a profile name string", () => {
	const result = validateSettingValue("agents.activeProfile", "hard");
	assert.equal(result.ok, true);
	if (result.ok) assert.equal(result.normalizedValue, "hard");
});

test("agents.activeProfile allows an empty value to clear the profile", () => {
	const result = validateSettingValue("agents.activeProfile", "");
	assert.equal(result.ok, true);
	if (result.ok) assert.equal(result.normalizedValue, "");
});

test("agents.quotaFallbackProfile accepts a profile name string (SP-805)", () => {
	const result = validateSettingValue("agents.quotaFallbackProfile", "allegretto");
	assert.equal(result.ok, true);
	if (result.ok) assert.equal(result.normalizedValue, "allegretto");
});

test("agents.quotaFallbackProfile allows an empty value to unset the fallback (SP-805)", () => {
	const result = validateSettingValue("agents.quotaFallbackProfile", "");
	assert.equal(result.ok, true);
	if (result.ok) assert.equal(result.normalizedValue, "");
});

test("agents.reviewerProfile accepts a profile name and an empty value (SP-832)", () => {
	assert.equal(validateSettingValue("agents.reviewerProfile", "claude").ok, true);
	assert.equal(validateSettingValue("agents.reviewerProfile", "").ok, true);
});

test("contract.reviewTimeoutMs accepts in-bounds integers and rejects the rest (SP-845)", () => {
	assert.equal(validateSettingValue("contract.reviewTimeoutMs", "1200000").ok, true);
	assert.equal(validateSettingValue("contract.reviewTimeoutMs", 1000).ok, true);
	assert.equal(validateSettingValue("contract.reviewTimeoutMs", 0).ok, false);
	assert.equal(validateSettingValue("contract.reviewTimeoutMs", 999).ok, false);
	assert.equal(validateSettingValue("contract.reviewTimeoutMs", 4 * 60 * 60 * 1000 + 1).ok, false);
	assert.equal(validateSettingValue("contract.reviewTimeoutMs", "soon").ok, false);
});

test("contract.reviewPolicy accepts blocking/advisory only (SP-845)", () => {
	for (const value of ["blocking", "advisory"]) {
		assert.equal(validateSettingValue("contract.reviewPolicy", value).ok, true, value);
	}
	assert.equal(validateSettingValue("contract.reviewPolicy", "off").ok, false);
	assert.equal(validateSettingValue("contract.reviewPolicy", "").ok, false);
});
