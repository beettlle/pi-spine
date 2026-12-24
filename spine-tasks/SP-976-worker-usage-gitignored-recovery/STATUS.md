# SP-976: Worker usage sidecar never fails a done task — Status

**Current Step:** Step 0
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-24
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** M

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `buildGitignoredMergeRepairCommand` and the lane-commit function that returns `GitignoredDirtyWorktree` (upstream); record callers and risk in STATUS
- [ ] `rg -l 'git rm -r --cached|GitignoredDirtyWorktree|buildGitignoredMergeRepairCommand' tests/` — add every hit that asserts the old command text to the Contract run or update it; list them in STATUS
- [ ] Find out why the SP-881 sanitize re-clean did not remove the sidecar in SP-966 (it was rewritten after sanitize, or sanitize skips it); record the finding in STATUS

---

### Step 1: Sidecar filter in lane commit
**Status:** ⬜ Not Started

- [ ] Sidecar-only gitignored dirt returns `ok: true, committed: false`; mixed sidecar plus a real ignored path still fails closed and lists only the real path

---

### Step 2: Recovery command by case
**Status:** ⬜ Not Started

- [ ] Worktree-only paths → command runs inside the lane worktree, with no `git checkout <lane branch>`
- [ ] Index-tracked paths → `git -C <laneWorktree> rm -r --cached -- …`
- [ ] Failed task → follow-up is `spine batch retry <taskId> && spine batch resume`

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] `tests/batch/lane-commit-worker-usage-sidecar.test.mjs`: temp git repo with a gitignored, untracked `spine-tasks/SP-1-x/worker-usage.json` → no failure; plus a real ignored path → fails and excludes the sidecar from the listed paths
- [ ] Regression tests for untracked-ignored and tracked-ignored recovery commands in `tests/batch/merge-gitignored-paths.test.mjs`

---

### Step 4: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/*.mjs` touched files stay ≤ 500 lines (`wc -l`)

---

### Step 5: Documentation & Delivery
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
