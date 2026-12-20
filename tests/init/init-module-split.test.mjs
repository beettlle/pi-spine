/**
 * SP-955 / #438 — init module split guard.
 *
 * `src/config/spine-init-constants.mjs` became a pure re-export shim over the
 * focused `src/init/*` modules. These tests lock the compat surface:
 * 1. the shim still exports every pre-split name (superset allowed),
 * 2. `PACKAGE_ROOT` resolves to the package root from the new layout,
 * 3. `formatInitResult` reproduces the pre-split `cmdInit` console lines,
 * 4. the shim carries no logic and no `src/init/*.mjs` file uses `@ts-nocheck`.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

import * as shim from "../../src/config/spine-init-constants.mjs";
import { cmdInit, formatInitResult } from "../../src/init/output.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SHIM_PATH = path.join(REPO_ROOT, "src", "config", "spine-init-constants.mjs");

/** Every named export of the pre-split `spine-init-constants.mjs`. */
const PRE_SPLIT_EXPORTS = [
	"PACKAGE_ROOT",
	"TEMPLATE_PATHS",
	"DEFAULT_NEXT_TASK_ID",
	"AGENT_STUB_FILES",
	"DEFAULT_TASKS_ROOT",
	"TASKPLANE_COMPAT_TASKS_ROOT",
	"TASKPLANE_COMPAT_PRESET",
	"LEGACY_TASKPLANE_PRESET_ALIASES",
	"SPINE_INIT_BUILD_COMMAND",
	"SPINE_INIT_TEST_COMMAND",
	"SPINE_INIT_COVERAGE_COMMAND",
	"SPINE_INIT_TESTING_COMMAND",
	"SPINE_GITIGNORE_ENTRIES",
	"getTemplatePaths",
	"loadSpineConfigTemplate",
	"loadRulesProfileTemplate",
	"loadTasksContextTemplate",
	"loadConstitutionTemplate",
	"buildConstitutionMd",
	"buildContextMd",
	"normalizeTasksRoot",
	"parseInitArgs",
	"applySpineInitDefaults",
	"applyTaskplaneCompatPreset",
	"buildSpineConfig",
	"ensureGitignoreEntries",
	"runInitRulesDiscover",
	"runInit",
	"cmdInit",
];

test("shim exports every pre-split name (superset allowed)", () => {
	for (const name of PRE_SPLIT_EXPORTS) {
		assert.ok(name in shim, `shim lost pre-split export: ${name}`);
	}
});

test("PACKAGE_ROOT still resolves to the package root from src/init/", () => {
	assert.equal(shim.PACKAGE_ROOT, REPO_ROOT);
	assert.ok(
		fs.existsSync(path.join(shim.PACKAGE_ROOT, "templates", "spine-config.json")),
		"TEMPLATE_PATHS targets must resolve via the shimmed PACKAGE_ROOT",
	);
	assert.ok(fs.existsSync(shim.TEMPLATE_PATHS.agents.worker));
	assert.ok(fs.existsSync(shim.TEMPLATE_PATHS.constitution));
});

/**
 * Sample result shaped like a successful {@link runInit} return; exercises
 * every action label plus the dry-run banner.
 */
const SAMPLE_DRY_RUN_RESULT = {
	ok: true,
	dryRun: true,
	tasksRoot: "spine-tasks",
	config: {},
	actions: [
		{ action: "skip", path: ".spine/spine-config.json" },
		{ action: "create", path: ".spine/agents/worker.md" },
		{ action: "create", path: "spine-tasks/" },
		{ action: "create", path: "spine-tasks/CONTEXT.md" },
		{ action: "overwrite", path: "docs/constitution.md" },
		{ action: "update", path: ".gitignore", added: [".pi/", ".worktrees/"] },
		{ action: "create", path: ".spine/rules-manifest.json", ruleCount: 12 },
	],
	gitignoreResult: { created: false, added: [".pi/", ".worktrees/"], skipped: [] },
	rulesDiscoverResult: {
		ok: true,
		manifestPath: ".spine/rules-manifest.json",
		ruleCount: 12,
		excludedCount: 3,
		force: false,
	},
	exitCode: 0,
};

test("formatInitResult matches the previous console lines (dry run, all action labels)", () => {
	assert.deepEqual(formatInitResult(SAMPLE_DRY_RUN_RESULT), [
		"",
		"pi-spine Init",
		"",
		"  Dry run — no files will be written.",
		"",
		"  skip  .spine/spine-config.json (already exists)",
		"  create .spine/agents/worker.md",
		"  create spine-tasks/",
		"  create spine-tasks/CONTEXT.md",
		"  overwrite docs/constitution.md",
		"  update .gitignore (2 entries added)",
		"  create .spine/rules-manifest.json",
		"",
		"✅ pi-spine initialized.",
		"",
		"Next steps (dry run):",
		"  1. would review docs/constitution.md and the testing.* commands in .spine/spine-config.json",
		"  2. would commit the scaffold:",
		"     git add .spine spine-tasks docs/constitution.md .gitignore",
		"     git commit -m \"chore: spine init\"",
		"  3. would run spine doctor",
		"  4. would author your first task with the create-spine-tasks skill",
		"  5. would run spine preflight",
		"",
	]);
});

test("formatInitResult omits the dry-run banner when not a dry run", () => {
	/** @type {typeof SAMPLE_DRY_RUN_RESULT} */
	const result = { ...SAMPLE_DRY_RUN_RESULT, dryRun: false };
	const lines = formatInitResult(result);
	assert.equal(lines.includes("  Dry run — no files will be written."), false);
	assert.equal(lines[0], "");
	assert.equal(lines[1], "pi-spine Init");
	assert.ok(lines.includes("Next steps:"), "non-dry runs keep the unprefixed next-steps header");
	const numbered = lines.filter((/** @type {string} */ line) => /^  \d+\. /.test(line));
	assert.equal(numbered.length, 5, "review, commit, doctor, author, preflight");
	assert.match(/** @type {string} */ (numbered.at(-1)), /run spine preflight/i);
	assert.equal(lines.at(-1), "");
});

test("cmdInit remains the CLI entry point", () => {
	assert.equal(typeof cmdInit, "function");
});

test("shim is re-exports only — no logic left behind", () => {
	const source = fs.readFileSync(SHIM_PATH, "utf-8");
	const codeLines = source
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0 && !line.startsWith("//"));
	assert.notEqual(codeLines.length, 0);
	for (const line of codeLines) {
		assert.match(line, /^export \* from "\.\.\/init\//, `unexpected logic line in shim: ${line}`);
	}
});

test("no @ts-nocheck in the shim or any src/init/ module", () => {
	const files = [
		SHIM_PATH,
		...["args.mjs", "templates.mjs", "gitignore.mjs", "scaffold.mjs", "output.mjs"].map((name) =>
			path.join(REPO_ROOT, "src", "init", name),
		),
	];
	for (const filePath of files) {
		assert.ok(fs.existsSync(filePath), `missing split module: ${filePath}`);
		assert.equal(
			fs.readFileSync(filePath, "utf-8").includes("@ts-nocheck"),
			false,
			`@ts-nocheck must not appear in ${path.relative(REPO_ROOT, filePath)}`,
		);
	}
});
