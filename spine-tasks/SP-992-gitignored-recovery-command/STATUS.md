# SP-992: Gitignored-dirt recovery command that works — Status

**Current Step:** Step 1
**Status:** 🔄 In Progress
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
**Status:** ⬜ Not Started

- [ ] Worktree-only paths → `git -C <laneWorktree> clean -fdX -- …`, with no `git checkout <lane branch>`
- [ ] Index-tracked paths → `git -C <laneWorktree> rm -r --cached -- …`
- [ ] Failed task → follow-up is `spine batch retry <taskId> && spine batch resume`

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Regression tests in `tests/batch/merge-gitignored-paths.test.mjs` for untracked-ignored, tracked-ignored, unknown lane worktree, and failed-task follow-up
- [ ] Run Contract `testCommand` — exit 0
- [ ] Touched `src/batch/*.mjs` files stay ≤ 500 lines (`wc -l`)

---

### Step 3: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus impact: `buildGitignoredMergeRepairCommand` upstream risk LOW — 1 direct caller `buildSuggestedCommand`, then `buildDiagnosisOutput` (diagnosis.mjs) reached from `reconcileBatch`, `completeBatch`, `dismissBatch`, `buildSupervisorNudgePayload`; 7 processes affected. `buildSuggestedCommand` upstream risk LOW — same single caller `buildDiagnosisOutput`. No HIGH/CRITICAL blast radius. | recorded | Step 0 impact runs |
| rg hits: `tests/batch/merge-gitignored-paths.test.mjs` asserts the old broken text (`git checkout … && git rm -r --cached … && spine batch resume --force`) — already in Contract testCommand; will be updated in Step 1/2. `tests/config/preflight-tracked-gitignored.test.mjs` asserts `trackedGitignoredRemediation()` output from `src/config/preflight/tracked-gitignored.mjs` — a different function whose `git rm -r --cached` advice is correct for its operator-checkout context; no amendment needed, already in Contract testCommand. | recorded | Step 0 rg run |
| `ctx.laneWorktree` is consumed by `buildDirtyWorktreeSuggestedCommand` but never populated by reconcile; for gitignored task failures the classification wording ("not in git index") lives only in the `task.failed` journal payload (`output`), and `state.lastError` is not set for task-level lane-commit failures. Threading therefore requires passing `gitignoredClassification` + `laneWorktree` through reconcile ctx: `reconcile-diagnosis-enrich.mjs`, `reconcile-diagnosis.mjs` (re-export), `reconcile-batch.mjs`, `reconcile-diagnosis-context.mjs` — advisory-scope additions beyond the File Scope map, required by the Mission (per-case recovery text); deny-listed `src/batch/lane-commit.mjs` and `src/batch/engine.mjs` untouched. | advisory expansion, noted for reviewers | Step 1 design |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight: GitNexus impact (both LOW) + rg test-hit triage | complete |