# SP-1025: Aggregate branch coverage threshold — Status

**Current Step:** 3
**Status:** ✅ Complete
**Last Updated:** 2026-12-28
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `parseAggregateLineCoverage` (upstream); record callers and risk
- [x] Measure current aggregate branch coverage; record the number in STATUS
- [x] Confirm `git ls-files coverage` is empty

---

### Step 1: Enforce branch threshold
**Status:** ✅ Complete

- [x] `coverage:check` fails when aggregate branch coverage is below the threshold
- [x] Existing 77% line gate still applies

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Unit tests parse branch columns and report threshold failures without running the full suite
- [x] Run Contract `testCommand` — exit 0
- [x] `git ls-files coverage` returns nothing

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus upstream impact: LOW risk; direct callers `scripts/run-coverage.mjs`, `src/batch/contract-exec.mjs:resolveLineCoverage`, and `tests/batch/contract-verify.test.mjs`; one affected process (`verifyContract`). Root index was 34 commits behind; current lane was not registered, so scoped tests will verify behavior. | Preserve existing line-coverage callers while adding branch parsing. | `scripts/coverage-parse.mjs` |
| `git ls-files coverage` returned no paths; `.gitignore:58` ignores `coverage/`. | Keep coverage artifacts untracked. | `.gitignore` |
| Fresh `npm run coverage:check` measured aggregate branch coverage at **79.70%** (line coverage 91.95%). The baseline run exited 1 with 4,141 tests, 4,074 passes, and 67 failures before implementation changes. | Use the requested 75% branch threshold; treat full-suite failures as baseline state and verify the Contract scoped suites separately. | `coverage-run.tap.log` (ignored) |
| The broad `coverage/` ignore rule also hid the required `tests/coverage/` suite. | Added a narrow `!tests/coverage/` exception; root `coverage/` and other generated coverage directories remain ignored. Out-of-scope supporting edit required by the advisory File Scope. | `.gitignore` |
| Pre-commit GitNexus change analysis reported LOW risk for STATUS, then `partial: true` with risk UNKNOWN for implementation because the new policy constant was unmapped; a rerun returned the same result. | Confirmed the pre-existing `COVERAGE_THRESHOLD` consumers by text search (`scripts/run-coverage.mjs` only) and used the passing Contract verification as the behavioral check. | `scripts/coverage-policy.mjs`, `scripts/run-coverage.mjs` |
| The operator runbook references `coverage:check` but does not define threshold values. | No runbook edit; PROMPT assigns operator coverage documentation to SP-1016. | `docs/adoption/operator-runbook.md` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-28T03:15:23Z | Preflight impact and baseline coverage | LOW parser impact risk; branch baseline 79.70%; threshold set to 75%; no tracked coverage artifacts. |
| 2026-12-28T03:21:24Z | Implementation and synthetic-output unit tests | Branch parser and blocking threshold added; 77% line gate and slash-commands floor retained. |
| 2026-12-28T03:21:24Z | Final Contract `testCommand` | `npm run lint`, `npm run typecheck`, and both scoped test files exited 0. |
