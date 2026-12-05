import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import test from "node:test";

import {
	ADVISORY_FILE_SCOPE_WORKER_HINT,
	buildWorkerContext,
	buildWorkerContextAsync,
} from "../../src/config/worker-context.mjs";
import {
	ADVISORY_FILE_SCOPE_REVIEWER_HINT,
	buildReviewerContext,
} from "../../src/config/reviewer-context.mjs";
import { mergeLaneToOrch } from "../../src/batch/engine-lanes/merge.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

// --- worker context (SP-909 / #399) ---

test("advisory worker context appends the hint; strict output stays byte-identical", async () => {
	const root = await mkdtemp(path.join(os.tmpdir(), "spine-fs-mode-worker-"));
	try {
		const docA = path.join(root, "docs", "a.md");
		fs.mkdirSync(path.dirname(docA), { recursive: true });
		fs.writeFileSync(docA, "alpha\n", "utf-8");

		const strict = buildWorkerContext({ referenceDocs: ["docs/a.md"] }, root);
		assert.equal(
			strict.text,
			"\n\n## Project standards & reference\n\n--- docs/a.md ---\nalpha\n",
		);
		assert.doesNotMatch(strict.text, /File Scope mode/);

		const advisory = buildWorkerContext(
			{ lanes: { fileScopeMode: "advisory" }, referenceDocs: ["docs/a.md"] },
			root,
		);
		assert.equal(advisory.text, strict.text + ADVISORY_FILE_SCOPE_WORKER_HINT);
		assert.match(advisory.text, /## File Scope mode: advisory/);
		assert.match(advisory.text, /`fileScopeMustNotChange` deny-lists and Contract gates still hold/);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("advisory worker context carries the hint even with no standards configured", async () => {
	const root = await mkdtemp(path.join(os.tmpdir(), "spine-fs-mode-worker-empty-"));
	try {
		assert.equal(buildWorkerContext({}, root).text, "");
		assert.equal(
			buildWorkerContext({ lanes: { fileScopeMode: "advisory" } }, root).text,
			ADVISORY_FILE_SCOPE_WORKER_HINT,
		);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("advisory worker context hint is present in auto mode with cursor rules", async () => {
	const root = await mkdtemp(path.join(os.tmpdir(), "spine-fs-mode-worker-auto-"));
	try {
		const rulesDir = path.join(root, ".cursor", "rules");
		fs.mkdirSync(rulesDir, { recursive: true });
		fs.writeFileSync(
			path.join(rulesDir, "taskplane-worker-cursor.mdc"),
			"---\nalwaysApply: true\n---\n# Worker\n",
			"utf-8",
		);

		const advisory = await buildWorkerContextAsync({
			config: { lanes: { fileScopeMode: "advisory" } },
			projectRoot: root,
			taskFileScope: ["src/worker.mjs"],
		});
		assert.equal(advisory.selection?.mode, "auto");
		assert.ok(advisory.text.endsWith(ADVISORY_FILE_SCOPE_WORKER_HINT));

		const strict = await buildWorkerContextAsync({
			config: {},
			projectRoot: root,
			taskFileScope: ["src/worker.mjs"],
		});
		assert.doesNotMatch(strict.text, /File Scope mode/);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("invalid lanes.fileScopeMode fails closed in worker context", () => {
	assert.throws(
		() => buildWorkerContext({ lanes: { fileScopeMode: "warn" } }, os.tmpdir()),
		/lanes\.fileScopeMode/,
	);
});

// --- reviewer context (SP-909 / #399) ---

test("reviewer context carries the advisory note only in advisory mode", async () => {
	const root = await mkdtemp(path.join(os.tmpdir(), "spine-fs-mode-reviewer-"));
	try {
		const strict = buildReviewerContext({
			projectRoot: root,
			config: {},
			reviewType: "plan",
			scopePaths: ["src/a.mjs"],
		});
		assert.equal(strict.selection?.mode, "skipped");
		assert.equal(strict.text, "");

		const advisory = buildReviewerContext({
			projectRoot: root,
			config: { lanes: { fileScopeMode: "advisory" } },
			reviewType: "plan",
			scopePaths: ["src/a.mjs"],
		});
		assert.equal(advisory.selection?.mode, "skipped");
		assert.equal(advisory.text, ADVISORY_FILE_SCOPE_REVIEWER_HINT);
		assert.match(advisory.text, /Mission, Acceptance Criteria, and `fileScopeMustNotChange` deny-lists/);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("reviewer context appends the advisory note after selected rules", async () => {
	const root = await mkdtemp(path.join(os.tmpdir(), "spine-fs-mode-reviewer-auto-"));
	try {
		const rulesDir = path.join(root, ".cursor", "rules");
		fs.mkdirSync(rulesDir, { recursive: true });
		fs.writeFileSync(
			// Not in the default reviewer neverInclude list (taskplane-*.mdc is).
			path.join(rulesDir, "review-scope-rule.mdc"),
			"---\nalwaysApply: true\n---\n# Review rules\n",
			"utf-8",
		);

		const advisory = buildReviewerContext({
			projectRoot: root,
			config: { lanes: { fileScopeMode: "advisory" } },
			reviewType: "code",
			scopePaths: ["src/a.mjs"],
		});
		assert.equal(advisory.selection?.mode, "auto");
		assert.match(advisory.text, /## Project standards for review/);
		assert.ok(advisory.text.endsWith(ADVISORY_FILE_SCOPE_REVIEWER_HINT));

		const strict = buildReviewerContext({
			projectRoot: root,
			config: {},
			reviewType: "code",
			scopePaths: ["src/a.mjs"],
		});
		assert.match(strict.text, /## Project standards for review/);
		assert.doesNotMatch(strict.text, /File Scope mode/);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("invalid lanes.fileScopeMode fails closed in reviewer context", async () => {
	const root = await mkdtemp(path.join(os.tmpdir(), "spine-fs-mode-reviewer-bad-"));
	try {
		assert.throws(
			() =>
				buildReviewerContext({
					projectRoot: root,
					config: { lanes: { fileScopeMode: "Advisory" } },
					reviewType: "plan",
				}),
			/lanes\.fileScopeMode/,
		);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

// --- merge guidance (SP-909 / #399) ---

function execCommit(projectRoot, message) {
	execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
	execFileSync("git", ["commit", "-q", "-m", message], { cwd: projectRoot, stdio: "ignore" });
}

function setLanesFileScopeMode(projectRoot, mode) {
	const configPath = path.join(projectRoot, ".spine", "spine-config.json");
	const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
	config.lanes = { ...config.lanes, fileScopeMode: mode };
	fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf-8");
	const dirty = execFileSync("git", ["status", "--porcelain"], {
		cwd: projectRoot,
		encoding: "utf-8",
	}).trim();
	// spine init already writes fileScopeMode:"strict" — a strict fixture may be
	// a no-op, and committing nothing fails the setup. Branches inherit the
	// config from main either way.
	if (dirty) execCommit(projectRoot, `config: lanes.fileScopeMode=${mode}`);
}

/**
 * Two-sided out-of-scope conflict (SP-798 fixture shape): orch and the lane both
 * commit different content for `parallel.ts`, which is outside the lane File
 * Scope (`index.ts`) and not allow-listed.
 *
 * @param {string} prefix
 * @param {"strict" | "advisory"} mode
 */
async function withOutOfScopeConflictFixture(prefix, mode) {
	const projectRoot = await initGitRepo(prefix);
	try {
		const batchId = "20261205T090000";
		const orchBranch = `orch/spine-${batchId}`;
		const laneBranch = `task/spine-lane-2-${batchId}`;

		setLanesFileScopeMode(projectRoot, mode);

		fs.writeFileSync(path.join(projectRoot, "parallel.ts"), "export const v = 1;\n", "utf-8");
		fs.writeFileSync(path.join(projectRoot, "index.ts"), "export {};\n", "utf-8");
		execCommit(projectRoot, "base files");

		execFileSync("git", ["branch", orchBranch, "main"], { cwd: projectRoot, stdio: "ignore" });
		execFileSync("git", ["branch", laneBranch, "main"], { cwd: projectRoot, stdio: "ignore" });

		execFileSync("git", ["checkout", orchBranch], { cwd: projectRoot, stdio: "ignore" });
		fs.writeFileSync(path.join(projectRoot, "parallel.ts"), "export const v = 2;\n", "utf-8");
		execCommit(projectRoot, "orch parallel.ts");

		execFileSync("git", ["checkout", laneBranch], { cwd: projectRoot, stdio: "ignore" });
		fs.writeFileSync(path.join(projectRoot, "index.ts"), "import './parallel.ts';\nexport {};\n", "utf-8");
		fs.writeFileSync(path.join(projectRoot, "parallel.ts"), "export const v = 99;\n", "utf-8");
		execCommit(projectRoot, "lane2 index.ts + out-of-scope parallel.ts");

		execFileSync("git", ["checkout", "main"], { cwd: projectRoot, stdio: "ignore" });

		return {
			projectRoot,
			merge: mergeLaneToOrch({
				projectRoot,
				baseBranch: "main",
				orchBranch,
				taskBranch: laneBranch,
				batchId,
				laneFileScopePaths: ["index.ts"],
			}),
		};
	} catch (err) {
		await destroyGitRepo(projectRoot);
		throw err;
	}
}

test("advisory merge guidance fails closed without pointing at File Scope", async () => {
	const { projectRoot, merge } = await withOutOfScopeConflictFixture(
		"spine-fs-mode-merge-advisory-",
		"advisory",
	);
	try {
		assert.equal(merge.ok, false);
		assert.equal(merge.failureClass, "MergeConflict");
		assert.match(merge.error, /changed out-of-scope path parallel\.ts/);
		assert.match(merge.error, /lanes\.outOfScopeMergeAllowList/);
		assert.doesNotMatch(merge.error, /File Scope/);
		assert.match(merge.error, /resolve the conflict manually/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("explicit strict merge guidance keeps the legacy fail-closed message", async () => {
	const { projectRoot, merge } = await withOutOfScopeConflictFixture(
		"spine-fs-mode-merge-strict-",
		"strict",
	);
	try {
		assert.equal(merge.ok, false);
		assert.equal(merge.failureClass, "MergeConflict");
		assert.match(
			merge.error,
			/Lane 2 \(task\/spine-lane-2-20261205T090000\) changed out-of-scope path parallel\.ts that also changed on orch\/spine-20261205T090000; add it to File Scope or lanes\.outOfScopeMergeAllowList/,
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
