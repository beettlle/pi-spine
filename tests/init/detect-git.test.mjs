import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import test from "node:test";
import { DEFAULT_BASE_BRANCH, detectBaseBranch } from "../../src/init/detect-git.mjs";

function git(cwd, ...argv) {
	execFileSync("git", argv, { cwd, stdio: "ignore" });
}

function seedCommit(dir, message) {
	fs.writeFileSync(path.join(dir, "seed.txt"), `${message}\n`, "utf-8");
	git(dir, "add", "seed.txt");
	git(dir, "config", "user.email", "spine@test.local");
	git(dir, "config", "user.name", "spine test");
	git(dir, "commit", "-m", message);
}

/**
 * Clone of a bare remote whose default branch is `remoteBranch` — the real
 * `spine init` scenario: clone sets refs/remotes/origin/HEAD automatically.
 */
async function createCloneWithRemote(prefix, remoteBranch) {
	const base = await mkdtemp(path.join(os.tmpdir(), prefix));

	const seed = path.join(base, "seed");
	fs.mkdirSync(seed, { recursive: true });
	git(seed, "init", "-b", remoteBranch);
	seedCommit(seed, "seed");

	const bare = path.join(base, "remote.git");
	git(base, "clone", "--bare", seed, bare);

	const work = path.join(base, "work");
	git(base, "clone", bare, work);
	return { base, work };
}

test("detectBaseBranch reads the remote default branch from origin/HEAD", async () => {
	const { base, work } = await createCloneWithRemote("spine-detect-git-originhead-", "develop");
	try {
		// A differently named current branch must not win over origin/HEAD.
		git(work, "checkout", "-b", "feature-x");

		const result = detectBaseBranch(work);
		assert.deepEqual(result, { branch: "develop", source: "originHead", isGitRepo: true });
	} finally {
		await rm(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
	}
});

test("detectBaseBranch falls back to the current branch without origin/HEAD", async () => {
	const base = await mkdtemp(path.join(os.tmpdir(), "spine-detect-git-current-"));
	try {
		const repo = path.join(base, "repo");
		fs.mkdirSync(repo, { recursive: true });
		git(repo, "init", "-b", "trunk");
		seedCommit(repo, "seed");

		const result = detectBaseBranch(repo);
		assert.deepEqual(result, { branch: "trunk", source: "currentBranch", isGitRepo: true });
	} finally {
		await rm(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
	}
});

test("detectBaseBranch defaults to main in a detached-HEAD repo (still a git repo)", async () => {
	const base = await mkdtemp(path.join(os.tmpdir(), "spine-detect-git-detached-"));
	try {
		const repo = path.join(base, "repo");
		fs.mkdirSync(repo, { recursive: true });
		git(repo, "init", "-b", "main");
		seedCommit(repo, "seed");
		git(repo, "checkout", "--detach");

		const result = detectBaseBranch(repo);
		assert.deepEqual(result, {
			branch: DEFAULT_BASE_BRANCH,
			source: "default",
			isGitRepo: true,
		});
	} finally {
		await rm(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
	}
});

test("detectBaseBranch reports non-git directories with the default branch", async () => {
	const dir = await mkdtemp(path.join(os.tmpdir(), "spine-detect-git-nongit-"));
	try {
		const result = detectBaseBranch(dir);
		assert.deepEqual(result, {
			branch: DEFAULT_BASE_BRANCH,
			source: "default",
			isGitRepo: false,
		});
	} finally {
		await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
	}
});
