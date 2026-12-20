/**
 * Git detection for greenfield init (SP-969 / #452).
 *
 * `spine init` used to hardcode `baseBranch: "main"`, which is wrong for repos
 * on `master`/`develop`. Resolution order: remote HEAD (origin), then the
 * current branch, then the fixed default. Every git call is fail-safe — init
 * must succeed outside git (tests, scratch dirs, non-git deployments).
 */

import { execFileSync } from "node:child_process";

/** Fixed fallback when git cannot answer (not a repo, detached HEAD, git missing). */
export const DEFAULT_BASE_BRANCH = "main";

/** Hint appended to `result.hints` when init runs outside a git repository. */
export const NOT_A_GIT_REPO_HINT =
	'Not a git repository — baseBranch defaulted to "main"; run git init or set baseBranch in .spine/spine-config.json';

/** Kill switch for hung git processes (network filesystems, credential prompts). */
const GIT_TIMEOUT_MS = 5000;

/** Prefix `git symbolic-ref --short refs/remotes/origin/HEAD` reports before the branch name. */
const ORIGIN_PREFIX = "origin/";

/**
 * @typedef {Object} DetectBaseBranchResult
 * @property {string} branch resolved base branch (never empty)
 * @property {"originHead"|"currentBranch"|"default"} source how `branch` was resolved
 * @property {boolean} isGitRepo true when `projectRoot` is inside a working git repository
 */

/**
 * Run git, returning trimmed stdout, or null on any failure (non-zero exit,
 * timeout, missing git binary, empty output). argv arrays only — no shell.
 *
 * @param {string} projectRoot directory to run git in
 * @param {string[]} argv git arguments (no shell metacharacters)
 * @returns {string | null}
 */
function gitOutput(projectRoot, argv) {
	try {
		const stdout = execFileSync("git", argv, {
			cwd: projectRoot,
			timeout: GIT_TIMEOUT_MS,
			stdio: ["ignore", "pipe", "ignore"],
			encoding: "utf-8",
			windowsHide: true,
		});
		const trimmed = stdout.trim();
		return trimmed.length > 0 ? trimmed : null;
	} catch {
		return null;
	}
}

/**
 * Resolve the base branch for a fresh spine config (#452).
 *
 * 1. `git symbolic-ref --short refs/remotes/origin/HEAD` — the remote's default
 *    branch (`origin/…` prefix stripped).
 * 2. `git branch --show-current` — the current branch.
 * 3. {@link DEFAULT_BASE_BRANCH}.
 *
 * Never throws; every failure falls through to the next step.
 *
 * @param {string} projectRoot project directory to probe
 * @returns {DetectBaseBranchResult}
 */
export function detectBaseBranch(projectRoot) {
	const originHead = gitOutput(projectRoot, ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"]);
	if (originHead) {
		const branch = originHead.startsWith(ORIGIN_PREFIX)
			? originHead.slice(ORIGIN_PREFIX.length)
			: originHead;
		if (branch.length > 0) {
			return { branch, source: "originHead", isGitRepo: true };
		}
	}

	const currentBranch = gitOutput(projectRoot, ["branch", "--show-current"]);
	if (currentBranch) {
		return { branch: currentBranch, source: "currentBranch", isGitRepo: true };
	}

	// Neither probe answered. Distinguish "not a git repo" (hint-worthy) from
	// a repo we simply could not read (detached HEAD, bare checkout).
	const insideWorkTree = gitOutput(projectRoot, ["rev-parse", "--is-inside-work-tree"]);
	return {
		branch: DEFAULT_BASE_BRANCH,
		source: "default",
		isGitRepo: insideWorkTree === "true",
	};
}
