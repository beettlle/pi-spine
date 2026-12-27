# SP-992: Gitignored-dirt recovery command that works — Status

**Current Step:** Complete
**Status:** ✅ All Steps Complete
**Last Updated:** 2026-12-24
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `buildGitignoredMergeRepairCommand` and `buildSuggestedCommand` (upstream); record callers and risk in STATUS
- [x] `rg -l 'git rm -r --cached|buildGitignoredMergeRepairCommand' tests/` — add every hit that asserts the old command text to the Contract run (Amendments) or update it; list them in STATUS

---

### Step 1: Recovery command by case
**Status:** ✅ Complete

- [x] Worktree-only paths → `git -C <laneWorktree> clean -fdX -- …`, with no `git checkout <lane branch>`
- [x] Index-tracked paths → `git -C <laneWorktree> rm -r --cached -- …`
- [x] Failed task → follow-up is `spine batch retry <taskId> && spine batch resume`

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Regression tests in `tests/batch/merge-gitignored-paths.test.mjs` for untracked-ignored, tracked-ignored, unknown lane worktree, and failed-task follow-up
- [x] Run Contract `testCommand` — exit 0
- [x] Touched `src/batch/*.mjs` files stay ≤ 500 lines (`wc -l`)

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus impact: `buildGitignoredMergeRepairCommand` upstream risk LOW — 1 direct caller `buildSuggestedCommand`, then `buildDiagnosisOutput` (diagnosis.mjs) reached from `reconcileBatch`, `completeBatch`, `dismissBatch`, `buildSupervisorNudgePayload`; 7 processes affected. `buildSuggestedCommand` upstream risk LOW — same single caller `buildDiagnosisOutput`. No HIGH/CRITICAL blast radius. | recorded | Step 0 impact runs |
| rg hits: `tests/batch/merge-gitignored-paths.test.mjs` asserts the old broken text (`git checkout … && git rm -r --cached … && spine batch resume --force`) — already in Contract testCommand; will be updated in Step 1/2. `tests/config/preflight-tracked-gitignored.test.mjs` asserts `trackedGitignoredRemediation()` output from `src/config/preflight/tracked-gitignored.mjs` — a different function whose `git rm -r --cached` advice is correct for its operator-checkout context; no amendment needed, already in Contract testCommand. | recorded | Step 0 rg run |
| `ctx.laneWorktree` is consumed by `buildDirtyWorktreeSuggestedCommand` but never populated by reconcile; for gitignored task failures the classification wording ("not in git index") lives only in the `task.failed` journal payload (`output`), and `state.lastError` is not set for task-level lane-commit failures. Threading therefore requires passing `gitignoredClassification` + `laneWorktree` through reconcile ctx: `reconcile-diagnosis-enrich.mjs`, `reconcile-diagnosis.mjs` (re-export), `reconcile-batch.mjs`, `reconcile-diagnosis-context.mjs` — advisory-scope additions beyond the File Scope map, required by the Mission (per-case recovery text); deny-listed `src/batch/lane-commit.mjs` and `src/batch/engine.mjs` untouched. | advisory expansion, noted for reviewers | Step 1 design |
| `buildGitignoredMergeRepairCommand` now takes `repairCtx` ({laneWorktree, failedTaskId, taskStatus, classification, lastError}); `taskBranch` retained for call compat but no longer drives `git checkout`. Unknown classification falls back to the legacy stet heuristic (#288), then to `index_tracked` (safe default for merge-time gitignored failures). Unknown lane worktree falls back to the `<lane-worktree>` placeholder per PROMPT. | implemented | src/batch/diagnosis-merge-failure.mjs |
| New `inferGitignoredRepairClassification(journalEvents, lastError)` derives worktree_only/index_tracked/mixed from engine-recorded remediation wording ("not in git index", "git clean -fdX", "git rm --cached", "remove from the index", "index-tracked paths") in task.failed / batch.merge_failed payloads, falling back to batch lastError; threaded through reconcile via new `buildGitignoredRepairContext` + `gitignoredClassification`/`laneWorktree` ctx fields. | implemented | reconcile-diagnosis-enrich.mjs, reconcile-diagnosis.mjs, reconcile-batch.mjs, reconcile-diagnosis-context.mjs, diagnosis-suggested-command.mjs |
| First implementation threaded `laneWorktree` into the shared reconcile ctx, which also changed the DirtyWorktree hint (`buildDirtyWorktreeSuggestedCommand` reads ctx.laneWorktree) and broke 2 placeholder assertions in `tests/batch/diagnosis-failure-class.test.mjs` (out of mission). Reworked to a dedicated `gitignoredLaneWorktree` ctx field; `buildSuggestedCommand` fills repairCtx.laneWorktree from `gitignoredLaneWorktree ?? laneWorktree`, so DirtyWorktree behavior and its tests stay unchanged. | resolved | reconcile-diagnosis-enrich.mjs, diagnosis-suggested-command.mjs |
| Verification: Contract testCommand exit 0 (lint + typecheck + 23 scoped tests); adjacent suites green — diagnosis cluster (62 tests) and reconcile/watch/dashboard sweep (104 tests); touched files ≤ 500 LOC (max reconcile-batch.mjs 489). Also fixed a TS cast for `batch.raw?.lastError` (TS2345) matching the file's existing `/** @type {any} */` pattern. | verified | Step 2 runs |
| Final verification: Contract testCommand re-run exit 0 on committed state; `detect_changes({scope: "all"})` clean (GitNexus index 93 commits behind HEAD per impact staleness note — impact epistemic was "exact" for both targets). | verified | Step 3 |
| Runbook check: no docs quote the old broken `git checkout <lane branch> && git rm -r --cached … && resume --force` recovery verbatim. `docs/adoption/operator-runbook.md` line ~1348 (needs_merge gitignored row) says `git rm -r --cached -- <gitignored-paths>` "on the lane task branch" — still correct for the tracked case but omits the `git -C <laneWorktree>` scoping; recorded as optional follow-up. The GitignoredDirtyWorktree post-mortem section (~line 1952) already documents the correct lane-worktree `git clean -fdX` → retry → resume sequence. | follow-up noted | Step 3 |

## Completion Criteria

- [x] Diagnosis for untracked ignored files suggests a command that works from the operator checkout
- [x] Regression tests cover untracked and tracked gitignored paths
- [x] Scoped tests green

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight: GitNexus impact (both LOW) + rg test-hit triage | complete |
| 2026-12-27 | Step 1: per-case repair command + classification threading; syntax checks pass; 7-case smoke run matches spec | complete |
| 2026-12-27 | Step 2: regression tests added/updated; Contract exit 0; adjacent suites 62+104 green; laneWorktree→gitignoredLaneWorktree rework | complete |
| 2026-12-27 | Step 3: final Contract re-run exit 0 on committed state; detect_changes clean; .DONE created | complete |