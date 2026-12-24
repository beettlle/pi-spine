# SP-992: Gitignored-dirt recovery command that works — Status

**Current Step:** Step 0
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-24
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `buildGitignoredMergeRepairCommand` and `buildSuggestedCommand` (upstream); record callers and risk in STATUS
- [ ] `rg -l 'git rm -r --cached|buildGitignoredMergeRepairCommand' tests/` — add every hit that asserts the old command text to the Contract run (Amendments) or update it; list them in STATUS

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

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
