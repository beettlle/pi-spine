import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { parsePrompt, validatePrompt } from "../../src/tasks/packet/index.mjs";
import { buildPlan } from "../../src/planner/index.mjs";

const CONTRACT = `## Contract

| Field | Value |
|-------|-------|
| testCommand | \`npm test\` |
| fileScopeMustChange | \`src/example.mjs\` |
`;

/**
 * @param {string} header Extra header lines placed before ## Mission
 */
function prompt(header = "") {
	return `# Task: BC-900 — Blocked until closed

**Size:** S
${header}

## Mission
Do the thing.

## Dependencies
- **None**

## File Scope
- \`src/example.mjs\`

${CONTRACT}
## Steps
### Step 0: Work
- [ ] one

### Step 1: Testing & Verification
- [ ] run tests

## Completion Criteria
- [ ] done

## Do NOT
- touch unrelated files
`;
}

test("parsePrompt returns [] when the header is absent", () => {
	assert.deepEqual(parsePrompt(prompt()).blockedUntilClosed, []);
});

test("parsePrompt returns [] when the header is empty", () => {
	assert.deepEqual(parsePrompt(prompt("**Blocked Until Closed:**\n")).blockedUntilClosed, []);
	assert.deepEqual(parsePrompt(prompt("**Blocked Until Closed:**   \n")).blockedUntilClosed, []);
});

test("parsePrompt parses bare #N refs with provider null", () => {
	const parsed = parsePrompt(prompt("**Blocked Until Closed:** #453, #7\n"));
	assert.deepEqual(parsed.blockedUntilClosed, [
		{ provider: null, number: 453, raw: "#453" },
		{ provider: null, number: 7, raw: "#7" },
	]);
});

test("parsePrompt parses provider-prefixed refs (provider:N and provider:#N)", () => {
	const parsed = parsePrompt(prompt("**Blocked Until Closed:** gitlab:72, jira:#12\n"));
	assert.deepEqual(parsed.blockedUntilClosed, [
		{ provider: "gitlab", number: 72, raw: "gitlab:72" },
		{ provider: "jira", number: 12, raw: "jira:#12" },
	]);
});

test("parsePrompt collapses duplicates on the same provider + number, keeping the first raw", () => {
	const parsed = parsePrompt(prompt("**Blocked Until Closed:** #5, gitlab:6, #5, gitlab:#6, #5\n"));
	assert.deepEqual(parsed.blockedUntilClosed, [
		{ provider: null, number: 5, raw: "#5" },
		{ provider: "gitlab", number: 6, raw: "gitlab:6" },
	]);
});

test("parsePrompt keeps bare and prefixed forms of the same number distinct", () => {
	const parsed = parsePrompt(prompt("**Blocked Until Closed:** #9, gitlab:9\n"));
	assert.deepEqual(parsed.blockedUntilClosed, [
		{ provider: null, number: 9, raw: "#9" },
		{ provider: "gitlab", number: 9, raw: "gitlab:9" },
	]);
});

test("parsePrompt matches the header label case-insensitively and trims whitespace", () => {
	const parsed = parsePrompt(prompt("**blocked until closed:**   #1,  gitlab:2  \n"));
	assert.deepEqual(parsed.blockedUntilClosed, [
		{ provider: null, number: 1, raw: "#1" },
		{ provider: "gitlab", number: 2, raw: "gitlab:2" },
	]);
});

test("validatePrompt accepts valid refs", () => {
	const result = validatePrompt(prompt("**Blocked Until Closed:** #453, gitlab:72, jira:#12\n"));
	assert.equal(result.ok, true, result.errors.join("; "));
});

test("validatePrompt reports one error per malformed ref", () => {
	const result = validatePrompt(prompt("**Blocked Until Closed:** #453, foo, #abc\n"));
	assert.equal(result.ok, false);
	const malformed = result.errors.filter((e) => e.startsWith("**Blocked Until Closed:**"));
	assert.equal(malformed.length, 2, result.errors.join("; "));
	assert.ok(malformed.some((e) => e === '**Blocked Until Closed:** malformed issue ref "foo" (expected #N or provider:N)'));
	assert.ok(malformed.some((e) => e === '**Blocked Until Closed:** malformed issue ref "#abc" (expected #N or provider:N)'));
});

test("validatePrompt rejects #0 — N must be a positive integer", () => {
	const result = validatePrompt(prompt("**Blocked Until Closed:** #0, gitlab:0\n"));
	assert.equal(result.ok, false);
	assert.ok(
		result.errors.some((e) => e === '**Blocked Until Closed:** malformed issue ref "#0" (expected #N or provider:N)'),
		result.errors.join("; "),
	);
	assert.ok(
		result.errors.some((e) => e === '**Blocked Until Closed:** malformed issue ref "gitlab:0" (expected #N or provider:N)'),
		result.errors.join("; "),
	);
});

test("validatePrompt rejects uppercase providers (GitLab:1)", () => {
	const result = validatePrompt(prompt("**Blocked Until Closed:** GitLab:1\n"));
	assert.equal(result.ok, false);
	assert.ok(
		result.errors.some((e) => e === '**Blocked Until Closed:** malformed issue ref "GitLab:1" (expected #N or provider:N)'),
		result.errors.join("; "),
	);
});

test("validatePrompt rejects refs without a number or separator", () => {
	const result = validatePrompt(prompt("**Blocked Until Closed:** foo, gitlab:, :5, 9git:1\n"));
	assert.equal(result.ok, false);
	const malformed = result.errors.filter((e) => e.startsWith("**Blocked Until Closed:**"));
	assert.deepEqual(malformed, [
		'**Blocked Until Closed:** malformed issue ref "foo" (expected #N or provider:N)',
		'**Blocked Until Closed:** malformed issue ref "gitlab:" (expected #N or provider:N)',
		'**Blocked Until Closed:** malformed issue ref ":5" (expected #N or provider:N)',
		'**Blocked Until Closed:** malformed issue ref "9git:1" (expected #N or provider:N)',
	]);
});

test("validatePrompt accepts lowercase kebab-case providers", () => {
	const result = validatePrompt(prompt("**Blocked Until Closed:** git-cloud:#8\n"));
	assert.equal(result.ok, true, result.errors.join("; "));
	assert.deepEqual(result.prompt.blockedUntilClosed, [{ provider: "git-cloud", number: 8, raw: "git-cloud:#8" }]);
});

/**
 * Write one fixture task packet and build a plan over it, so the tasksById
 * copy is observable through `plan.tasks`.
 *
 * @template T
 * @param {{ taskId: string, header?: string }} options
 * @param {(plan: ReturnType<typeof buildPlan>) => T} callback
 * @returns {T}
 */
function withFixturePlan({ taskId, header = "" }, callback) {
	const tasksRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spine-blocked-until-closed-"));
	try {
		const folder = path.join(tasksRoot, `${taskId}-blocked-fixture`);
		fs.mkdirSync(folder, { recursive: true });
		const promptText = `# Task: ${taskId} — Blocked fixture

**Size:** S
${header}
## Mission
Exercise the blockedUntilClosed plan input.

## Dependencies
- **None**

## File Scope
- \`src/${taskId.toLowerCase()}.mjs\`

## Contract
| Field | Value |
|-------|-------|
| testCommand | \`node --test tests/${taskId.toLowerCase()}.test.mjs\` |

## Steps
### Step 0: Done
- [ ] one

### Step 1: Testing & Verification
- [ ] run tests

## Completion Criteria
- [ ] done

## Do NOT
- touch unrelated files
`;
		fs.writeFileSync(path.join(folder, "PROMPT.md"), promptText);
		fs.writeFileSync(path.join(folder, "STATUS.md"), `# Status: ${taskId}\n`);

		const plan = buildPlan({
			scope: [taskId],
			config: { lanes: { maxParallel: 1, queueExcess: true } },
			tasksRoot,
			projectRoot: process.cwd(),
		});
		return callback(plan);
	} finally {
		fs.rmSync(tasksRoot, { recursive: true, force: true });
	}
}

test("buildPlan copies blockedUntilClosed onto the tasksById entry (plan.tasks)", () => {
	withFixturePlan(
		{ taskId: "BC-901", header: "**Blocked Until Closed:** #453, gitlab:72\n" },
		(plan) => {
			assert.deepEqual(plan.tasks["BC-901"].blockedUntilClosed, [
				{ provider: null, number: 453, raw: "#453" },
				{ provider: "gitlab", number: 72, raw: "gitlab:72" },
			]);
		},
	);
});

test("buildPlan defaults blockedUntilClosed to [] without the header", () => {
	withFixturePlan({ taskId: "BC-902" }, (plan) => {
		assert.deepEqual(plan.tasks["BC-902"].blockedUntilClosed, []);
	});
});

test("buildPlan holds ref-declaring tasks fail-closed without a resolver (SP-987)", () => {
	withFixturePlan(
		{ taskId: "BC-903", header: "**Blocked Until Closed:** #1, gitlab:2\n" },
		(plan) => {
			assert.deepEqual(plan.scope.taskIds, ["BC-903"]);
			// Fail closed: no `externalGates` means every declared ref is
			// `no_resolver`, so the task is held and leaves the waves.
			assert.deepEqual(plan.waves, []);
			assert.deepEqual(plan.held, [
				{
					taskId: "BC-903",
					code: "external_gate_open",
					blockers: [
						{ kind: "issue", ref: { provider: null, number: 1 }, state: "unknown", error: "no_resolver" },
						{ kind: "issue", ref: { provider: "gitlab", number: 2 }, state: "unknown", error: "no_resolver" },
					],
				},
			]);
			assert.deepEqual(Object.keys(plan.tasks["BC-903"]).sort(), [
				"blockedUntilClosed",
				"dependencies",
				"fileScope",
				"profile",
				"reviewLevel",
				"size",
				"taskId",
				"title",
				"weight",
			]);
		},
	);
});
