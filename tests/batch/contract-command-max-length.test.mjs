import assert from "node:assert/strict";
import test from "node:test";

import {
	CONTRACT_TEST_COMMAND_MAX_LENGTH_DEFAULT,
	CONTRACT_TEST_COMMAND_MAX_LENGTH_MAX,
	CONTRACT_TEST_COMMAND_MAX_LENGTH_MIN,
	validateContractConfig,
} from "../../src/config/contract.mjs";
import { parseSettingPath, validateSettingValue } from "../../src/config/settings-fields.mjs";
import { parseContract } from "../../src/tasks/packet/parse-prompt.mjs";
import { validatePrompt } from "../../src/tasks/packet/validate-prompt.mjs";

/**
 * Exact-length contract command with only scanner-safe characters
 * (letters, digits, spaces, dots, dashes, slashes — no metacharacters).
 *
 * @param {number} length
 * @returns {string}
 */
function buildLongCommand(length) {
	const prefix = "node --test tests/generated/";
	const suffix = ".test.mjs";
	const fill = Math.max(1, length - prefix.length - suffix.length);
	const command = prefix + "x".repeat(fill) + suffix;
	assert.equal(command.length, length);
	return command;
}

/**
 * Minimal valid packet whose Contract table holds one command row.
 *
 * @param {string} field Contract field name (testCommand | runCommand | reviewCommand)
 * @param {string} command Command value (backtick-wrapped like real packets)
 * @returns {string}
 */
function packetWithCommand(field, command) {
	return [
		"# Task: SP-999 — Command cap fixture",
		"",
		"**Size:** S",
		"**Type:** llm",
		"",
		"## Mission",
		"Fixture packet for the configurable command cap.",
		"",
		"## Dependencies",
		"- **None**",
		"",
		"## File Scope",
		"- `src/example.mjs`",
		"",
		"## Contract",
		"",
		"| Field | Value |",
		"|-------|-------|",
		`| ${field} | \`${command}\` |`,
		"",
		"## Steps",
		"",
		"### Step 0: Preflight",
		"- [ ] Check something",
		"",
		"### Step 1: Testing",
		"- [ ] Test something",
		"",
		"## Completion Criteria",
		"- [ ] Done",
		"",
		"## Do NOT",
		"- Nothing",
		"",
	].join("\n");
}

test("contract.testCommandMaxLength bounds keep 500 as the default (SP-999)", () => {
	assert.equal(CONTRACT_TEST_COMMAND_MAX_LENGTH_DEFAULT, 500);
	assert.ok(CONTRACT_TEST_COMMAND_MAX_LENGTH_MIN > 0);
	assert.ok(CONTRACT_TEST_COMMAND_MAX_LENGTH_MIN <= CONTRACT_TEST_COMMAND_MAX_LENGTH_DEFAULT);
	assert.ok(CONTRACT_TEST_COMMAND_MAX_LENGTH_DEFAULT < CONTRACT_TEST_COMMAND_MAX_LENGTH_MAX);
});

test("default parse still rejects a 501-character testCommand", () => {
	const command = buildLongCommand(501);
	const parsed = parseContract(packetWithCommand("testCommand", command));
	assert.deepEqual(parsed.errors, ["Contract testCommand exceeds 500 characters"]);
	assert.equal(parsed.testCommand, null);
});

test("omitted and null contract options keep the 500-character default", () => {
	const markdown = packetWithCommand("testCommand", buildLongCommand(501));
	for (const options of [undefined, {}, { contract: null }, { contract: {} }]) {
		const parsed = options === undefined ? parseContract(markdown) : parseContract(markdown, options);
		assert.deepEqual(parsed.errors, ["Contract testCommand exceeds 500 characters"], JSON.stringify(options));
	}
});

test("a raised limit accepts a command the default rejects", () => {
	const command = buildLongCommand(501);
	const markdown = packetWithCommand("testCommand", command);
	assert.deepEqual(parseContract(markdown, { contract: { testCommandMaxLength: 800 } }).errors, []);
	assert.equal(
		parseContract(markdown, { contract: { testCommandMaxLength: 800 } }).testCommand,
		command,
	);
	// The default boundary is inclusive: exactly 500 characters is accepted.
	const atLimit = parseContract(packetWithCommand("testCommand", buildLongCommand(500)), {
		contract: { testCommandMaxLength: 500 },
	});
	assert.deepEqual(atLimit.errors, []);
	assert.equal(atLimit.testCommand, buildLongCommand(500));
});

test("the same limit applies to runCommand and reviewCommand", () => {
	const command = buildLongCommand(501);
	for (const field of ["runCommand", "reviewCommand"]) {
		const markdown = packetWithCommand(field, command);
		const rejected = parseContract(markdown);
		assert.deepEqual(rejected.errors, [`Contract ${field} exceeds 500 characters`], field);
		assert.equal(rejected[field], null);

		const accepted = parseContract(markdown, { contract: { testCommandMaxLength: 800 } });
		assert.deepEqual(accepted.errors, [], field);
		assert.equal(accepted[field], command, field);
	}
});

test("an out-of-range configured value falls back to the 500-character default", () => {
	const markdown = packetWithCommand("testCommand", buildLongCommand(501));
	for (const testCommandMaxLength of [0, 99, 4001, 1.5, "800", Number.NaN]) {
		const parsed = parseContract(markdown, { contract: { testCommandMaxLength } });
		assert.deepEqual(
			parsed.errors,
			["Contract testCommand exceeds 500 characters"],
			String(testCommandMaxLength),
		);
	}
});

test("metacharacter rejection is unchanged by a raised limit", () => {
	const markdown = packetWithCommand("testCommand", "node --test one.mjs && echo done; node --test two.mjs");
	const parsed = parseContract(markdown, { contract: { testCommandMaxLength: 4000 } });
	assert.equal(parsed.errors.length, 1);
	assert.match(parsed.errors[0], /contains forbidden shell metacharacters: shell sequencing \(;\)/);
	assert.equal(parsed.testCommand, null);
});

test("validateContractConfig accepts in-range integers and unset values", () => {
	for (const testCommandMaxLength of [CONTRACT_TEST_COMMAND_MAX_LENGTH_MIN, 500, 800, CONTRACT_TEST_COMMAND_MAX_LENGTH_MAX]) {
		assert.equal(
			validateContractConfig({ contract: { testCommandMaxLength } }),
			null,
			String(testCommandMaxLength),
		);
	}
	assert.equal(validateContractConfig({ contract: {} }), null);
	assert.equal(validateContractConfig({}), null);
});

test("validateContractConfig rejects non-integer and out-of-range values with a settings command", () => {
	for (const testCommandMaxLength of [0, -1, 1.5, "800", true, Number.NaN, CONTRACT_TEST_COMMAND_MAX_LENGTH_MIN - 1, CONTRACT_TEST_COMMAND_MAX_LENGTH_MAX + 1]) {
		const error = validateContractConfig({ contract: { testCommandMaxLength } });
		assert.equal(error?.code, "CONFIG_CONTRACT_TEST_COMMAND_MAX_LENGTH_INVALID", String(testCommandMaxLength));
		assert.match(error?.message ?? "", /contract\.testCommandMaxLength must be an integer between/);
		assert.match(error?.suggestedCommand ?? "", /spine settings set contract\.testCommandMaxLength/);
	}
});

test("contract.testCommandMaxLength is editable through spine settings", () => {
	const parsed = parseSettingPath("contract.testCommandMaxLength");
	assert.equal(parsed.ok, true);
	if (parsed.ok) {
		assert.equal(parsed.field.type, "number");
		assert.equal(parsed.field.min, CONTRACT_TEST_COMMAND_MAX_LENGTH_MIN);
		assert.equal(parsed.field.max, CONTRACT_TEST_COMMAND_MAX_LENGTH_MAX);
	}

	assert.deepEqual(validateSettingValue("contract.testCommandMaxLength", 800), {
		ok: true,
		normalizedValue: 800,
	});
	assert.match(validateSettingValue("contract.testCommandMaxLength", CONTRACT_TEST_COMMAND_MAX_LENGTH_MIN - 1)?.error ?? "", /Value must be >=/);
	assert.match(validateSettingValue("contract.testCommandMaxLength", CONTRACT_TEST_COMMAND_MAX_LENGTH_MAX + 1)?.error ?? "", /Value must be <=/);
	assert.match(validateSettingValue("contract.testCommandMaxLength", 1.5)?.error ?? "", /Expected an integer/);
});

test("spine tasks validate honors the configured limit through options.contract", () => {
	const markdown = packetWithCommand("testCommand", buildLongCommand(501));

	const withDefault = validatePrompt(markdown, { contract: {} });
	assert.equal(withDefault.ok, false);
	assert.ok(withDefault.errors.includes("Contract testCommand exceeds 500 characters"));

	const withRaised = validatePrompt(markdown, { contract: { testCommandMaxLength: 800 } });
	assert.deepEqual(withRaised.errors, []);
	assert.equal(withRaised.ok, true);
	assert.equal(withRaised.contract.testCommand, buildLongCommand(501));
});
