# SP-1011: Document the diagnostics fixes — Status

**Current Step:** Complete
**Status:** ✅ Complete
**Last Updated:** 2026-12-28
**Review Level:** 0
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Confirm SP-1002, SP-1003, SP-1004, SP-1005, and SP-1013 are `.DONE` on this lane's base
- [x] `rg -n 'stale_engine_pid|Pre-landed|collectTestEvidence|summary.md|preflight' docs/adoption/operator-runbook.md`

---

### Step 1: Operator runbook
**Status:** ✅ Complete

- [x] Runbook describes the five shipped diagnostics behaviors

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] `rg -l 'operator-runbook.md' tests/` and run only the hits; if none, record "no tests reference this doc"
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
| `docs/QUICK-REFERENCE.md` has no stale `stale_engine_pid`, evidence-summary, test-evidence, or pre-landed wording. | No update needed. | `docs/QUICK-REFERENCE.md` |
| The tests search matched `tests/batch/adoption-doc-merge.test.mjs` and the data fixture `tests/fixtures/scenarios/registry.json`. | Ran the sole test-file hit: 3/3 passed. The JSON fixture is data, not an executable test. | `tests/` |
| This lane is not registered in GitNexus and has no local `.gitnexus/run.cjs`, so `detect_changes` cannot inspect its diff. | Docs-only changes verified with `git diff --check` and scoped tests; no source files changed. | Lane worktree |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-28 | Step 0 preflight | All five dependencies have `.DONE`; runbook search completed. |
| 2026-12-28 | Step 1 operator runbook | Documented live evidence-summary status, fail-closed test evidence, quiet recovered stale-PID diagnoses, named preflight failures, and dependency-aware pre-landed warnings. |
| 2026-12-28 | Step 2 scoped verification | `git diff --check` exited 0. An initial broad `node --test` invocation also treated the JSON fixture as a test and hit `ERR_IMPORT_ATTRIBUTE_MISSING`; rerunning only the `.test.mjs` hit passed 3/3. Contract `true` exited 0. |
| 2026-12-28 | Step 3 documentation and delivery | Final five-behavior search, whitespace check, and Contract `true` passed; working tree clean before delivery. |
