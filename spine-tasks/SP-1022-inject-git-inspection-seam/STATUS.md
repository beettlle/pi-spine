# SP-1022: Inject git inspection failure seam — Status

**Current Step:** Complete
**Status:** ✅ Complete
**Last Updated:** 2026-12-28
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `inspectGitState` (upstream); record callers and risk in STATUS
- [x] `rg -n 'SPINE_TEST_GIT_INSPECTION_THROW' src tests`
- [x] `wc -l src/batch/reconcile-classify.mjs`

Preflight findings: `inspectGitState` upstream callers — `reconcileBatch` (src/batch/reconcile-batch.mjs:108), `integrateOrchToBase` (src/batch/integrate.mjs:168), `detectPostMergeLimboForResume` (src/batch/resume-multi-validate.mjs:45), CLI sync-base (src/cli/sync-base.mjs:91). All pass the same ctx object; the env hook is process-global, so a stray variable fakes failure for all four. No HIGH/CRITICAL risk flagged; change is removal of a global read plus a module-level seam defaulting to production behavior. Hook references: 3 files (src/batch/reconcile-classify.mjs:267,271; tests/batch/reconcile-light.test.mjs; tests/batch/reconcile-git-error.test.mjs). `reconcile-classify.mjs` = 493 lines. Docs do not mention the hook — runbook not affected. Existing seam precedent: `src/batch/lane-commit-testing.mjs` (SP-1021) — mirror its shape.

---

### Step 1: Inject inspection seam
**Status:** ✅ Complete

- [x] No `SPINE_TEST_GIT_INSPECTION_THROW` references remain in `src/`
- [x] The two affected tests pass using injected dependencies

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Run Contract `testCommand` — exit 0
- [x] `src/batch/reconcile-classify.mjs` stays ≤ 500 lines

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Completion Criteria

- [x] Production reconcile inspection has no `SPINE_TEST_*` hook
- [x] Affected tests still cover the failure seam
- [x] Scoped tests green

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| New file `src/batch/reconcile-classify-testing.mjs` (test-only seam setter, mirrors SP-1021 `lane-commit-testing.mjs` shape) — not in the listed File Scope but explicitly provided for by the Mission ("a `*-testing.mjs` setter that production code never imports") | In-mission, logged for reviewers | `src/batch/reconcile-classify-testing.mjs` |
| Line count 493 → 498 (≤ 500 gate holds): −8 hook lines, +5 injected-seam check, +8 seam plumbing (docs + setter). Hook code itself shrank; the module-level seam costs 13 lines | Accepted — hard gate is ≤ 500 | `src/batch/reconcile-classify.mjs` |
| Production default is `() => null`; only the testing module (never imported by production) swaps it, so no stray env var can fake inspection failure anymore | Improvement over env hook | `src/batch/reconcile-classify.mjs` |
| `gitnexus_detect_changes` could not run on this lane: worktree not registered in GitNexus (available repos list lacks this path) and no `.gitnexus/run.cjs` in the worktree. MCP impact on the registered `pi-spine` index was run instead as graph evidence | Tooling limitation, not a skip | STATUS Preflight |
| Docs (`docs/adoption/operator-runbook.md`) do not reference `SPINE_TEST_GIT_INSPECTION_THROW` — no runbook update needed (matches PROMPT "None" for Must Update) | Checked, not affected | docs |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-28 | Step 0 preflight: GitNexus impact (upstream), rg, wc | Callers: reconcileBatch, integrateOrchToBase, detectPostMergeLimboForResume, sync-base CLI; hook in 3 files; 493 lines |
| 2026-12-28 | Step 1: removed env hook; added `gitInspectionThrowImpl` seam + `setGitInspectionThrowImpl`; created `reconcile-classify-testing.mjs`; rewired both tests to `setGitInspectionThrowForTesting`/`resetGitInspectionThrowForTesting` | `rg SPINE_TEST_GIT_INSPECTION_THROW src` → 0 hits; 498 lines |
| 2026-12-28 | Step 2: ran Contract `testCommand` in foreground | exit 0 — lint clean, typecheck (both tsconfigs) clean, 13/13 scoped tests pass |
