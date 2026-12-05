import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
	parseContract,
	parsePrompt,
	validatePrompt,
} from "../../src/tasks/packet/parse-prompt.mjs";
import { collectTaskPacketSizeIssues } from "../../src/doctor/task-packet-size.mjs";
import {
	expandFileScopeProbes,
	ruleGlobsMatchFileScope,
} from "../../src/config/cursor-rules/match-globs.mjs";

/**
 * Minimal valid packet body with a File Scope section.
 * Advisory File Scope characterization (partial #399 / SP-907): pins the
 * current parse, size-check, and rule-matching behavior for empty and
 * coarse File Scope sections. Tests only — no src/ change.
 *
 * @param {string} fileScopeBody Lines after `## File Scope`
 * @param {string} contractRows Extra contract rows (default: none)
 * @returns {string} PROMPT.md markdown
 */
function packetMarkdown(fileScopeBody, contractRows = "") {
	const contract = contractRows
		? `\n## Contract\n\n| Field | Value |\n|-------|-------|\n${contractRows}\n`
		: "";
	return `# Task: ZZ-907 — Advisory file scope characterization

**Size:** S

## Mission
Characterize empty and coarse File Scope behavior.

## Dependencies
- **None**

## File Scope
${fileScopeBody}

## Steps
### Step 0: Implement
- [ ] a
### Step 1: Testing & Verification
- [ ] test

## Completion Criteria
- [ ] done

## Do NOT
- none${contract}`;
}

test("empty ## File Scope parses with fileScope: [] and passes validation", () => {
	const markdown = packetMarkdown("");
	const prompt = parsePrompt(markdown);

	// Parse layer is advisory-compatible: no entries, no error.
	assert.deepEqual(prompt.fileScope, []);

	// Pinned current behavior: a fully contentless section is flagged by the
	// required-section authoring rule ("Missing required sections"). Advisory
	// relaxation of authoring validation belongs to a later packet (#399).
	const contentless = validatePrompt(markdown);
	assert.equal(contentless.ok, false);
	assert.ok(contentless.errors.some((e) => /Missing required sections: File Scope/.test(e)));
});

test("File Scope with no path entries parses empty and validates clean", () => {
	// "Empty File Scope" in a valid packet: section present, zero path bullets.
	const markdown = packetMarkdown("- none beyond tests\n");
	const prompt = parsePrompt(markdown);

	assert.deepEqual(prompt.fileScope, []);
	const validation = validatePrompt(markdown);
	assert.equal(validation.ok, true);
	assert.deepEqual(validation.errors, []);
});

test("coarse directory entry is preserved as written", () => {
	const prompt = parsePrompt(packetMarkdown("- `src/batch/*`\n"));

	assert.deepEqual(prompt.fileScope, ["src/batch/*"]);
});

test("Contract without 'see File Scope' placeholder parses clean with empty File Scope", () => {
	const markdown = packetMarkdown(
		"",
		"| testCommand | npm test |\n| fileScopeMustChange | |\n| fileScopeMustNotChange | |\n| artifactsMustExist | |",
	);
	const contract = parseContract(markdown);

	assert.deepEqual(contract.placeholderIssues, []);
	assert.deepEqual(contract.fileScopeMustChange, []);
	assert.deepEqual(contract.fileScopeMustNotChange, []);
	assert.deepEqual(contract.artifactsMustExist, []);
});

test("placeholder 'see File Scope' with empty File Scope stays an error (advisory does not relax it)", () => {
	const markdown = packetMarkdown(
		"",
		"| testCommand | npm test |\n| fileScopeMustChange | see File Scope |",
	);
	const contract = parseContract(markdown);

	assert.equal(contract.placeholderIssues.length, 1);
	assert.match(contract.placeholderIssues[0], /fileScopeMustChange/);
	assert.match(contract.placeholderIssues[0], /see File Scope/);
	assert.match(contract.placeholderIssues[0], /empty File Scope section/);
	// The placeholder does not expand: with no entries there is nothing to resolve to.
	assert.deepEqual(contract.fileScopeMustChange, []);
});

test("task-packet-size reports no File Scope issue for an empty File Scope packet", () => {
	// Valid packet whose File Scope has no path entries (parsed as []).
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fs-adv-empty-"));
	const folder = path.join(dir, "ZZ-908-empty-scope");
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(path.join(folder, "PROMPT.md"), packetMarkdown("- none beyond tests\n"), "utf-8");

	const issues = collectTaskPacketSizeIssues({ tasksRoot: dir });
	assert.ok(!issues.some((line) => /file-scope/i.test(line)));
	assert.deepEqual(issues, []);

	fs.rmSync(dir, { recursive: true, force: true });
});

test("task-packet-size still enforces the max-entries check for wide File Scope", () => {
	const nineEntries = Array.from({ length: 9 }, (_, i) => `- \`src/mod${i}/*.mjs\``).join("\n");
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fs-adv-wide-"));
	const folder = path.join(dir, "ZZ-909-wide-scope");
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(path.join(folder, "PROMPT.md"), packetMarkdown(`${nineEntries}\n`), "utf-8");

	const issues = collectTaskPacketSizeIssues({ tasksRoot: dir });
	assert.ok(issues.some((line) => line.includes("ZZ-909") && line.includes("9 file-scope entries (max 8)")));

	fs.rmSync(dir, { recursive: true, force: true });
});

test("expandFileScopeProbes([]) returns no probes and ruleGlobsMatchFileScope is false for empty File Scope", () => {
	assert.deepEqual(expandFileScopeProbes([]), []);
	// Empty fileScope never triggers glob-matched rules — not even a universal glob.
	assert.equal(ruleGlobsMatchFileScope(["**/*"], []), false);
});

test("coarse directory entry produces probes that match a rule glob under that directory", () => {
	const probes = expandFileScopeProbes(["src/batch/*"]);

	assert.ok(probes.includes("src/batch/*"));
	assert.ok(probes.includes("src/batch/__probe__.mjs"));
	assert.ok(probes.includes("src/batch/__probe__.ts"));
	assert.equal(ruleGlobsMatchFileScope(["src/batch/*.mjs"], ["src/batch/*"]), true);
	assert.equal(ruleGlobsMatchFileScope(["src/other/*.mjs"], ["src/batch/*"]), false);
});
