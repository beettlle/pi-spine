/**
 * SP-1001 — production parseContract call sites honor contract.testCommandMaxLength
 * (partial #472).
 *
 * With a raised limit, a command longer than the historical 500-character default
 * is accepted by the contract review gate parse (`parseContractForReviewGate`),
 * the matrix parent-contract wrapper (`readParentContract`), and preflight
 * validate (`checkTasksValidate` → `validatePrompt`). With the key unset, the
 * default 500 still rejects 501.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { parseContractForReviewGate } from "../../src/batch/engine-lanes/review-final.mjs";
import { readParentContract } from "../../src/batch/engine-lanes/matrix-run.mjs";
import { checkTasksValidate } from "../../src/config/preflight/discovery.mjs";
import { loadSpineConfig } from "../../src/config/spine-config-load.mjs";
import { parseContract } from "../../src/tasks/packet/parse-prompt.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

const RAISED_LIMIT = 800;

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
 * @param {string} taskId Task id matching the folder name
 * @param {string} command Command value (backtick-wrapped like real packets)
 * @returns {string}
 */
function packetWithCommand(taskId, command) {
	return [
		`# Task: ${taskId} — Long command fixture`,
		"",
		"**Size:** S",
		"**Type:** llm",
		"",
		"## Mission",
		"Fixture packet for the configured command cap at call sites.",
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
		`| testCommand | \`${command}\` |`,
		"",
		"## Steps",
		"",
		"### Step 0: Preflight",
		"- [ ] Check something",
		"",
		"### Step 1: Testing & Verification",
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

/**
 * Write a pending task packet whose testCommand is longer than the 500 default.
 *
 * @param {string} projectRoot
 * @param {string} taskId
 * @param {number} commandLength
 */
function writeLongCommandTask(projectRoot, taskId, commandLength) {
	const folder = path.join(projectRoot, "spine-tasks", `${taskId}-long-command`);
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(
		path.join(folder, "PROMPT.md"),
		packetWithCommand(taskId, buildLongCommand(commandLength)),
		"utf-8",
	);
	fs.writeFileSync(path.join(folder, "STATUS.md"), "# Status\n", "utf-8");
	fs.writeFileSync(
		path.join(projectRoot, "spine-tasks", "dependencies.json"),
		JSON.stringify({ version: 1, tasks: { [taskId]: [] } }),
		"utf-8",
	);
}

/**
 * Raise contract.testCommandMaxLength in the fixture project's spine config.
 *
 * @param {string} projectRoot
 * @param {number} maxLength
 */
function setConfigTestCommandMaxLength(projectRoot, maxLength) {
	const configPath = path.join(projectRoot, ".spine", "spine-config.json");
	const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
	config.contract = { testCommandMaxLength: maxLength };
	fs.writeFileSync(configPath, `${JSON.stringify(config, null, "\t")}\n`, "utf-8");
}

test("contract review gate parse honors a raised limit and keeps the 500 default", () => {
	const command = buildLongCommand(501);
	const markdown = packetWithCommand("SP-1001", command);

	const raised = parseContractForReviewGate(markdown, {
		contract: { testCommandMaxLength: RAISED_LIMIT },
	});
	assert.deepEqual(raised.errors, []);
	assert.equal(raised.testCommand, command);

	for (const config of [null, undefined, {}]) {
		const defaulted = parseContractForReviewGate(markdown, config);
		assert.deepEqual(defaulted.errors, ["Contract testCommand exceeds 500 characters"], JSON.stringify(config));
		assert.equal(defaulted.testCommand, null);
	}
});

test("matrix readParentContract forwards the caller spine config limit", () => {
	const command = buildLongCommand(600);
	const markdown = packetWithCommand("SP-1002", command);
	const parentFolder = fs.mkdtempSync(path.join(os.tmpdir(), "spine-maxlen-parent-"));
	try {
		fs.writeFileSync(path.join(parentFolder, "PROMPT.md"), markdown, "utf-8");

		const raised = readParentContract(parentFolder, {
			contract: { testCommandMaxLength: RAISED_LIMIT },
		});
		assert.deepEqual(raised?.errors, []);
		assert.equal(raised?.testCommand, command);

		const defaulted = readParentContract(parentFolder);
		assert.deepEqual(defaulted?.errors, ["Contract testCommand exceeds 500 characters"]);
		assert.equal(defaulted?.testCommand, null);

		// Options shape mirrors parseContract: an absent contract key keeps the default.
		const explicitDefault = readParentContract(parentFolder, { contract: undefined });
		assert.deepEqual(explicitDefault?.errors, ["Contract testCommand exceeds 500 characters"]);
	} finally {
		fs.rmSync(parentFolder, { recursive: true, force: true });
	}
});

test("checkTasksValidate accepts a 501-char testCommand when the limit is raised", async () => {
	const projectRoot = await initGitRepo("spine-maxlen-raise-");
	try {
		setConfigTestCommandMaxLength(projectRoot, RAISED_LIMIT);
		writeLongCommandTask(projectRoot, "TP-1001", 501);

		const check = checkTasksValidate({
			projectRoot,
			configResult: loadSpineConfig(projectRoot),
		});
		assert.equal(check.id, "tasks-validate");
		assert.equal(
			check.ok,
			true,
			`expected tasks-validate ok with raised limit, got: ${check.message}`,
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("checkTasksValidate still rejects a 501-char testCommand under the default limit", async () => {
	const projectRoot = await initGitRepo("spine-maxlen-default-");
	try {
		writeLongCommandTask(projectRoot, "TP-1002", 501);

		const check = checkTasksValidate({
			projectRoot,
			configResult: loadSpineConfig(projectRoot),
		});
		assert.equal(check.id, "tasks-validate");
		assert.equal(check.ok, false);
		assert.match(check.message, /exceeds 500 characters/);
		assert.equal(check.suggestedCommand, "spine tasks validate pending");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("parseContract default is unchanged: 501 rejected, 500 accepted", () => {
	const rejected = parseContract(packetWithCommand("SP-1003", buildLongCommand(501)));
	assert.deepEqual(rejected.errors, ["Contract testCommand exceeds 500 characters"]);

	const accepted = parseContract(packetWithCommand("SP-1003", buildLongCommand(500)));
	assert.deepEqual(accepted.errors, []);
	assert.equal(accepted.testCommand, buildLongCommand(500));
});
