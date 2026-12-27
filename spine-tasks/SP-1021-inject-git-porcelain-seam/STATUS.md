# SP-1021: Inject gitPorcelain failure seam — Status

**Current Step:** Complete
**Status:** ✅ Complete — all steps done
**Last Updated:** 2026-12-27
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `gitPorcelain` (upstream); record MEDIUM risk and 8 direct callers in STATUS
- [x] `rg -n 'SPINE_TEST_GIT_PORCELAIN_THROW' src tests`

---

### Step 1: Inject porcelain seam
**Status:** ✅ Complete

- [x] No `SPINE_TEST_GIT_PORCELAIN_THROW` references remain in `src/`
- [x] `resume-engine-crash` covers the failure seam with injection
- [x] Default `gitPorcelain` behavior is unchanged for production callers

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Run Contract `testCommand` — exit 0

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus impact on `gitPorcelain` (upstream): risk **MEDIUM**, **8 direct callers** (depth 1: `commitLaneAndValidateWorktree`, `listDirtyPaths`, `commitLaneWorktree`, `resolvePostLaneCommitPorcelain`, `markTaskCompleteFromDisk`, `runResumedTaskOnLane`, `resumeBatch`, `listIntegrateDirtyPaths`), 27 impacted total, 13 processes, 4 modules; epistemic exact, index current vs main HEAD d7e9b39. | Recorded pre-edit | GitNexus CLI impact (main-repo index; worktree has no own `.gitnexus/`) |
| `SPINE_TEST_GIT_PORCELAIN_THROW` grep hits: `src/batch/lane-commit.mjs:75-80` (hook) and `tests/batch/resume-engine-crash.test.mjs:135,137,180-181` (only test user). No other callers. | Removed in Step 1 | `rg -n 'SPINE_TEST_GIT_PORCELAIN_THROW' src tests` |
| Env hook is stateful (`after_commit` → first call returns `""` then self-flips to `throw`); injected fake must replicate first-call-clean / later-calls-throw semantics. | Implemented | `tests/batch/resume-engine-crash.test.mjs` |
| New file `src/batch/lane-commit-testing.mjs` created (test-only setter, production code never imports it) — Mission explicitly allows a `*-testing.mjs` setter; File Scope is advisory. Deny-list untouched. | Out-of-scope-file note | `src/batch/lane-commit-testing.mjs` |
| GitNexus post-edit re-analysis not runnable in-lane: this worktree has no own `.gitnexus/` index and `.gitnexus/` is deny-listed (Do NOT #149). Pre-edit upstream impact (MEDIUM / 8 direct callers, epistemic exact) was captured; `gitPorcelain` export name + single-param signature unchanged, so all 8 direct callers remain signature-compatible; `git status` confirms only lane-commit.mjs, lane-commit-testing.mjs, resume-engine-crash.test.mjs, STATUS.md changed. | Recorded | `git status --short` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight: GitNexus upstream impact + env-hook grep | MEDIUM risk, 8 direct callers confirmed; hook confined to lane-commit.mjs + resume-engine-crash.test.mjs |
| 2026-12-27 | Step 1: removed env hook; `gitPorcelain` delegates to injectable `gitPorcelainImpl` (default `defaultGitPorcelain`); added `src/batch/lane-commit-testing.mjs` setter; test injects first-call-clean/then-throw fake | grep clean; no production imports of testing module |
| 2026-12-27 | Step 2: Contract testCommand `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/batch/resume-engine-crash.test.mjs` | exit 0; 3/3 pass, 0 fail, 0 skipped |
| 2026-12-27 | Step 3: STATUS finalized, `.DONE` created | all completion criteria met |
