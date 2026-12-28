/**
 * Test-only seam for `src/batch/reconcile-classify.mjs` (SP-1022 / #318).
 *
 * Production code must never import this module — tests inject a simulated
 * git inspection failure here instead of relying on `SPINE_TEST_*` env hooks.
 */

import { setGitInspectionThrowImpl } from "./reconcile-classify.mjs";

/**
 * Make the next `inspectGitState` call record `error` as a fatal probe failure
 * (`simulated_inspection_failure` → `git_unavailable`), exactly as a real
 * fatal git failure would.
 *
 * @param {Error} error
 */
export function setGitInspectionThrowForTesting(error) {
	setGitInspectionThrowImpl(() => error);
}

/**
 * Restore the production default (no injected inspection failure).
 */
export function resetGitInspectionThrowForTesting() {
	setGitInspectionThrowImpl();
}
