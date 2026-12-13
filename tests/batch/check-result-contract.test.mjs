/**
 * Contract change-list unknown (#361 / SP-951).
 *
 * A failed or timed-out contract change-list probe (`git diff --name-only HEAD`,
 * or the committed-range probe) must be represented as CheckResult `unknown`
 * — never as a silent empty list. `fileScopeMustChange` and
 * `fileScopeMustNotChange` cannot pass on that unknown list, and the unknown
 * is journaled as `check.unknown` `{ check, site, error }` when batch context
 * is present. The #309 must-not-change fail-closed messages stay intact.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import test from "node:test";

import { verifyContract } from "../../src/batch/contract-verify.mjs";
import { journalPath } from "../../src/batch/journal.mjs";

function runGit(cwd, args) {
	return execFileSync("git", args, { cwd, encoding: "utf-8" });
}

async function withGitRepoNoCommits(run) {
	const worktreePath = await mkdtemp(path.join(os.tmpdir(), "spine-checkresult-norev-"));
	try {
		// git init without commits: `git diff --name-only HEAD` fails deterministically
		// (no HEAD revision) even when the tmpdir happens to sit inside a parent repo.
		runGit(worktreePath, ["init"]);
		await run(worktreePath);
	} finally {
		await rmFixture(worktreePath);
	}
}

async function withGitRepoNoMainBranch(run) {
	const worktreePath = await mkdtemp(path.join(os.tmpdir(), "spine-checkresult-nomain-"));
	try {
		// Repo with commits but NO `main` branch: the committed-range probe
		// `git diff --name-only main...HEAD` fails deterministically while the
		// uncommitted `git diff --name-only HEAD` succeeds (clean worktree).
		runGit(worktreePath, ["init"]);
		runGit(worktreePath, ["config", "user.email", "test@example.com"]);
		runGit(worktreePath, ["config", "user.name", "Test User"]);
		fs.mkdirSync(path.join(worktreePath, "docs"), { recursive: true });
		fs.writeFileSync(path.join(worktreePath, "docs", "kept.md"), "committed", "utf-8");
		runGit(worktreePath, ["add", "-A"]);
		runGit(worktreePath, ["commit", "-m", "init"]);
		runGit(worktreePath, ["branch", "-M", "master"]);
		await run(worktreePath);
	} finally {
		await rmFixture(worktreePath);
	}
}

async function withGitRepoHealthy(run) {
	const worktreePath = await mkdtemp(path.join(os.tmpdir(), "spine-checkresult-ok-"));
	try {
		runGit(worktreePath, ["init"]);
		runGit(worktreePath, ["config", "user.email", "test@example.com"]);
		runGit(worktreePath, ["config", "user.name", "Test User"]);
		fs.mkdirSync(path.join(worktreePath, "docs"), { recursive: true });
		fs.writeFileSync(path.join(worktreePath, "docs", "kept.md"), "base", "utf-8");
		runGit(worktreePath, ["add", "-A"]);
		runGit(worktreePath, ["commit", "-m", "init"]);
		runGit(worktreePath, ["branch", "-M", "main"]);
		// Uncommitted modification on a tracked file: the HEAD diff is healthy
		// and lists it, so a matching must-change pattern passes normally.
		fs.writeFileSync(path.join(worktreePath, "docs", "kept.md"), "changed", "utf-8");
		await run(worktreePath);
	} finally {
		await rmFixture(worktreePath);
	}
}

async function withJournalRoot(run) {
	const projectRoot = await mkdtemp(path.join(os.tmpdir(), "spine-checkresult-journal-"));
	const batchId = "batch-checkresult-test";
	try {
		await run(projectRoot, batchId);
	} finally {
		await rmFixture(projectRoot);
	}
}

/**
 * @param {string} projectRoot
 * @param {string} batchId
 */
function readJournalEvents(projectRoot, batchId) {
	const filePath = journalPath(projectRoot, batchId);
	if (!fs.existsSync(filePath)) return [];
	return fs
		.readFileSync(filePath, "utf-8")
		.split("\n")
		.filter((line) => line.trim() !== "")
		.map((line) => JSON.parse(line));
}

/**
 * Fixture teardown. `maxRetries` absorbs the transient ENOTEMPTY that happens
 * when an external git watcher (trace2 git-ai daemon configured via global
 * gitconfig) touches fixture .git dirs asynchronously while rm is walking them.
 * @param {string} dirPath
 */
async function rmFixture(dirPath) {
	await rm(dirPath, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}

test("failed uncommitted change-list probe is unknown, not [] — must-change fails closed and journals check.unknown (#361)", async () => {
	await withGitRepoNoCommits(async (worktreePath) => {
		await withJournalRoot(async (projectRoot, batchId) => {
			const result = await verifyContract(worktreePath, {
				testCommand: "true",
				fileScopeMustChange: ["src/**"],
				fileScopeMustNotChange: [],
				artifactsMustExist: [],
			}, {
				projectRoot,
				batchId,
				taskId: "SP-951",
				contract: { testRetries: 0 },
			});

			assert.equal(result.ok, false, JSON.stringify(result.checks));

			const mustChangeCheck = result.checks.find(
				(check) => check.field === "fileScopeMustChange",
			);
			assert.ok(mustChangeCheck, "expected a fileScopeMustChange check");
			assert.equal(mustChangeCheck.ok, false);
			assert.equal(mustChangeCheck.status, "unknown", "unknown probe must surface status unknown, not an empty-list miss");
			assert.match(mustChangeCheck.message, /change-list collection is unknown/);
			assert.match(mustChangeCheck.message, /uncommitted/);
			assert.match(mustChangeCheck.message, /git diff --name-only HEAD failed/);
			assert.match(mustChangeCheck.message, /#361/);
			assert.ok(
				!mustChangeCheck.message.includes("no changed file matched"),
				"unknown list must not be reported as a plain pattern miss",
			);

			// The unknown is journaled when batch context exists.
			const events = readJournalEvents(projectRoot, batchId);
			const unknownEvents = events.filter((event) => event.type === "check.unknown");
			assert.equal(unknownEvents.length, 1, `expected one check.unknown event, got: ${JSON.stringify(events.map((e) => e.type))}`);
			const event = unknownEvents[0];
			assert.equal(event.taskId, "SP-951");
			assert.equal(event.payload.check, "contract.change_list");
			assert.equal(event.payload.site, "uncommitted");
			assert.match(String(event.payload.error), /git diff --name-only HEAD failed/);
		});
	});
});

test("failed committed change-list probe is unknown — must-change cannot pass on the unknown list (#361)", async () => {
	await withGitRepoNoMainBranch(async (worktreePath) => {
		await withJournalRoot(async (projectRoot, batchId) => {
			// Clean worktree: the uncommitted HEAD diff is healthy; only the
			// committed-range probe fails (no `main`). The committed `docs/kept.md`
			// would be invisible either way (swallowed []), so must-change must
			// fail as UNKNOWN — "could not inspect", not "pattern unmatched".
			const result = await verifyContract(worktreePath, {
				testCommand: "true",
				fileScopeMustChange: ["docs/**"],
				fileScopeMustNotChange: [".review/**"],
				artifactsMustExist: [],
			}, {
				projectRoot,
				batchId,
				taskId: "SP-951",
				contract: { testRetries: 0 },
			});

			assert.equal(result.ok, false, JSON.stringify(result.checks));

			const mustChangeCheck = result.checks.find(
				(check) => check.field === "fileScopeMustChange",
			);
			assert.ok(mustChangeCheck, "expected a fileScopeMustChange check");
			assert.equal(mustChangeCheck.ok, false);
			assert.equal(mustChangeCheck.status, "unknown");
			assert.match(mustChangeCheck.message, /change-list collection is unknown/);
			assert.match(mustChangeCheck.message, /committed/);
			assert.match(mustChangeCheck.message, /main\.\.\.HEAD failed/);

			// Must-not-change keeps its #309 fail-closed behavior alongside.
			const mustNotChangeCheck = result.checks.find(
				(check) => check.field === "fileScopeMustNotChange",
			);
			assert.ok(mustNotChangeCheck, "expected a fileScopeMustNotChange check");
			assert.equal(mustNotChangeCheck.ok, false);
			assert.match(mustNotChangeCheck.message, /main\.\.\.HEAD failed/);
			assert.match(mustNotChangeCheck.message, /#309/);

			const events = readJournalEvents(projectRoot, batchId);
			const unknownEvents = events.filter((event) => event.type === "check.unknown");
			const sites = unknownEvents.map((event) => event.payload.site).sort();
			assert.deepEqual(sites, ["committed"]);
			assert.match(String(unknownEvents[0].payload.error), /main\.\.\.HEAD failed/);
		});
	});
});

test("healthy change list does not journal check.unknown and must-change passes normally (#361)", async () => {
	await withGitRepoHealthy(async (worktreePath) => {
		await withJournalRoot(async (projectRoot, batchId) => {
			const result = await verifyContract(worktreePath, {
				testCommand: "true",
				fileScopeMustChange: ["docs/**"],
				fileScopeMustNotChange: [],
				artifactsMustExist: [],
			}, {
				projectRoot,
				batchId,
				taskId: "SP-951",
				contract: { testRetries: 0 },
			});

			assert.equal(result.ok, true, JSON.stringify(result.checks));

			const mustChangeCheck = result.checks.find(
				(check) => check.field === "fileScopeMustChange",
			);
			assert.ok(mustChangeCheck, "expected a fileScopeMustChange check");
			assert.equal(mustChangeCheck.ok, true);
			assert.notEqual(mustChangeCheck.status, "unknown");

			const events = readJournalEvents(projectRoot, batchId);
			assert.equal(
				events.filter((event) => event.type === "check.unknown").length,
				0,
				"healthy probes must not journal check.unknown",
			);
		});
	});
});
