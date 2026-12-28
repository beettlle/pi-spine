# SP-1025: Aggregate branch coverage threshold — Status

**Current Step:** 0
**Status:** 🔄 In Progress
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** 🔄 In Progress

- [x] GitNexus impact on `parseAggregateLineCoverage` (upstream); record callers and risk
- [x] Measure current aggregate branch coverage; record the number in STATUS
- [x] Confirm `git ls-files coverage` is empty

---

### Step 1: Enforce branch threshold
**Status:** ⬜ Not Started

- [ ] `coverage:check` fails when aggregate branch coverage is below the threshold
- [ ] Existing 77% line gate still applies

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Unit tests parse branch columns and report threshold failures without running the full suite
- [ ] Run Contract `testCommand` — exit 0
- [ ] `git ls-files coverage` returns nothing

---

### Step 3: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus upstream impact: LOW risk; direct callers `scripts/run-coverage.mjs`, `src/batch/contract-exec.mjs:resolveLineCoverage`, and `tests/batch/contract-verify.test.mjs`; one affected process (`verifyContract`). Root index was 34 commits behind; current lane was not registered, so scoped tests will verify behavior. | Preserve existing line-coverage callers while adding branch parsing. | `scripts/coverage-parse.mjs` |
| `git ls-files coverage` returned no paths; `.gitignore:58` ignores `coverage/`. | Keep coverage artifacts untracked. | `.gitignore` |
| Fresh `npm run coverage:check` measured aggregate branch coverage at **79.70%** (line coverage 91.95%). The baseline run exited 1 with 4,141 tests, 4,074 passes, and 67 failures before implementation changes. | Use the requested 75% branch threshold; treat full-suite failures as baseline state and verify the Contract scoped suites separately. | `coverage-run.tap.log` (ignored) |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
