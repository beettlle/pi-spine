# SP-915: Diagnose fail-closed mid-REVISE done markers — Status

**Current Step:** None
**Status:** ✅ Complete
**Last Updated:** 2026-12-08
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Reproduce the false-positive path: mid-REVISE / no `.DONE` must not classify as `terminal-success`
- [x] Locate where diagnose prints `doneFileFound` and where `stale_engine_pid` refusals are swallowed
- [x] Confirm which tree (lane worktree vs main) `.DONE` checks must use

---

### Step 1: Fail-closed done classification
**Status:** ✅ Complete

- [x] Require a verified `.DONE` on the lane worktree (or main, per documented policy) before `doneFileFound: true` / `terminal-success`
- [x] Keep REVISE / re-review in-flight tasks classified as `running` (or an explicit non-terminal phase), never succeeded, until final PASS + `.DONE` policy is met
- [x] Do not treat a cleared top-level `enginePid` as "engine missing" when an attached live PID is known

---

### Step 2: Surface stale_engine_pid in diagnose
**Status:** ✅ Complete

- [x] When a batch-state write is refused with `stale_engine_pid`, emit a diagnose signal/headline naming authoritative vs on-disk PID
- [x] Add regression tests covering mid-REVISE false success and the refusal signal

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] Run lint: `npm run lint`
- [x] Run typecheck: `npm run typecheck`
- [x] Run Contract `testCommand` and confirm exit 0
- [x] Fix all failures

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged
- [x] `.DONE` created

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Cached batch/journal completion is not done evidence; verify the configured lane worktree before merge or integration checkout after landing. | Fixed and documented in code | `src/batch/diagnosis-task-done.mjs` |
| Advisory-scope addition: journal status promotion must also require a marker or `task.completed` followed by REVISE reintroduces false success. | Fixed with regression coverage | `src/batch/journal-rebuild-drift.mjs` |
| Existing `readBatchEnginePid` already prefers `resilience.enginePid`; live-child regression confirms a cleared top-level PID does not hide the attached engine. | Preserved; test added | `src/batch/state-guards.mjs` |
| Comment-only scope addition aligns the status JSON field documentation with verified-marker semantics. | Updated | `src/batch/status-json.mjs` |
| Advisory-scope addition: reconcile now translates `batch.state_write_rejected` journal events into same-pass human/JSON diagnose evidence. | Added `signals.stateWriteRefusal` and SBAR background summary | `src/batch/reconcile-batch.mjs` |
| The existing tail-state terminal fixture lacked the real markers required by the new policy. | Test setup now creates markers at the resolved task paths | `tests/batch/diagnosis.test.mjs` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-05 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-08 | Step 0 started | Reproducing false terminal-success and tracing diagnose PID/write-refusal paths |
| 2026-12-08 | Step 0 complete | Reproduced `doneFileFound: true` + both disk flags false → `terminal-success`; verify `.DONE` in the actual lane worktree before merge and integration checkout after landing; refusal journaling exists in `state-io.mjs` but is absent from reconcile signals |
| 2026-12-08 | Step 1 outcomes | New SP-915 regression file: 5 tests pass; no-marker REVISE stays running, configured lane/main markers verify done, live resilience PID stays authoritative |
| 2026-12-08 | Step 1 complete | Commit `40f4d966`; related reconcile/classification/status-json suites exited 0 |
| 2026-12-08 | Step 2 outcomes | Six SP-915 tests pass; same-pass refusal shows authoritative/top-level/resilience PIDs in human and JSON diagnose; related guard/drift/diagnosis suites exit 0 after terminal fixture correction |
| 2026-12-08 | Step 2 complete | Commit `a4dbcdb7`; no operator-runbook change required because existing headlines and recovery commands remain unchanged |
| 2026-12-08 | Verification | `npm run lint` exited 0 with zero warnings |
| 2026-12-08 | Verification | `npm run typecheck` exited 0 for both tsconfig projects |
| 2026-12-08 | Step 3 complete | Full Contract `testCommand` exited 0: lint, both typechecks, and all six SP-915 regression tests passed |
| 2026-12-08 | Additional broad verification | `./scripts/worker-verify.sh` exceeded the 1200s tool timeout; its remaining process later exited. Visible failures were in out-of-scope salvage, sequence, router, provider, and cleanup tests; no SP-915 test failure was visible. Full-suite verification remains deferred to post-integrate `release:check` per task instruction |
| 2026-12-08 | Step 4 complete | Contract `testCommand` re-run exited 0; discoveries current; `.DONE` ready |

---

## Blockers

*None*

---

## Notes

Release v2.38.0 — Closes #401.
