/**
 * Test-only seam for `src/batch/lane-commit.mjs` (SP-1021 / #318).
 *
 * Production code must never import this module — tests inject a fake
 * `gitPorcelain` here instead of relying on `SPINE_TEST_*` env hooks.
 */

import { defaultGitPorcelain, setGitPorcelainImpl } from "./lane-commit.mjs";

/**
 * Inject a fake porcelain implementation for the current test.
 *
 * @param {(worktreePath: string) => string} impl
 */
export function setGitPorcelainForTesting(impl) {
	setGitPorcelainImpl(impl);
}

/**
 * Restore the production default porcelain implementation.
 */
export function resetGitPorcelainForTesting() {
	setGitPorcelainImpl(defaultGitPorcelain);
}
