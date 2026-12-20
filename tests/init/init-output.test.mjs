/**
 * SP-963 / #446 — init next-steps output.
 *
 * After writing the scaffold, `spine init` ends with a numbered next-steps
 * block that gets a new user to a green preflight: review the constitution
 * and testing config, commit the scaffold, run doctor, (rules install when a
 * `.cursor/` directory exists), author the first task, run preflight. All
 * block logic stays in the pure `formatInitResult`; `cmdInit` only supplies
 * `cursorDir`.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { collectCommitPaths, formatInitResult } from "../../src/init/output.mjs";

/** Greenfield result shaped like a successful {@link runInit} return. */
const GREENFIELD_RESULT = {
	ok: true,
	dryRun: false,
	tasksRoot: "spine-tasks",
	config: {},
	actions: [
		{ action: "create", path: ".spine/spine-config.json" },
		{ action: "create", path: ".spine/agents/worker.md" },
		{ action: "create", path: "spine-tasks/" },
		{ action: "create", path: "spine-tasks/CONTEXT.md" },
		{ action: "create", path: "spine-tasks/dependencies.json" },
		{ action: "create", path: "docs/constitution.md" },
		{ action: "update", path: ".gitignore", added: [".pi/"] },
		{ action: "create", path: ".spine/rules-manifest.json", ruleCount: 7 },
	],
	gitignoreResult: { created: false, added: [".pi/"], skipped: [] },
	exitCode: 0,
};

/**
 * Index of the first line matching `pattern` (string substring or regex).
 * Asserts the line exists so failures explain themselves.
 *
 * @param {string[]} lines
 * @param {string | RegExp} pattern
 * @returns {number}
 */
function lineIndex(lines, pattern) {
	const index = lines.findIndex((line) =>
		typeof pattern === "string" ? line.includes(pattern) : pattern.test(line),
	);
	assert.notEqual(index, -1, `expected a line matching ${pattern}`);
	return index;
}

test("greenfield result ends with numbered next steps: commit → doctor → author → preflight", () => {
	const lines = formatInitResult(GREENFIELD_RESULT);
	const gitAdd = lineIndex(lines, "git add .spine spine-tasks docs/constitution.md .gitignore");
	const gitCommit = lineIndex(lines, 'git commit -m "chore: spine init"');
	const doctor = lineIndex(lines, /run spine doctor/i);
	const author = lineIndex(lines, "create-spine-tasks");
	const preflight = lineIndex(lines, /run spine preflight/i);
	assert.ok(lines.includes("Next steps:"), "non-dry runs use the plain header");
	assert.ok(gitAdd < gitCommit, "git add must precede git commit");
	assert.ok(gitCommit < doctor, "commit step must precede spine doctor");
	assert.ok(doctor < author, "doctor must precede first-task authoring");
	assert.ok(author < preflight, "authoring must precede preflight");
	assert.ok(
		lines.some((line) => /^  1\. /.test(line)),
		"steps carry 1-based numbering",
	);
});

test("commit paths derive from create/update/overwrite actions — .spine/ and tasksRoot collapse, others verbatim", () => {
	assert.deepEqual(collectCommitPaths(GREENFIELD_RESULT), [
		".spine",
		"spine-tasks",
		"docs/constitution.md",
		".gitignore",
	]);
});

test("skip actions never contribute paths; dedupe keeps first-seen order", () => {
	const paths = collectCommitPaths({
		ok: true,
		tasksRoot: "tasks",
		actions: [
			{ action: "skip", path: ".spine/spine-config.json" },
			{ action: "update", path: ".gitignore", added: ["x"] },
			{ action: "create", path: "tasks/" },
			{ action: "create", path: "tasks/CONTEXT.md" },
			{ action: "create", path: ".spine/agents/worker.md" },
			{ action: "overwrite", path: "docs/constitution.md" },
			{ action: "create", path: ".spine/rules-manifest.json" },
		],
	});
	assert.deepEqual(paths, [".gitignore", "tasks", ".spine", "docs/constitution.md"]);
});

test("hints render as warnings before the numbered steps", () => {
	const lines = formatInitResult({
		...GREENFIELD_RESULT,
		hints: ['testing.build command not found: "npm run typecheck"', "not a git repository"],
	});
	const hint1 = lineIndex(lines, "testing.build command not found");
	const hint2 = lineIndex(lines, "not a git repository");
	const firstStep = lineIndex(lines, "1. ");
	assert.match(lines[hint1], /^⚠/, "hints print as warnings");
	assert.ok(hint1 < hint2, "hints keep their given order");
	assert.ok(hint2 < firstStep, "hints precede the steps");
});

test("no warning lines when result.hints is absent (SP-962 may not have landed)", () => {
	const lines = formatInitResult(GREENFIELD_RESULT);
	assert.equal(lines.some((line) => line.startsWith("⚠")), false);
});

test(".cursor directory adds a spine rules install step; absence leaves it out", () => {
	const withCursor = formatInitResult(GREENFIELD_RESULT, { cursorDir: true });
	const rulesInstall = lineIndex(withCursor, "spine rules install");
	const doctor = lineIndex(withCursor, /run spine doctor/i);
	const preflight = lineIndex(withCursor, /run spine preflight/i);
	assert.ok(doctor < rulesInstall, "rules install follows doctor");
	assert.ok(rulesInstall < preflight, "rules install precedes preflight");

	const withoutCursor = formatInitResult(GREENFIELD_RESULT);
	assert.equal(withoutCursor.some((line) => line.includes("spine rules install")), false);
	const countNumbered = (/** @type {string[]} */ lines) =>
		lines.filter((line) => /^  \d+\. /.test(line)).length;
	assert.equal(countNumbered(withoutCursor) + 1, countNumbered(withCursor));
});

test("dry run prefixes the same block with 'would'", () => {
	const lines = formatInitResult({ ...GREENFIELD_RESULT, dryRun: true });
	assert.ok(lines.includes("Next steps (dry run):"), "dry runs use the would-run header");
	const wouldSteps = lines.filter((line) => /^  \d+\. would /.test(line));
	// review + commit + doctor + author + preflight (no .cursor option).
	assert.equal(wouldSteps.length, 5);
	assert.ok(lines.some((line) => line.includes("would run spine doctor")));
	assert.ok(lines.some((line) => line.includes("would run spine preflight")));
	// The would-be commit commands still appear.
	assert.ok(lines.some((line) => line.includes("git add .spine spine-tasks docs/constitution.md .gitignore")));
	assert.ok(lines.some((line) => line.includes('git commit -m "chore: spine init"')));
});

test("skip-only re-run prints 'nothing to commit' instead of a git add line", () => {
	const lines = formatInitResult({
		ok: true,
		dryRun: false,
		tasksRoot: "spine-tasks",
		actions: [
			{ action: "skip", path: ".spine/spine-config.json" },
			{ action: "skip", path: "spine-tasks/CONTEXT.md" },
		],
	});
	assert.equal(lines.some((line) => line.includes("git add")), false);
	const nothing = lineIndex(lines, /nothing to commit/i);
	const preflight = lineIndex(lines, /run spine preflight/i);
	assert.ok(nothing < preflight, "nothing-to-commit step stays in the numbered order");
});
