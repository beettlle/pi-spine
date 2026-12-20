import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import test from "node:test";
import { destroyGitRepo } from "../helpers/git-fixture.mjs";
import { runInit } from "../../bin/spine-init.mjs";
import { loadSpineConfig, validateSpineConfig } from "../../bin/spine-config.mjs";
import {
	checkDependenciesJson,
	checkGitClean,
	checkTasksRoot,
	checkTasksValidate,
	checkWorktreeSetupHook,
} from "../../bin/spine-preflight.mjs";
import { validatePrompt } from "../../src/tasks/packet/validate-prompt.mjs";

const FIXTURE_PROMPT_PATH = path.join(
	import.meta.dirname,
	"..",
	"fixtures",
	"greenfield",
	"SP-001-hello",
	"PROMPT.md",
);
const FLUTTER_HOOK_REL = "scripts/spine-worktree-setup-flutter.sh";
/** The six preflight aspects under test — ids as produced by the check functions. */
const CHECK_IDS = [
	"config",
	"tasks-root",
	"dependencies-json",
	"tasks-validate",
	"git-clean",
	"worktree-setup-hook",
];

function writeNpmMarkerFiles(projectRoot) {
	const packageJson = {
		name: "greenfield-npm",
		version: "0.1.0",
		private: true,
		scripts: {
			typecheck: "node --check src/index.mjs",
			test: "node --test",
		},
	};
	fs.writeFileSync(path.join(projectRoot, "package.json"), `${JSON.stringify(packageJson, null, 2)}\n`);
}

function writeFlutterMarkerFiles(projectRoot) {
	const pubspec = [
		"name: greenfield_flutter",
		"description: Greenfield onboarding E2E fixture.",
		"publish_to: none",
		"version: 0.1.0",
		"",
	].join("\n");
	fs.writeFileSync(path.join(projectRoot, "pubspec.yaml"), pubspec);
}

/**
 * Build a fresh greenfield repo the way a real first-use session would:
 * git init, ecosystem marker files, `runInit`, one valid SP-001 packet,
 * `SP-001` registered in dependencies.json, then a single commit.
 *
 * @param {string} prefix mkdtemp prefix
 * @param {{ ecosystem: "npm"|"flutter", commit?: boolean }} options
 * @returns {Promise<{ projectRoot: string, config: any, tasksRoot: string, hints: string[] }>}
 */
async function buildGreenfieldRepo(prefix, options) {
	const { ecosystem, commit = true } = options;
	const projectRoot = await mkdtemp(path.join(os.tmpdir(), prefix));
	try {
		execFileSync("git", ["init", "-b", "main"], { cwd: projectRoot, stdio: "ignore" });
		execFileSync("git", ["config", "user.email", "greenfield-e2e@example.com"], {
			cwd: projectRoot,
			stdio: "ignore",
		});
		execFileSync("git", ["config", "user.name", "Greenfield E2E"], {
			cwd: projectRoot,
			stdio: "ignore",
		});

		if (ecosystem === "npm") {
			writeNpmMarkerFiles(projectRoot);
		} else {
			writeFlutterMarkerFiles(projectRoot);
		}

		const initResult = runInit(projectRoot);
		assert.equal(initResult.ok, true, `runInit failed: ${initResult.error ?? "unknown"}`);
		const tasksRoot = /** @type {string} */ (initResult.tasksRoot);
		const hints = /** @type {string[]} */ (initResult.hints ?? []);

		const depsPath = path.join(projectRoot, tasksRoot, "dependencies.json");
		assert.equal(fs.existsSync(depsPath), true, "init must write dependencies.json (SP-958)");

		const packetDir = path.join(projectRoot, tasksRoot, "SP-001-hello");
		fs.mkdirSync(packetDir, { recursive: true });
		fs.copyFileSync(FIXTURE_PROMPT_PATH, path.join(packetDir, "PROMPT.md"));

		const deps = JSON.parse(fs.readFileSync(depsPath, "utf-8"));
		deps.tasks["SP-001"] = [];
		fs.writeFileSync(depsPath, `${JSON.stringify(deps, null, 2)}\n`);

		if (commit) {
			execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
			execFileSync("git", ["commit", "-m", "greenfield onboarding"], {
				cwd: projectRoot,
				stdio: "ignore",
			});
		}

		return { projectRoot, config: initResult.config, tasksRoot, hints };
	} catch (err) {
		await destroyGitRepo(projectRoot);
		throw err;
	}
}

/**
 * Run the pi-free preflight aspects. `config` has no dedicated check function —
 * it is the load+validate pair every real check starts from.
 *
 * @param {string} projectRoot
 */
function collectGreenfieldPreflightChecks(projectRoot) {
	const configResult = loadSpineConfig(projectRoot);
	const configOk =
		configResult.config != null &&
		configResult.error == null &&
		validateSpineConfig(configResult.config) == null;
	const ctx = { projectRoot, configResult };
	return [
		{
			id: "config",
			ok: configOk,
			message: configOk
				? "spine config loads and validates"
				: `spine config invalid: ${configResult.error?.message ?? "unknown"}`,
		},
		checkTasksRoot(ctx),
		checkDependenciesJson(ctx),
		checkTasksValidate(ctx),
		checkGitClean(ctx),
		checkWorktreeSetupHook(ctx),
	];
}

/**
 * @param {Array<{ id: string, ok: boolean, message: string }>} checks
 */
function assertAllChecksPass(checks) {
	assert.deepEqual(
		checks.map((check) => check.id),
		CHECK_IDS,
	);
	for (const check of checks) {
		assert.equal(check.ok, true, `preflight check ${check.id} failed: ${check.message}`);
	}
}

test("greenfield fixture packet passes validatePrompt under contract.mode required", () => {
	const markdown = fs.readFileSync(FIXTURE_PROMPT_PATH, "utf-8");
	const validation = validatePrompt(markdown, { contract: { mode: "required" } });
	assert.deepEqual(validation.errors, []);
	assert.equal(validation.ok, true);
	assert.equal(validation.prompt.taskId, "SP-001");
});

test("npm greenfield onboarding: init, first packet, commit, preflight all pass", async () => {
	const { projectRoot, config } = await buildGreenfieldRepo("greenfield-e2e-npm-", {
		ecosystem: "npm",
	});
	try {
		// Detected base branch (SP-969) and npm testing commands (SP-962).
		assert.equal(config.baseBranch, "main");
		assert.equal(config.testing.build, "npm run typecheck");
		assert.equal(config.testing.test, "npm test");
		assert.equal(
			fs.existsSync(path.join(projectRoot, FLUTTER_HOOK_REL)),
			false,
			"npm repo must not get the Flutter worktree setup hook",
		);
		assertAllChecksPass(collectGreenfieldPreflightChecks(projectRoot));
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("flutter greenfield onboarding: init, first packet, commit, preflight all pass", async () => {
	const { projectRoot, config, hints } = await buildGreenfieldRepo("greenfield-e2e-flutter-", {
		ecosystem: "flutter",
	});
	try {
		assert.equal(config.baseBranch, "main");
		// SP-962 ships allowlist-gated detection: `flutter` is not in
		// ALLOWED_EVIDENCE_EXECUTABLES, so the detected candidates degrade to
		// empty testing.* plus `spine settings set` hints (writing them would
		// fail every integrate gate). The hints prove flutter detection ran.
		assert.equal(config.testing.build, "");
		assert.equal(config.testing.test, "");
		assert.ok(
			hints.some((hint) => hint.includes('spine settings set testing.build "flutter analyze"')),
			"expected flutter build detection hint",
		);
		assert.ok(
			hints.some((hint) => hint.includes('spine settings set testing.test "flutter test"')),
			"expected flutter test detection hint",
		);
		assert.equal(
			fs.existsSync(path.join(projectRoot, FLUTTER_HOOK_REL)),
			true,
			"flutter repo must get the worktree setup hook",
		);
		assertAllChecksPass(collectGreenfieldPreflightChecks(projectRoot));
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("git-clean preflight fails when the onboarding commit is skipped", async () => {
	const { projectRoot } = await buildGreenfieldRepo("greenfield-e2e-dirty-", {
		ecosystem: "npm",
		commit: false,
	});
	try {
		const gitClean = checkGitClean({ projectRoot });
		assert.equal(gitClean.ok, false, "uncommitted onboarding work must fail git-clean");
		assert.match(gitClean.message, /uncommitted change/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
