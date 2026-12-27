import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { commitLaneWorktree } from "../../src/batch/lane-commit.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

const SIDECAR_IGNORE_RULE = "spine-tasks/**/worker-usage.json";

/**
 * Lane worktree fixture: an orch branch plus a task branch checked out as a
 * linked worktree, exactly as the engine creates lanes, with ignore rules
 * committed so the engine-owned worker usage sidecar is gitignored (SP-881).
 *
 * @param {string} projectRoot
 * @param {string} batchId
 * @param {string[]} extraIgnoreRules
 * @returns {{ worktreePath: string, taskBranch: string, taskFolder: string }}
 */
function setupLaneWorktree(projectRoot, batchId, extraIgnoreRules = []) {
	const taskBranch = `task/spine-lane-1-${batchId}`;
	const worktreePath = path.join(projectRoot, ".worktrees", `spine-${batchId}`, "lane-1");
	const taskFolder = path.join(worktreePath, "spine-tasks", "SP-1-x");
	execFileSync("git", ["branch", `orch/spine-${batchId}`, "main"], {
		cwd: projectRoot,
		stdio: "ignore",
	});
	fs.mkdirSync(path.dirname(worktreePath), { recursive: true });
	execFileSync("git", ["worktree", "add", "-b", taskBranch, worktreePath, `orch/spine-${batchId}`], {
		cwd: projectRoot,
		stdio: "ignore",
	});
	fs.writeFileSync(
		path.join(worktreePath, ".gitignore"),
		[SIDECAR_IGNORE_RULE, ...extraIgnoreRules, ""].join("\n"),
		"utf-8",
	);
	fs.mkdirSync(taskFolder, { recursive: true });
	execFileSync("git", ["add", ".gitignore"], { cwd: worktreePath, stdio: "ignore" });
	execFileSync("git", ["commit", "-m", "chore: lane ignore rules"], {
		cwd: worktreePath,
		stdio: "ignore",
	});
	// Mirror a finished lane (SP-966): the worker already committed its work —
	// packet files and .DONE — leaving only ignored-untracked dirt behind.
	fs.writeFileSync(path.join(taskFolder, "STATUS.md"), "# status\n", "utf-8");
	fs.writeFileSync(path.join(taskFolder, ".DONE"), "done\n", "utf-8");
	execFileSync("git", ["add", "-A"], { cwd: worktreePath, stdio: "ignore" });
	execFileSync("git", ["commit", "-m", "feat(SP-1): worker completion"], {
		cwd: worktreePath,
		stdio: "ignore",
	});
	return { worktreePath, taskBranch, taskFolder };
}

/**
 * Write the engine-stamped worker usage sidecar the runner leaves behind
 * (bin/spine-worker-runner.mjs) after the worker exits.
 *
 * @param {string} taskFolder
 */
function writeWorkerUsageSidecar(taskFolder) {
	fs.writeFileSync(
		path.join(taskFolder, "worker-usage.json"),
		JSON.stringify({ recordType: "worker-usage", schemaVersion: 1, tokensIn: 10, tokensOut: 5 }),
		"utf-8",
	);
}

test("sidecar-only gitignored dirt does not fail a done lane (SP-966 / SP-976)", async () => {
	const projectRoot = await initGitRepo("spine-lane-sidecar-");
	try {
		const batchId = "20261224T030000";
		const { worktreePath, taskBranch, taskFolder } = setupLaneWorktree(projectRoot, batchId);
		writeWorkerUsageSidecar(taskFolder);

		const result = commitLaneWorktree({
			worktreePath,
			taskBranch,
			taskId: "SP-1",
			batchId,
			taskFolder,
		});

		assert.equal(result.ok, true);
		assert.equal(result.committed, false);
		assert.ok(result.skippedGitignoredPaths?.includes("spine-tasks/SP-1-x/worker-usage.json"));
		// The engine reads the sidecar for usage metrics after the run — it must survive.
		assert.ok(fs.existsSync(path.join(taskFolder, "worker-usage.json")));
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("sidecar plus a real ignored path still fails closed and lists only the real path", async () => {
	const projectRoot = await initGitRepo("spine-lane-sidecar-mixed-");
	try {
		const batchId = "20261224T030100";
		const { worktreePath, taskBranch, taskFolder } = setupLaneWorktree(projectRoot, batchId, [
			"scratch-notes.log",
		]);
		writeWorkerUsageSidecar(taskFolder);
		fs.writeFileSync(path.join(worktreePath, "scratch-notes.log"), "real dirt\n", "utf-8");

		const result = commitLaneWorktree({
			worktreePath,
			taskBranch,
			taskId: "SP-1",
			batchId,
			taskFolder,
		});

		assert.equal(result.ok, false);
		assert.equal(result.failureClass, "GitignoredDirtyWorktree");
		assert.ok(
			!result.gitignoredPaths?.some((filePath) => filePath.endsWith("worker-usage.json")),
			"sidecar must be excluded from the listed gitignored paths",
		);
		assert.deepEqual(result.gitignoredPaths, ["scratch-notes.log"]);
		assert.ok(result.error.includes("scratch-notes.log"));
		assert.ok(!result.error.includes("worker-usage.json"));
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
