// @ts-nocheck
/**
 * Optional File Scope allow-list enforcement (SP-953 / #360, partial).
 *
 * `contract.enforceFileScope` = `warn` | `fail` inspects lane paths **added**
 * (git status A) during contract verification and flags additions outside the
 * task's declared `## File Scope` section. Off by default; `warn` records
 * extras without failing, `fail` fails the contract. Unknown change-list or
 * unknown declared-scope inspection fails closed in both modes (#361/SP-951).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import test from "node:test";

import { verifyContract } from "../../src/batch/contract-verify.mjs";
import { parseContract } from "../../src/tasks/packet/parse-prompt.mjs";
import { destroyGitRepo } from "../helpers/git-fixture.mjs";
import {
	buildFileScopeEnforcementCheck,
	listAddedLanePaths,
	readDeclaredFileScopePaths,
	resolveFileScopeEnforcementMode,
} from "../../src/batch/contract-file-scope.mjs";

const PROMPT_WITH_SCOPE = [
	"# Task: SP-953-T — Enforcement fixture",
	"",
	"## File Scope",
	"",
	"- `src/allowed.mjs`",
	"- `lib/`",
	"",
	"## Contract",
	"",
	"| Field | Value |",
	"|-------|-------|",
	"| testCommand | true |",
	"",
].join("\n");

const parsedScopeContract = parseContract(PROMPT_WITH_SCOPE);

/**
 * Git repo on `main` with one initial commit, a `task/enforce` lane branch, a
 * task folder with PROMPT.md (committed on the base before branching — the
 * real engine stages the packet before workers start), and lane commits
 * produced by `stageLaneFiles`.
 */
async function withEnforcementRepo(run) {
	const worktreePath = await mkdtemp(path.join(os.tmpdir(), "spine-fs-enforce-"));
	try {
		runGit(worktreePath, ["init"]);
		runGit(worktreePath, ["config", "user.email", "test@example.com"]);
		runGit(worktreePath, ["config", "user.name", "Test User"]);
		runGit(worktreePath, ["checkout", "-b", "main"]);

		// Task packet pre-exists on the base branch (engine stages it pre-lane).
		const taskFolder = path.join(worktreePath, "spine-tasks", "SP-953-T");
		fs.mkdirSync(taskFolder, { recursive: true });
		fs.writeFileSync(path.join(taskFolder, "PROMPT.md"), PROMPT_WITH_SCOPE, "utf-8");

		fs.writeFileSync(path.join(worktreePath, "README.md"), "init\n", "utf-8");
		runGit(worktreePath, ["add", "-A"]);
		runGit(worktreePath, ["commit", "-m", "init"]);
		runGit(worktreePath, ["checkout", "-b", "task/enforce"]);

		const stageLaneFiles = (files) => {
			for (const [relative, content] of Object.entries(files)) {
				const filePath = path.join(worktreePath, relative);
				fs.mkdirSync(path.dirname(filePath), { recursive: true });
				fs.writeFileSync(filePath, content, "utf-8");
			}
			runGit(worktreePath, ["add", "-A"]);
			runGit(worktreePath, ["commit", "-m", "lane work"]);
		};

		await run(worktreePath, taskFolder, stageLaneFiles);
	} finally {
		// SP-685 teardown pattern: retries + tolerates residual ENOTEMPTY from the
		// trace2 git-ai daemon, which asynchronously appends <repo>/.git/ai logs
		// while fs.rm is walking the fixture.
		await destroyGitRepo(worktreePath);
	}
}

/** Repo with no commits: every committed-range and HEAD diff probe fails (unknown). */
async function withGitRepoNoCommits(run) {
	const worktreePath = await mkdtemp(path.join(os.tmpdir(), "spine-fs-unknown-"));
	try {
		runGit(worktreePath, ["init"]);
		runGit(worktreePath, ["config", "user.email", "test@example.com"]);
		runGit(worktreePath, ["config", "user.name", "Test User"]);
		return await run(worktreePath);
	} finally {
		// See withEnforcementRepo: git-ai daemon writes race bare fs.rm teardown.
		await destroyGitRepo(worktreePath);
	}
}

function runGit(cwd, args) {
	execFileSync("git", args, { cwd, stdio: "ignore" });
}

function enforcementCheck(result) {
	return result.checks.find((check) => check.field === "contract.enforceFileScope");
}

test("resolveFileScopeEnforcementMode is exact-match warn/fail, null otherwise", () => {
	assert.equal(resolveFileScopeEnforcementMode(undefined), null);
	assert.equal(resolveFileScopeEnforcementMode({}), null);
	assert.equal(resolveFileScopeEnforcementMode({ enforceFileScope: undefined }), null);
	assert.equal(resolveFileScopeEnforcementMode({ enforceFileScope: null }), null);
	assert.equal(resolveFileScopeEnforcementMode({ enforceFileScope: "" }), null);
	assert.equal(resolveFileScopeEnforcementMode({ enforceFileScope: "warn" }), "warn");
	assert.equal(resolveFileScopeEnforcementMode({ enforceFileScope: "fail" }), "fail");
	// Garbage stays neutral-off at runtime; config load rejects it fail-closed.
	assert.equal(resolveFileScopeEnforcementMode({ enforceFileScope: "enforce" }), null);
});

test("readDeclaredFileScopePaths parses packet bullets and fails closed unreadable", () => {
	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "spine-fs-declared-"));
	try {
		const taskFolder = path.join(tmpDir, "SP-X");
		fs.mkdirSync(taskFolder, { recursive: true });
		fs.writeFileSync(path.join(taskFolder, "PROMPT.md"), PROMPT_WITH_SCOPE, "utf-8");
		const declared = readDeclaredFileScopePaths(taskFolder);
		assert.equal(declared.status, "pass");
		assert.deepEqual(declared.detail.paths, ["src/allowed.mjs", "lib/"]);

		assert.equal(readDeclaredFileScopePaths(undefined).status, "unknown");
		assert.equal(readDeclaredFileScopePaths("").status, "unknown");
		assert.equal(readDeclaredFileScopePaths(path.join(tmpDir, "missing")).status, "unknown");
	} finally {
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
});

test("listAddedLanePaths collects added paths only, unknown on failed probe", async () => {
	await withEnforcementRepo(async (worktreePath, _taskFolder, stageLaneFiles) => {
		stageLaneFiles({
			"src/allowed.mjs": "export const a = 1;\n",
			"lib/nested.mjs": "export const b = 2;\n",
			"stray.md": "out of scope\n",
		});
		// Modify a pre-existing file: M status must not appear as added.
		fs.appendFileSync(path.join(worktreePath, "README.md"), "modified\n", "utf-8");

		const added = await listAddedLanePaths(worktreePath, "main");
		assert.equal(added.status, "pass");
		assert.deepEqual(added.detail.paths, ["lib/nested.mjs", "src/allowed.mjs", "stray.md"]);

		const noCommits = await withGitRepoNoCommits(async (emptyPath) => {
			const unknown = await listAddedLanePaths(emptyPath, "main");
			assert.equal(unknown.status, "unknown");
			assert.ok(unknown.error.length > 0);
			return unknown;
		});
		assert.equal(noCommits.status, "unknown");
	});
});

test("enforcement off by default — no enforceFileScope check appended", async () => {
	await withEnforcementRepo(async (worktreePath, taskFolder, stageLaneFiles) => {
		stageLaneFiles({ "stray.md": "out of scope\n" });
		const result = await verifyContract(worktreePath, parsedScopeContract, {
			taskFolder,
			baseBranch: "main",
		});
		assert.equal(result.ok, true);
		assert.equal(enforcementCheck(result), undefined);
	});
});

test("warn records added out-of-scope paths and still passes", async () => {
	await withEnforcementRepo(async (worktreePath, taskFolder, stageLaneFiles) => {
		stageLaneFiles({ "stray.md": "out of scope\n" });
		const result = await verifyContract(worktreePath, parsedScopeContract, {
			taskFolder,
			baseBranch: "main",
			contract: { enforceFileScope: "warn" },
		});
		const check = enforcementCheck(result);
		assert.ok(check, "expected enforceFileScope check");
		assert.equal(check.ok, true, "warn must not fail the contract");
		assert.equal(result.ok, true);
		assert.match(check.message, /warn/);
		assert.match(check.message, /stray\.md/);
	});
});

test("fail fails the contract on added out-of-scope path", async () => {
	await withEnforcementRepo(async (worktreePath, taskFolder, stageLaneFiles) => {
		stageLaneFiles({ "stray.md": "out of scope\n" });
		const result = await verifyContract(worktreePath, parsedScopeContract, {
			taskFolder,
			baseBranch: "main",
			contract: { enforceFileScope: "fail" },
		});
		const check = enforcementCheck(result);
		assert.ok(check, "expected enforceFileScope check");
		assert.equal(check.ok, false);
		assert.equal(result.ok, false);
		assert.match(check.message, /stray\.md/);
	});
});

test("fail passes when every added path is within declared File Scope", async () => {
	await withEnforcementRepo(async (worktreePath, taskFolder, stageLaneFiles) => {
		stageLaneFiles({
			"src/allowed.mjs": "export const a = 1;\n",
			"lib/nested.mjs": "export const b = 2;\n",
		});
		const result = await verifyContract(worktreePath, parsedScopeContract, {
			taskFolder,
			baseBranch: "main",
			contract: { enforceFileScope: "fail" },
		});
		const check = enforcementCheck(result);
		assert.ok(check, "expected enforceFileScope check");
		assert.equal(check.ok, true);
		assert.equal(result.ok, true);
	});
});

test("modified pre-existing files outside scope are not treated as added", async () => {
	await withEnforcementRepo(async (worktreePath, taskFolder, _stageLaneFiles) => {
		fs.appendFileSync(path.join(worktreePath, "README.md"), "modified on lane\n", "utf-8");
		runGit(worktreePath, ["add", "-A"]);
		runGit(worktreePath, ["commit", "-m", "modify readme"]);

		const result = await verifyContract(worktreePath, parsedScopeContract, {
			taskFolder,
			baseBranch: "main",
			contract: { enforceFileScope: "fail" },
		});
		const check = enforcementCheck(result);
		assert.ok(check, "expected enforceFileScope check");
		assert.equal(check.ok, true, "modified-only lane must not trip added-path enforcement");
		assert.equal(result.ok, true);
	});
});

test("unknown change-list fails closed in warn and fail modes", async () => {
	await withGitRepoNoCommits(async (worktreePath) => {
		const taskFolder = path.join(worktreePath, "spine-tasks", "SP-953-T");
		fs.mkdirSync(taskFolder, { recursive: true });
		fs.writeFileSync(path.join(taskFolder, "PROMPT.md"), PROMPT_WITH_SCOPE, "utf-8");

		for (const mode of ["warn", "fail"]) {
			const result = await verifyContract(worktreePath, parsedScopeContract, {
				taskFolder,
				baseBranch: "main",
				contract: { enforceFileScope: mode },
			});
			const check = enforcementCheck(result);
			assert.ok(check, `expected enforceFileScope check (${mode})`);
			assert.equal(check.status, "unknown", mode);
			assert.equal(check.ok, false, `unknown inspection must fail closed (${mode})`);
			assert.equal(result.ok, false, mode);
		}
	});
});

test("missing declared File Scope (no taskFolder) fails closed", async () => {
	await withEnforcementRepo(async (worktreePath, _taskFolder, stageLaneFiles) => {
		stageLaneFiles({ "stray.md": "out of scope\n" });
		for (const mode of ["warn", "fail"]) {
			const check = await buildFileScopeEnforcementCheck(worktreePath, {
				contract: { enforceFileScope: mode },
				baseBranch: "main",
			});
			assert.ok(check, mode);
			assert.equal(check.status, "unknown", mode);
			assert.equal(check.ok, false, mode);
		}
	});
});

test("deny-list and must-change checks still run alongside enforcement", async () => {
	const promptWithDenyList = PROMPT_WITH_SCOPE.replace(
		"| testCommand | true |",
		"| testCommand | true |\n| fileScopeMustNotChange | `README.md` |",
	);
	const parsed = parseContract(promptWithDenyList);

	await withEnforcementRepo(async (worktreePath, taskFolder, _stageLaneFiles) => {
		// Modify the deny-listed pre-existing file: M status — enforcement does
		// not flag it, but fileScopeMustNotChange must still fail the contract.
		fs.appendFileSync(path.join(worktreePath, "README.md"), "forbidden edit\n", "utf-8");
		runGit(worktreePath, ["add", "-A"]);
		runGit(worktreePath, ["commit", "-m", "forbidden edit"]);

		const result = await verifyContract(worktreePath, parsed, {
			taskFolder,
			baseBranch: "main",
			contract: { enforceFileScope: "fail" },
		});

		const mustNotChange = result.checks.find(
			(check) => check.field === "fileScopeMustNotChange" && check.ok === false,
		);
		assert.ok(mustNotChange, "deny-list check must still run and fail");
		const check = enforcementCheck(result);
		assert.ok(check, "expected enforceFileScope check");
		assert.equal(check.ok, true, "modified file is not an added path — enforcement stays clean");
		assert.equal(result.ok, false, "deny-list violation must fail the contract");
	});
});

test("buildFileScopeEnforcementCheck returns null when enforcement is off", async () => {
	await withEnforcementRepo(async (worktreePath, taskFolder) => {
		assert.equal(
			await buildFileScopeEnforcementCheck(worktreePath, {
				taskFolder,
				baseBranch: "main",
			}),
			null,
		);
		assert.equal(
			await buildFileScopeEnforcementCheck(worktreePath, {
				taskFolder,
				baseBranch: "main",
				contract: { mode: "required" },
			}),
			null,
		);
	});
});
