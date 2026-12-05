import assert from "node:assert/strict";
import test from "node:test";

import { LANES_DEFAULTS } from "../../src/config/defaults.mjs";
import { FILE_SCOPE_MODES, resolveFileScopeMode } from "../../src/config/file-scope-mode.mjs";
import { applyConfigDefaults } from "../../src/config/merge-defaults.mjs";
import { validateLanesFileScopeModeConfig } from "../../src/config/spine-config-schema.mjs";

// --- defaults (SP-906 / #399) ---

test("FILE_SCOPE_MODES exposes exactly strict and advisory", () => {
	assert.deepEqual(FILE_SCOPE_MODES, ["strict", "advisory"]);
});

test("LANES_DEFAULTS pins fileScopeMode to strict", () => {
	assert.equal(LANES_DEFAULTS.fileScopeMode, "strict");
});

test("applyConfigDefaults fills lanes.fileScopeMode=strict when the section is missing", () => {
	const config = {};
	applyConfigDefaults(config);
	assert.equal(config.lanes.fileScopeMode, "strict");
});

test("applyConfigDefaults preserves an explicit fileScopeMode", () => {
	const config = { lanes: { fileScopeMode: "advisory" } };
	applyConfigDefaults(config);
	assert.equal(config.lanes.fileScopeMode, "advisory");
});

// --- resolveFileScopeMode: absent resolves to strict (fail-safe default) ---

test("absent fileScopeMode resolves to strict", () => {
	assert.equal(resolveFileScopeMode(undefined), "strict");
	assert.equal(resolveFileScopeMode(null), "strict");
	assert.equal(resolveFileScopeMode({}), "strict");
	assert.equal(resolveFileScopeMode({ lanes: {} }), "strict");
});

test("null fileScopeMode resolves to strict", () => {
	assert.equal(resolveFileScopeMode({ lanes: { fileScopeMode: null } }), "strict");
});

// --- resolveFileScopeMode: accepted values ---

test("strict resolves to strict", () => {
	assert.equal(resolveFileScopeMode({ lanes: { fileScopeMode: "strict" } }), "strict");
});

test("advisory resolves to advisory", () => {
	assert.equal(resolveFileScopeMode({ lanes: { fileScopeMode: "advisory" } }), "advisory");
});

// --- resolveFileScopeMode: invalid values fail closed ---

test('"Advisory" is rejected (case-sensitive, no fallback)', () => {
	assert.throws(() => resolveFileScopeMode({ lanes: { fileScopeMode: "Advisory" } }), /lanes\.fileScopeMode/);
});

test('empty string is rejected', () => {
	assert.throws(() => resolveFileScopeMode({ lanes: { fileScopeMode: "" } }), /lanes\.fileScopeMode/);
});

test("123 is rejected", () => {
	assert.throws(() => resolveFileScopeMode({ lanes: { fileScopeMode: 123 } }), /lanes\.fileScopeMode/);
});

test('near-miss values like trailing whitespace are rejected', () => {
	assert.throws(() => resolveFileScopeMode({ lanes: { fileScopeMode: "advisory " } }), /lanes\.fileScopeMode/);
});

// --- validateLanesFileScopeModeConfig: schema validation ---

test("validator accepts absent lanes.fileScopeMode", () => {
	assert.equal(validateLanesFileScopeModeConfig({}), null);
	assert.equal(validateLanesFileScopeModeConfig({ lanes: null }), null);
	assert.equal(validateLanesFileScopeModeConfig({ lanes: {} }), null);
	assert.equal(validateLanesFileScopeModeConfig({ lanes: { fileScopeMode: undefined } }), null);
});

test('validator accepts "strict" and "advisory"', () => {
	assert.equal(validateLanesFileScopeModeConfig({ lanes: { fileScopeMode: "strict" } }), null);
	assert.equal(validateLanesFileScopeModeConfig({ lanes: { fileScopeMode: "advisory" } }), null);
});

test('validator rejects "Advisory" with a path-specific error', () => {
	const error = validateLanesFileScopeModeConfig({ lanes: { fileScopeMode: "Advisory" } });
	assert.ok(error);
	assert.equal(error.code, "CONFIG_LANES_INVALID");
	assert.match(error.message, /lanes\.fileScopeMode/);
});

test('validator rejects "" with a path-specific error', () => {
	const error = validateLanesFileScopeModeConfig({ lanes: { fileScopeMode: "" } });
	assert.ok(error);
	assert.equal(error.code, "CONFIG_LANES_INVALID");
	assert.match(error.message, /lanes\.fileScopeMode/);
});

test("validator rejects 123 with a path-specific error", () => {
	const error = validateLanesFileScopeModeConfig({ lanes: { fileScopeMode: 123 } });
	assert.ok(error);
	assert.equal(error.code, "CONFIG_LANES_INVALID");
	assert.match(error.message, /lanes\.fileScopeMode/);
});
