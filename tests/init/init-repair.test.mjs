/**
 * SP-964 / #447 — `spine init --repair`.
 *
 * Repair is the idempotent upgrade path for existing projects: create missing
 * scaffold files, add missing spine-config.json keys (template plus
 * `applyConfigDefaults`), append missing .gitignore entries — never
 * overwriting an existing file or value. These tests lock the never-overwrite
 * guarantee, the add-only config merge, and the flag wiring.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import test from "node:test";

import { DEFAULT_TASKS_ROOT, parseInitArgs } from "../../src/init/args.mjs";
import { runInit } from "../../src/init/scaffold.mjs";
import { planConfigRepair, runInitRepair } from "../../src/init/repair.mjs";
import { AGENT_STUB_FILES, loadSpineConfigTemplate, TEMPLATE_PATHS } from "../../src/init/templates.mjs";
import { RULES_PROFILE_REL_PATH } from "../../src/config/cursor-rules/profile.mjs";
import { validateSpineConfig } from "../../src/config/spine-config-load.mjs";
import { SPINE_GITIGNORE_ENTRIES } from "../../src/init/gitignore.mjs";

async function createFixture() {
	return mkdtemp(path.join(os.tmpdir(), "spine-init-repair-test-"));
}

/** Fresh-init a fixture, returning its spine-config.json path. */
async function seedProject() {
	const projectRoot = await createFixture();
	const result = runInit(projectRoot, []);
	assert.equal(result.ok, true);
	return { projectRoot, configPath: path.join(projectRoot, ".spine", "spine-config.json") };
}

function readConfig(configPath) {
	return JSON.parse(fs.readFileSync(configPath, "utf-8"));
}

test("parseInitArgs accepts --repair and rejects --repair --force", () => {
	assert.equal(parseInitArgs(["--repair"]).repair, true);
	assert.equal(parseInitArgs([]).repair, false);
	assert.equal(parseInitArgs(["--repair", "--dry-run"]).repair, true);

	assert.throws(
		() => parseInitArgs(["--repair", "--force"]),
		(err) => {
			assert.match(err.message, /--repair/);
			assert.match(err.message, /--force/);
			assert.match(err.message, /never overwrites/);
			return true;
		},
	);
});

test("parseInitArgs rejects --tasks-root with --repair (config is authoritative)", () => {
	assert.throws(
		() => parseInitArgs(["--repair", "--tasks-root", "custom"]),
		(err) => {
			assert.match(err.message, /--tasks-root/);
			assert.match(err.message, /--repair/);
			return true;
		},
	);
});

test("--repair on a fresh project (no config) behaves like plain init", async () => {
	const projectRoot = await createFixture();
	try {
		const result = runInit(projectRoot, ["--repair"]);
		assert.equal(result.ok, true);
		assert.equal(result.exitCode, 0);
		// Plain init result shape (not a repair result).
		assert.equal(result.repair, undefined);

		const configPath = path.join(projectRoot, ".spine", "spine-config.json");
		assert.ok(fs.existsSync(configPath));
		const config = readConfig(configPath);
		assert.equal(config.paths.tasksRoot, DEFAULT_TASKS_ROOT);
		assert.equal(validateSpineConfig(config), null);
		for (const agentFile of ["worker.md", "reviewer.md", "supervisor.md"]) {
			assert.ok(fs.existsSync(path.join(projectRoot, ".spine", "agents", agentFile)));
		}
		assert.ok(fs.existsSync(path.join(projectRoot, DEFAULT_TASKS_ROOT, "CONTEXT.md")));
		assert.ok(fs.existsSync(path.join(projectRoot, DEFAULT_TASKS_ROOT, "dependencies.json")));
		assert.ok(fs.existsSync(path.join(projectRoot, "docs", "constitution.md")));
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});

test("already-initialized error suggests spine init --repair before --force", async () => {
	const { projectRoot } = await seedProject();
	try {
		const second = runInit(projectRoot, []);
		assert.equal(second.ok, false);
		assert.match(second.error, /already initialized/i);
		assert.match(second.error, /spine init --repair/);
		assert.match(second.error, /--force/);
		assert.ok(second.error.indexOf("--repair") < second.error.indexOf("--force"));
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});

test("repair on a v2.30-era config adds missing keys and keeps every custom value", async () => {
	const { projectRoot, configPath } = await seedProject();
	try {
		// Age the config back to a v2.30-era shape: no newer sections, no new
		// lanes keys, plus project-specific customizations.
		const legacy = readConfig(configPath);
		for (const key of ["waves", "review", "handoff", "metrics", "integrate", "integrations", "orchestrator"]) {
			delete legacy[key];
		}
		delete legacy.contract.legacyTaskIdPrefixes;
		delete legacy.lanes.cleanupWorktreesOnComplete;
		delete legacy.lanes.outOfScopeMergeAllowList;
		delete legacy.lanes.fileScopeMode;
		legacy.project.name = "legacy-app";
		legacy.lanes.maxParallel = 7;
		legacy.testing.test = "pnpm test";
		// Partial newer section: path is custom, autoWriteOn is missing.
		legacy.handoff = { path: "custom/handoff.md" };
		// Unknown custom key with an array value — must survive repair untouched.
		legacy.customExtra = { keep: [1, 2, 3] };
		fs.writeFileSync(configPath, `${JSON.stringify(legacy, null, 2)}\n`, "utf-8");

		const result = runInitRepair(projectRoot, {});
		assert.equal(result.ok, true);
		assert.equal(result.repair, true);
		assert.equal(result.upToDate, false);

		assert.ok(result.addedKeys.includes("waves"));
		assert.ok(result.addedKeys.includes("lanes.fileScopeMode"));
		assert.ok(result.addedKeys.includes("lanes.cleanupWorktreesOnComplete"));
		assert.ok(result.addedKeys.includes("lanes.outOfScopeMergeAllowList"));
		assert.ok(result.addedKeys.includes("review"), "a deleted section is re-added as one key");
		assert.ok(result.addedKeys.includes("integrations"));
		assert.ok(result.addedKeys.includes("handoff.autoWriteOn"));
		assert.ok(result.addedKeys.includes("contract.legacyTaskIdPrefixes"));

		const config = readConfig(configPath);
		// Custom values survive byte-for-value.
		assert.equal(config.project.name, "legacy-app");
		assert.equal(config.lanes.maxParallel, 7);
		assert.equal(config.testing.test, "pnpm test");
		assert.equal(config.handoff.path, "custom/handoff.md");
		assert.deepEqual(config.customExtra, { keep: [1, 2, 3] });
		// Missing keys come from the template plus applyConfigDefaults.
		const template = loadSpineConfigTemplate();
		assert.deepEqual(config.waves, template.waves);
		assert.equal(config.lanes.fileScopeMode, "strict");
		assert.equal(config.lanes.cleanupWorktreesOnComplete, true);
		assert.deepEqual(config.lanes.outOfScopeMergeAllowList, [
			".spine/rules-manifest.json",
			"package-lock.json",
			"**/package-lock.json",
		]);
		assert.equal(config.review.maxCodeReviewAttempts, null);
		assert.equal(config.review.maxPlanReviewAttempts, null);
		assert.deepEqual(config.handoff.autoWriteOn, []);
		assert.deepEqual(config.contract.legacyTaskIdPrefixes, ["TP-"]);
		// Repair never invents keys the template does not have.
		assert.equal("enforceFileScope" in config.contract, false);
		assert.equal(validateSpineConfig(config), null);
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});

test("repair leaves user-edited CONTEXT.md, constitution, agent stub, and dependencies.json byte-identical", async () => {
	const { projectRoot, configPath } = await seedProject();
	try {
		const contextPath = path.join(projectRoot, DEFAULT_TASKS_ROOT, "CONTEXT.md");
		const constitutionPath = path.join(projectRoot, "docs", "constitution.md");
		const workerPath = path.join(projectRoot, ".spine", "agents", "worker.md");
		const depsPath = path.join(projectRoot, DEFAULT_TASKS_ROOT, "dependencies.json");
		fs.writeFileSync(contextPath, "# my hand-written context\n", "utf-8");
		fs.writeFileSync(constitutionPath, "# my constitution\n", "utf-8");
		fs.writeFileSync(workerPath, "# my worker stub\n", "utf-8");
		fs.writeFileSync(depsPath, '{\n  "version": 1,\n  "tasks": {\n    "SP-002": ["SP-001"]\n  }\n}\n', "utf-8");
		const before = {
			context: fs.readFileSync(contextPath, "utf-8"),
			constitution: fs.readFileSync(constitutionPath, "utf-8"),
			worker: fs.readFileSync(workerPath, "utf-8"),
			deps: fs.readFileSync(depsPath, "utf-8"),
		};

		const result = runInitRepair(projectRoot, {});
		assert.equal(result.ok, true);
		assert.equal(fs.readFileSync(contextPath, "utf-8"), before.context);
		assert.equal(fs.readFileSync(constitutionPath, "utf-8"), before.constitution);
		assert.equal(fs.readFileSync(workerPath, "utf-8"), before.worker);
		assert.equal(fs.readFileSync(depsPath, "utf-8"), before.deps);

		for (const relPath of [
			`${DEFAULT_TASKS_ROOT}/CONTEXT.md`,
			"docs/constitution.md",
			".spine/agents/worker.md",
			`${DEFAULT_TASKS_ROOT}/dependencies.json`,
		]) {
			const action = result.actions.find((a) => a.path === relPath);
			assert.ok(action, `expected an action for ${relPath}`);
			assert.equal(action.action, "skip");
		}
		assert.ok(fs.statSync(configPath).isFile());
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});

test("repair recreates missing scaffold files and appends missing gitignore entries", async () => {
	const { projectRoot } = await seedProject();
	try {
		fs.rmSync(path.join(projectRoot, ".spine", "agents"), { recursive: true, force: true });
		fs.rmSync(path.join(projectRoot, RULES_PROFILE_REL_PATH), { force: true });
		fs.rmSync(path.join(projectRoot, DEFAULT_TASKS_ROOT, "CONTEXT.md"), { force: true });
		fs.rmSync(path.join(projectRoot, DEFAULT_TASKS_ROOT, "dependencies.json"), { force: true });
		fs.rmSync(path.join(projectRoot, "docs", "constitution.md"), { force: true });
		fs.writeFileSync(path.join(projectRoot, ".gitignore"), "node_modules\n", "utf-8");

		const result = runInitRepair(projectRoot, {});
		assert.equal(result.ok, true);

		// Agent stubs come back from the same templates init uses.
		for (const { templateKey, destName } of AGENT_STUB_FILES) {
			const stubPath = path.join(projectRoot, ".spine", "agents", destName);
			assert.ok(fs.existsSync(stubPath), `${destName} recreated`);
			assert.equal(
				fs.readFileSync(stubPath, "utf-8"),
				fs.readFileSync(TEMPLATE_PATHS.agents[templateKey], "utf-8"),
			);
		}
		assert.ok(fs.existsSync(path.join(projectRoot, RULES_PROFILE_REL_PATH)));
		assert.ok(fs.existsSync(path.join(projectRoot, DEFAULT_TASKS_ROOT, "CONTEXT.md")));
		assert.ok(fs.existsSync(path.join(projectRoot, "docs", "constitution.md")));
		const depsPath = path.join(projectRoot, DEFAULT_TASKS_ROOT, "dependencies.json");
		assert.deepEqual(readConfig(depsPath), { version: 1, tasks: {} });

		const gitignoreAction = result.actions.find((a) => a.path === ".gitignore");
		assert.ok(gitignoreAction);
		assert.equal(gitignoreAction.action, "update");
		const gitignoreLines = fs
			.readFileSync(path.join(projectRoot, ".gitignore"), "utf-8")
			.split(/\r?\n/)
			.map((line) => line.trim());
		for (const entry of SPINE_GITIGNORE_ENTRIES) {
			assert.ok(gitignoreLines.includes(entry));
		}
		assert.ok(gitignoreLines.includes("node_modules"), "existing gitignore content is preserved");
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});

test("second repair run reports nothing to do (idempotent)", async () => {
	const { projectRoot, configPath } = await seedProject();
	try {
		const first = runInitRepair(projectRoot, {});
		assert.equal(first.ok, true);
		const configAfterFirst = fs.readFileSync(configPath, "utf-8");

		const second = runInitRepair(projectRoot, {});
		assert.equal(second.ok, true);
		assert.equal(second.upToDate, true);
		assert.deepEqual(second.addedKeys, []);
		assert.equal(fs.readFileSync(configPath, "utf-8"), configAfterFirst, "config not rewritten");
		for (const action of second.actions) {
			assert.notEqual(action.action, "create");
			assert.notEqual(action.action, "update");
			assert.notEqual(action.action, "overwrite");
		}
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});

test("--repair --dry-run plans changes but writes nothing", async () => {
	const { projectRoot, configPath } = await seedProject();
	try {
		const configBefore = fs.readFileSync(configPath, "utf-8");
		fs.rmSync(path.join(projectRoot, ".spine", "agents", "reviewer.md"), { force: true });
		fs.rmSync(path.join(projectRoot, DEFAULT_TASKS_ROOT, "CONTEXT.md"), { force: true });
		fs.rmSync(path.join(projectRoot, "docs", "constitution.md"), { force: true });
		const gitignoreBefore = fs.readFileSync(path.join(projectRoot, ".gitignore"), "utf-8");

		const result = runInit(projectRoot, ["--repair", "--dry-run"]);
		assert.equal(result.ok, true);
		assert.equal(result.dryRun, true);
		assert.equal(result.repair, true);
		assert.equal(result.upToDate, false);
		assert.ok(result.actions.some((a) => a.action === "create"));
		assert.ok(result.addedKeys.length > 0, "dry run still reports the keys it would add");

		assert.equal(fs.readFileSync(configPath, "utf-8"), configBefore, "config untouched");
		assert.equal(fs.readFileSync(path.join(projectRoot, ".gitignore"), "utf-8"), gitignoreBefore);
		assert.equal(fs.existsSync(path.join(projectRoot, ".spine", "agents", "reviewer.md")), false);
		assert.equal(fs.existsSync(path.join(projectRoot, DEFAULT_TASKS_ROOT, "CONTEXT.md")), false);
		assert.equal(fs.existsSync(path.join(projectRoot, "docs", "constitution.md")), false);
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});

test("runInit rejects --repair --force without writing anything", async () => {
	const { projectRoot, configPath } = await seedProject();
	try {
		const configBefore = fs.readFileSync(configPath, "utf-8");
		const result = runInit(projectRoot, ["--repair", "--force"]);
		assert.equal(result.ok, false);
		assert.equal(result.exitCode, 1);
		assert.match(result.error, /--repair/);
		assert.match(result.error, /--force/);
		assert.equal(fs.readFileSync(configPath, "utf-8"), configBefore);
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});

test("repair on an already-invalid config fails closed with the validation message", async () => {
	const { projectRoot, configPath } = await seedProject();
	try {
		const broken = readConfig(configPath);
		broken.lanes.maxParallel = 0;
		const brokenRaw = `${JSON.stringify(broken, null, 2)}\n`;
		fs.writeFileSync(configPath, brokenRaw, "utf-8");

		const result = runInitRepair(projectRoot, {});
		assert.equal(result.ok, false);
		assert.equal(result.exitCode, 1);
		assert.equal(result.error, "lanes.maxParallel must be a number >= 1");
		assert.equal(fs.readFileSync(configPath, "utf-8"), brokenRaw, "nothing written");
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});

test("repair on an unparseable config fails closed without writing", async () => {
	const { projectRoot, configPath } = await seedProject();
	try {
		fs.writeFileSync(configPath, "{ not json", "utf-8");
		const result = runInitRepair(projectRoot, {});
		assert.equal(result.ok, false);
		assert.match(result.error, /not valid JSON/);
		assert.equal(fs.readFileSync(configPath, "utf-8"), "{ not json");
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});

test("runInitRepair without a config errors and points at spine init", async () => {
	const projectRoot = await createFixture();
	try {
		const result = runInitRepair(projectRoot, {});
		assert.equal(result.ok, false);
		assert.match(result.error, /not initialized/i);
		assert.match(result.error, /spine init/);
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});

test("planConfigRepair is a pure add-only merge that strips _examples", () => {
	const existing = {
		configVersion: 1,
		project: { name: "keep-me" },
		contract: { mode: "optional" },
		standards: ["custom-rule"],
		scalar: 42,
		_examples: { note: "stale template docs" },
	};
	const template = {
		configVersion: 1,
		project: { name: "my-project", description: "" },
		contract: { mode: "required", legacyTaskIdPrefixes: ["TP-"] },
		standards: ["docs/constitution.md"],
		waves: { maxTasks: 4, maxWeight: 6, mode: "split" },
		handoff: { path: ".spine/handoff.md", autoWriteOn: [] },
		_examples: { note: "template docs" },
	};
	const existingSnapshot = structuredClone(existing);

	const { next, addedKeys } = planConfigRepair(existing, template);

	// Pure: the input object is not mutated.
	assert.deepEqual(existing, existingSnapshot);

	// Existing values win everywhere.
	assert.equal(next.project.name, "keep-me");
	assert.equal(next.contract.mode, "optional");
	assert.deepEqual(next.standards, ["custom-rule"]);
	assert.equal(next.scalar, 42);

	// Only missing keys are added, with dotted paths (template walk order).
	assert.deepEqual(addedKeys, [
		"project.description",
		"contract.legacyTaskIdPrefixes",
		"waves",
		"handoff",
	]);
	assert.deepEqual(next.contract.legacyTaskIdPrefixes, ["TP-"]);
	assert.deepEqual(next.waves, { maxTasks: 4, maxWeight: 6, mode: "split" });
	assert.deepEqual(next.handoff, { path: ".spine/handoff.md", autoWriteOn: [] });

	// _examples never survives.
	assert.equal("_examples" in next, false);
});

test("planConfigRepair keeps an existing scalar over a template object (no type clobber)", () => {
	const existing = { configVersion: 1, lanes: 3 };
	const template = { configVersion: 1, lanes: { maxParallel: 3, fileScopeMode: "strict" } };
	const { next, addedKeys } = planConfigRepair(existing, template);
	assert.equal(next.lanes, 3, "existing scalar wins, no deep merge into it");
	assert.deepEqual(addedKeys, []);
});

test("repair honors the config's own paths.tasksRoot for scaffold files", async () => {
	const { projectRoot, configPath } = await seedProject();
	try {
		const config = readConfig(configPath);
		config.paths.tasksRoot = "custom-tasks";
		fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf-8");

		const result = runInitRepair(projectRoot, {});
		assert.equal(result.ok, true);
		assert.equal(result.tasksRoot, "custom-tasks");
		assert.ok(fs.existsSync(path.join(projectRoot, "custom-tasks", "CONTEXT.md")));
		assert.ok(fs.existsSync(path.join(projectRoot, "custom-tasks", "dependencies.json")));
		const contextAction = result.actions.find((a) => a.path === "custom-tasks/CONTEXT.md");
		assert.ok(contextAction);
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});
