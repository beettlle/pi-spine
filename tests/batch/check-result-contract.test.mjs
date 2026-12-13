/**
 * Contract change-list unknown (#361 / SP-951) — CheckResult typing for
 * verifyContract git probes.
 *
 * A failed or timed-out `git diff --name-only` probe (uncommitted HEAD diff or
 * committed base range) is CheckResult `unknown` with the git error — never an
 * empty list masquerading as "no changes" (#309). File Scope checks cannot pass
 * on that unknown evidence, and the unknown is journaled as `check.unknown`
 * with `{ check, site, error }` when batch context is present.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import test from "node:test";

import { verifyContract } from "../../src/batch/contract-verify.mjs";
import { blocksGate, isPassing } from "../../src/batch/check-result.mjs";
import { readJournalEvents } from "../../src/batch/journal.mjs";

/**
 * Repo with no commits: `git diff --name-only HEAD` fails deterministically
 * (exit 128, no HEAD revision) and the committed `main...HEAD` range fails
 * with it — both probes are unknown.
 */
async function withGitRepoNoCommits(run) {
	const worktreePath = await mkdtemp(path.join(os.tmpdir(), "spine-checkresult-norev-"));
	const projectRoot = await mkdtemp(path.join(os.tmpdir(), "spine-checkresult-root-"));
	try {
		runGit(worktreePath, ["init"]);
		await run(worktreePath, projectRoot);
	} finally {
		await rm(worktreePath, { recursive: true, force: true });
		await rm(projectRoot, { recursive: true, force: true });
	}
}

/**
 * Repo with commits but NO `main` branch: the uncommitted `git diff HEAD`
 * probe succeeds (clean tree) while the committed `main...HEAD` probe fails —
 * isolating a committed-range unknown from an uncommitted one.
 */
async function withGitRepoNoMainBranch(run) {
	const worktreePath = await mkdtemp(path.join(os.tmpdir(), "spine-checkresult-nomain-"));
	const projectRoot = await mkdtemp(path.join(os.tmpdir(), "spine-checkresult-root-"));
	try {
		runGit(worktreePath, ["init"]);
		runGit(worktreePath, ["config", "user.email", "test@example.com"]);
		runGit(worktreePath, ["config", "user.name", "Test User"]);
		fs.writeFileSync(path.join(worktreePath, "README.md"), "init", "utf-8");
		runGit(worktreePath, ["add", "-A"]);
		runGit(worktreePath, ["commit", "-m", "init"]);
		runGit(worktreePath, ["branch", "-M", "master"]);
		await run(worktreePath, projectRoot);
	} finally {
		await rm(worktreePath, { recursive: true, force: true });
		await rm(projectRoot, { recursive: true, force: true });
	}
}

/**
 * Healthy repo: commits on `main` and a clean worktree — both probes pass
 * with empty file lists.
 */
async function withHealthyGitRepo(run) {
	const worktreePath = await mkdtemp(path.join(os.tmpdir(), "spine-checkresult-ok-"));
	const projectRoot = await mkdtemp(path.join(os.tmpdir(), "spine-checkresult-root-"));
	try {
		runGit(worktreePath, ["init"]);
		runGit(worktreePath, ["config", "user.email", "test@example.com"]);
		runGit(worktreePath, ["config", "user.name", "Test User"]);
		fs.writeFileSync(path.join(worktreePath, "README.md"), "init", "utf-8");
		runGit(worktreePath, ["add", "-A"]);
		runGit(worktreePath, ["commit", "-m", "init"]);
		runGit(worktreePath, ["branch", "-M", "main"]);
		await run(worktreePath, projectRoot);
	} finally {
		await rm(worktreePath, { recursive: true, force: true });
		await rm(projectRoot, { recursive: true, force: true });
	}
}

function runGit(cwd, args) {
	execFileSync("git", args, { cwd, stdio: "ignore" });
}

function unknownEvents(projectRoot, batchId) {
	return readJournalEvents(projectRoot, batchId).filter(
		(event) => event.type === "check.unknown",
	);
}

test("failed uncommitted change-list probe is CheckResult unknown, not [] (#361)", async () => {
	await withGitRepoNoCommits(async (worktreePath) => {
		const result = await verifyContract(worktreePath, {
			testCommand: "true",
			fileScopeMustChange: ["src/output/**"],
			fileScopeMustNotChange: [".review/**"],
			artifactsMustExist: [],
		}, { contract: { testRetries: 0 } });

		assert.equal(result.ok, false, JSON.stringify(result.checks));

		// must-not-change keeps the #309 fail-closed copy and carries the typed result.
		const mustNotChange = result.checks.find((check) => check.field === "fileScopeMustNotChange");
		assert.ok(mustNotChange);
		assert.equal(mustNotChange.ok, false);
		assert.match(mustNotChange.message, /git diff --name-only HEAD failed \(exit \d+\)/);
		assert.match(mustNotChange.message, /#309/);
		assert.ok(
			!result.checks.some((check) => check.message.includes("respected")),
			"must-not-change must not be reported respected when the diff failed",
		);
		assert.ok(mustNotChange.result, "expected a CheckResult on the fail-closed check");
		assert.equal(mustNotChange.result.status, "unknown");
		assert.match(mustNotChange.result.error, /git diff --name-only HEAD failed/);

		// must-change cannot pass on the unknown list either — its failure is
		// unknown-typed, not a plain "unmatched" miss (#361).
		const mustChange = result.checks.find((check) => check.field === "fileScopeMustChange");
		assert.ok(mustChange);
		assert.equal(mustChange.ok, false);
		assert.match(mustChange.message, /could not be inspected/);
		assert.match(mustChange.message, /#361/);
		assert.ok(mustChange.result, "expected a CheckResult on the unknown-list failure");
		assert.equal(mustChange.result.status, "unknown");
		assert.match(mustChange.result.error, /git diff --name-only HEAD failed/);

		// CheckResult fail-closed semantics: unknown is neither pass nor gate-clearing.
		assert.equal(isPassing(mustNotChange.result), false);
		assert.equal(blocksGate(mustNotChange.result), true);
		assert.equal(isPassing(mustChange.result), false);
		assert.equal(blocksGate(mustChange.result), true);
	});
});

test("unknown change-list evidence journals check.unknown with check, site and error (#361)", async () => {
	await withGitRepoNoCommits(async (worktreePath, projectRoot) => {
		const batchId = "batch-361-journal";
		const result = await verifyContract(worktreePath, {
			testCommand: "true",
			fileScopeMustChange: ["src/output/**"],
			fileScopeMustNotChange: [".review/**"],
			artifactsMustExist: [],
		}, { projectRoot, batchId, taskId: "SP-951", contract: { testRetries: 0 } });

		assert.equal(result.ok, false);

		const events = unknownEvents(projectRoot, batchId);
		const sites = events.map((event) => event.payload.site).sort();
		assert.deepEqual(sites, ["committed", "uncommitted"]);

		for (const event of events) {
			assert.equal(event.payload.check, "contract_change_list");
			assert.match(event.payload.error, /git diff --name-only .* failed/);
			assert.equal(event.taskId, "SP-951");
			assert.equal(event.batchId, batchId);
		}
		const uncommitted = events.find((event) => event.payload.site === "uncommitted");
		assert.ok(uncommitted);
		assert.match(uncommitted.payload.error, /git diff --name-only HEAD failed/);
		const committed = events.find((event) => event.payload.site === "committed");
		assert.ok(committed);
		assert.match(committed.payload.error, /git diff --name-only main\.\.\.HEAD failed/);
	});
});

test("healthy change-list probes pass without unknown results or check.unknown events (#361)", async () => {
	await withHealthyGitRepo(async (worktreePath, projectRoot) => {
		const batchId = "batch-361-healthy";
		const result = await verifyContract(worktreePath, {
			testCommand: "true",
			fileScopeMustChange: [],
			fileScopeMustNotChange: [".review/**"],
			artifactsMustExist: [],
		}, { projectRoot, batchId, contract: { testRetries: 0 } });

		assert.equal(result.ok, true, JSON.stringify(result.checks));
		for (const check of result.checks) {
			assert.notEqual(check.result?.status, "unknown");
		}
		const mustNotChange = result.checks.find((check) => check.field === "fileScopeMustNotChange");
		assert.ok(mustNotChange);
		assert.equal(mustNotChange.ok, true);
		assert.match(mustNotChange.message, /respected/);
		assert.deepEqual(unknownEvents(projectRoot, batchId), []);
	});
});

test("committed-range unknown alone fails must-not-change and journals only the committed site (#309/#361)", async () => {
	await withGitRepoNoMainBranch(async (worktreePath, projectRoot) => {
		const batchId = "batch-361-committed";
		const result = await verifyContract(worktreePath, {
			testCommand: "true",
			fileScopeMustChange: ["src/output/**"],
			fileScopeMustNotChange: [".review/**"],
			artifactsMustExist: [],
		}, { projectRoot, batchId, baseBranch: "main", contract: { testRetries: 0 } });

		assert.equal(result.ok, false, JSON.stringify(result.checks));

		const mustNotChange = result.checks.find((check) => check.field === "fileScopeMustNotChange");
		assert.ok(mustNotChange);
		assert.equal(mustNotChange.ok, false);
		assert.match(mustNotChange.message, /main\.\.\.HEAD failed/);
		// The uncommitted diff is healthy — the failure is purely the committed range.
		assert.ok(!mustNotChange.message.includes("git diff --name-only HEAD failed"));
		assert.ok(mustNotChange.result);
		assert.equal(mustNotChange.result.status, "unknown");

		// must-change also fails closed on the unknown committed evidence (#361).
		const mustChange = result.checks.find((check) => check.field === "fileScopeMustChange");
		assert.ok(mustChange);
		assert.equal(mustChange.ok, false);
		assert.match(mustChange.message, /could not be inspected/);
		assert.match(mustChange.message, /main\.\.\.HEAD failed/);
		assert.ok(mustChange.result);
		assert.equal(mustChange.result.status, "unknown");

		// Only the failed probe site is journaled — the healthy HEAD diff is not.
		const events = unknownEvents(projectRoot, batchId);
		assert.deepEqual(events.map((event) => event.payload.site), ["committed"]);
	});
});

test("no batch context skips check.unknown journaling while checks still fail closed (#361)", async () => {
	await withGitRepoNoCommits(async (worktreePath, projectRoot) => {
		// projectRoot/batchId deliberately omitted from config: contract
		// verification stays usable outside an active batch.
		const result = await verifyContract(worktreePath, {
			testCommand: "true",
			fileScopeMustChange: [],
			fileScopeMustNotChange: [".review/**"],
			artifactsMustExist: [],
		}, { contract: { testRetries: 0 } });

		assert.equal(result.ok, false);
		const mustNotChange = result.checks.find((check) => check.field === "fileScopeMustNotChange");
		assert.ok(mustNotChange);
		assert.equal(mustNotChange.ok, false);
		assert.match(mustNotChange.message, /#309/);
		// Nothing was written under the isolated project root — journaling is opt-in.
		const sentinel = path.join(projectRoot, ".spine");
		assert.equal(fs.existsSync(sentinel), false);
	});
});
