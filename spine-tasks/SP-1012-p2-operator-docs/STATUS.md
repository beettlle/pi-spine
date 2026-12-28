# SP-1012: Document supervisor, agentSession, and test-hook changes — Status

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

- [x] Confirm SP-1018, SP-1020, SP-1024, and SP-1011 are `.DONE` on this lane's base
- [x] `rg -n 'supervisor.observation|agentSession|SPINE_TEST_' docs/adoption/operator-runbook.md`

---

### Step 1: Operator runbook
**Status:** ✅ Complete

- [x] Runbook matches shipped supervisor, journal, agentSession, and test-hook behavior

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
| Supervisor observations already described change-plus-heartbeat cadence; wording now explicitly says they are not written every poll. | Documented shipped SP-1006 behavior | `docs/adoption/operator-runbook.md` |
| Only supervisor ticks use the incremental reader and preloaded reconcile events; other reconcile callers retain full reads unless they opt in. | Documented without implying a global reconcile reader change | `docs/adoption/operator-runbook.md` |
| `agentSession` now supports multiple lanes through per-session tool context, while matrix packets remain subprocess-only because matrix `extraEnv` is still shared. Quota fallback remains unsupported for `agentSession`, but the backend no longer ignores child environment generally. | Documented SP-1019/SP-1020 behavior and removed stale quota rationale | `docs/adoption/operator-runbook.md` |
| Production `src/` and `bin/` contain no `SPINE_TEST_` occurrences; failure injection is test-only and guarded by `tests/arch/no-test-hooks.test.mjs`. | Documented #318 policy; verified with `rg` | `docs/adoption/operator-runbook.md` |
| `docs/adoption/create-agent-session-spike.md` is a dated TP-050 prototype record; its single-lane recommendation is historical rather than current operator guidance. | Left unchanged; current behavior lives in the operator runbook | `docs/adoption/create-agent-session-spike.md` |
| Scoped search found `tests/batch/adoption-doc-merge.test.mjs` plus non-executable fixture metadata in `tests/fixtures/scenarios/registry.json`. | Ran the test file only: 3 tests passed; Contract `testCommand` (`true`) exited 0 | STATUS.md Step 2 |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-28 | Step 0 preflight | SP-1018, SP-1020, SP-1024, and SP-1011 `.DONE` markers confirmed; runbook references located |
| 2026-12-28 | Step 1 operator runbook | Documented quiet supervisor observations, incremental supervisor/reconcile reads, per-lane agentSession tools, and removal of production test hooks; corrected stale quota wording |
| 2026-12-28 | Step 2 verification | `node --test --test-reporter=dot tests/batch/adoption-doc-merge.test.mjs` exited 0 (3 tests); Contract `true` exited 0; `git diff --check` passed |