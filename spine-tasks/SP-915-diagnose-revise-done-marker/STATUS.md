# SP-915: Diagnose fail-closed mid-REVISE done markers — Status

**Current Step:** 1
**Status:** 🟡 In Progress
**Last Updated:** 2026-12-05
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
**Status:** 🟡 In Progress

- [x] Require a verified `.DONE` on the lane worktree (or main, per documented policy) before `doneFileFound: true` / `terminal-success`
- [x] Keep REVISE / re-review in-flight tasks classified as `running` (or an explicit non-terminal phase), never succeeded, until final PASS + `.DONE` policy is met
- [x] Do not treat a cleared top-level `enginePid` as "engine missing" when an attached live PID is known

---

### Step 2: Surface stale_engine_pid in diagnose
**Status:** ⬜ Not Started

- [ ] Diagnose signal/headline for write refusal
- [ ] Regression tests added

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

---

### Step 4: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged
- [ ] `.DONE` created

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

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-05 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-08 | Step 0 started | Reproducing false terminal-success and tracing diagnose PID/write-refusal paths |
| 2026-12-08 | Step 0 complete | Reproduced `doneFileFound: true` + both disk flags false → `terminal-success`; verify `.DONE` in the actual lane worktree before merge and integration checkout after landing; refusal journaling exists in `state-io.mjs` but is absent from reconcile signals |
| 2026-12-08 | Step 1 outcomes | New SP-915 regression file: 5 tests pass; no-marker REVISE stays running, configured lane/main markers verify done, live resilience PID stays authoritative |

---

## Blockers

*None*

---

## Notes

Release v2.38.0 — Closes #401.
