# SP-953: contract enforce File Scope — Status

**Current Step:** Complete
**Status:** ✅ Complete (remediation cycle 2 — fixture teardown race fixed)
**Last Updated:** 2026-12-13 (engine re-verification remediation)
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] enforceFileScope absent from validation and settings (`rg enforceFileScope src/ tests/ bin/ docs/ .spine/` → no matches)
- [x] Verification does not fail on added files outside File Scope (code evidence: `verifyContract` in src/batch/contract-exec.mjs checks only testCommand/reviewCommand/mustChange/mustNotChange/coverage/artifacts — no added-path allow-list)
- [x] SP-951 unknown change-list handling present (`unknownProbeSites` + `check.unknown` journal + `unknownCheckResult` tri-state in contract-exec.mjs)

---

### Step 1: Config option and enforcement
**Status:** ✅ Complete

- [x] enforceFileScope accepts only warn or fail (`CONTRACT_ENFORCE_FILE_SCOPE_POLICIES` in src/config/contract.mjs; invalid → `CONFIG_CONTRACT_ENFORCE_FILE_SCOPE_INVALID`)
- [x] Settings expose the enum field (`contract.enforceFileScope` in SETTINGS_FIELDS, enum ["warn", "fail"], shared constant)
- [x] Unset keeps current behavior; default is off (`CONTRACT_DEFAULTS` untouched — deepEqual test still passes; resolver returns null when unset; verifyContract appends no check)
- [x] warn records extras; fail fails the contract (`buildFileScopeEnforcementCheck` in src/batch/contract-file-scope.mjs, wired into verifyContract after the mustNotChange block)
- [x] Modified existing files are not treated as newly added (`git diff --diff-filter=A` on both committed range and HEAD)
- [x] Deny-list and must-change checks still run (untouched; dedicated integration test asserts both fire alongside enforcement)
- [x] Unknown change-list still fail-closes (tri-state CheckResult probes; unknown inspection fails the check in both warn and fail modes — never treated as empty)

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] npm run lint — exit 0
- [x] npm run typecheck — exit 0 (extended `config.contract` JSDoc typedef with `enforceFileScope?: unknown`)
- [x] `rg -l 'enforceFileScope\|contract.reviewPolicy\|CONTRACT_DEFAULTS' …` — hits in all 3 scoped test files, run inside scoped command
- [x] Contract testCommand — exit 0 (lint && typecheck && scoped tests, foreground)
- [x] Failures fixed (fixture initially lane-committed the task packet via `git add -A`; fixed to stage packet on base pre-lane like the real engine; withGitRepoNoCommits now returns callback result)

Adjacent regression: contract-exec.test.mjs + check-result-contract.test.mjs + contract-untracked-files.test.mjs — 36/36 green (SP-951 unknown handling not regressed)

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Must Update docs — none required per PROMPT (`**Must Update:** None`)
- [x] Check If Affected docs reviewed — `docs/adoption/operator-runbook.md` lists `contract.*` keys and omits the new option (docs/ outside strict File Scope — deferred, see Discoveries); `docs/QUICK-REFERENCE.md` lists no contract settings (not affected)
- [x] Discoveries logged (4 rows below)
- [x] `.DONE` created — all completion criteria satisfied

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|
| 0 | plan | 0 | APPROVE | .reviews/0-20261213T102619.md |
| 3 | final (code) | 3 | REVISE → remediated | .reviews/3-20261213T102633.md |
| 3 | final re-review | 3 | APPROVE | .reviews/3-20261213T105632.md |
| — | engine contract re-verify | — | FAIL ×2 → remediated | .reviews/contract-fail-2026-12-13T10-59-*.log |

Final review feedback (both findings fixed in this cycle):
1. `src/batch/contract-file-scope.mjs` began with forbidden `// @ts-nocheck` (broke `tests/arch/ts-nocheck-guard.test.mjs`). **Fixed:** directive removed; module typed properly — `detail?.paths` narrowed via explicit `/** @type {string[]} */` JSDoc casts (the reason the directive was added); `npm run typecheck` exit 0 both tsconfigs.
2. `src/batch/contract-exec.mjs` at 511 LOC > 500 batch module cap (broke `tests/cli/phase23-exit-verify.test.mjs`). **Fixed:** enforcement wiring extracted to new `appendFileScopeEnforcementCheck` export in `src/batch/contract-file-scope.mjs`; call site compacted to 3 lines. Module now 498 LOC by checker count (≤ 500, with margin).

Post-fix verification: flagged suites green (`ts-nocheck-guard` + `phase23-exit-verify` + adjacent `contract-exec`/`check-result-contract`/`contract-untracked-files` all exit 0); Contract `testCommand` exit 0 in foreground; full `npm test` diff vs HEAD baseline shows **zero new failing files** (see Discoveries row 5).

### Remediation cycle 2 — engine contract re-verification flake (2026-12-13)

Final re-review APPROVE'd, but the engine's own Contract `testCommand` verification failed both attempts with teardown races in `tests/batch/contract-file-scope-enforce.test.mjs`: `ENOTEMPTY, rmdir '<tmp>/.git/ai'` in the `warn` and `modified-not-added` tests (`.reviews/contract-fail-*.log`). Engine deleted `.DONE` and re-invoked.

**Root cause:** this machine's global git config sets `trace2.eventtarget=af_unix:stream:~/.git-ai/internal/daemon/trace2.sock`, so every git invocation in a fixture repo makes the git-ai attribution daemon asynchronously append `<repo>/.git/ai/working_logs/`. A bare `await rm(dir, { recursive: true })` races those writes → intermittent `ENOTEMPTY`. This is exactly the external-watcher problem the repo already solved in SP-685 (`tests/helpers/git-fixture.mjs` `destroyGitRepo`: bounded retries + tolerate residual `ENOTEMPTY`, documented in `check-result-contract.test.mjs` `rmFixture`) — but this task's new test file used bare `rm()` teardown.

**Fix:** both fixtures (`withEnforcementRepo`, `withGitRepoNoCommits`) in `tests/batch/contract-file-scope-enforce.test.mjs` now tear down via the shared `destroyGitRepo` helper; unused `rm` import removed. No production code touched.

**Verification:** scoped suite green 5/5 consecutive runs (13 tests each, no flake, no new temp leftovers); `git-fixture-teardown` guard tests green; Contract `testCommand` exit 0 foreground; adjacent SP-951 suites 36/36.

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Real engine stages the task packet (PROMPT.md/STATUS.md) on the base branch pre-lane, so packet edits are M-status modifications and never flagged as added; fresh files like `.DONE` / `.reviews/*` under spine-tasks/ ARE lane-added and WILL be flagged when enforcement is on — operators should adopt `warn` first | Behavior by design (opt-in, default off) | src/batch/contract-file-scope.mjs |
| `docs/adoption/operator-runbook.md` contract settings table (~L266–268) + change-log list `contract.*` keys but omit `contract.enforceFileScope`; docs/ outside this task's strict File Scope — docs update deferred to a follow-up docs task | Deferred (out of File Scope) | docs/adoption/operator-runbook.md |
| `docs/QUICK-REFERENCE.md` lists no contract settings — not affected | Checked, no change needed | docs/QUICK-REFERENCE.md |
| `config.contract` JSDoc weak-type needed `enforceFileScope?: unknown` to typecheck the new param | Fixed in place | src/batch/contract-exec.mjs |
| Full `npm test` in this lane worktree has 28 engine/batch-start/adoption/cli test files failing **identically at HEAD before and after the fix** (verified via stash + full-suite diff: 0 new regressions, 2 review-flagged files repaired). Engine suites require main-repo state absent in a lane worktree; full suite verifies post-integrate via `release:check` per operator instruction | Pre-existing environmental baseline, not SP-953 | tests/batch/engine*.test.mjs et al. |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-12 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-13 | Step 0 preflight | 3/3 confirmed (option absent, no added-path enforcement baseline, SP-951 fail-closed present) — commit b3c9b0ea |
| 2026-12-13 | Step 1 implementation | Config enum + validation, settings field, contract-file-scope.mjs, verifyContract wiring — commit 51b6a90f |
| 2026-12-13 | Step 2 verification | lint 0, typecheck 0, Contract testCommand exit 0, adjacent regression 36/36 |
| 2026-12-13 | Step 3 delivery | STATUS finalized, .DONE created |
| 2026-12-13 | Final review REVISE remediation | @ts-nocheck removed (JSDoc casts); contract-exec 511→498 LOC via `appendFileScopeEnforcementCheck` extraction; flagged suites + adjacent SP-951 regressions green; Contract testCommand exit 0; HEAD-diff: 0 new failures |
| 2026-12-13 | Final re-review | APPROVE (.reviews/3-20261213T105632.md) — all gates pass, coverage 82.5–98.8% on changed modules |
| 2026-12-13 | Engine contract re-verify remediation | Contract testCommand failed 2/2 on fixture teardown race (git-ai trace2 daemon writes `.git/ai` during bare `rm`); fixtures switched to shared `destroyGitRepo` (SP-685 pattern); scoped suite 5/5 green, Contract exit 0, adjacent 36/36 |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
