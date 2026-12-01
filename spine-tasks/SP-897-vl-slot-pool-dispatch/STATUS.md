# SP-897: VL slot-pool dispatch helper — Status

**Current Step:** Done
**Status:** ✅ Complete
**Last Updated:** 2026-11-30
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Matrix helpers reviewed
- [x] Selection constraints listed
- [x] Public API sketched for SP-903 / SP-899

---

### Step 1: Implement helper + unit tests
**Status:** ✅ Complete

- [x] `vl-slot-dispatch.mjs`
- [x] Overlap / maxParallel / conflict-wait
- [x] Unit tests

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Contract testCommand — green (lint + typecheck + 17/17 dot tests)

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged (API + event name + overlap semantics)
- [x] Create `.DONE`

**Completion criteria verification:**

- [x] Helper exported + unit-tested: selection / overlap / maxParallel / conflict-wait (17/17 green)
- [x] Engine tick loop unchanged — `src/batch/engine.mjs` untouched (git diff empty for must-not-change paths)
- [x] Contract testCommand green; `.DONE` present

**File scope audit:**

- Must change: `src/batch/engine-lanes/vl-slot-dispatch.mjs` ✓, `tests/batch/vl-slot-dispatch.test.mjs` ✓
- Must not change: `src/batch/engine.mjs`, `src/batch/resume-multi-queue.mjs`, `src/planner/**`, `src/dashboard/**` — all untouched ✓

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Public API: `selectReadyVl(readyVls, runningVls)` → `{status: "dispatch"\|"conflict-wait"\|"idle", vl, blocked, waitingOn}`; `createVlSlotPool(maxParallel)` → `{max, tryAcquire, acquire, release, runningCount, freeSlotCount}` (matrix pool semantics, owned instance, not state-keyed WeakMap); `scopesOverlap(a, b)`; `buildConflictWaitPayload({slot, blocked, waitingOn, runningVlIds, readyCount})` | Locked for SP-903 wire + SP-899 resume + SP-901 dashboard | `src/batch/engine-lanes/vl-slot-dispatch.mjs` |
| Conflict-wait journal event name: **`lane.slot_conflict_wait`** (fits existing `lane.*` family, e.g. `lane.tasks_serialized`); payload is data-only + `event` field; emit via `appendJournalEvent(projectRoot, batchId, VL_SLOT_CONFLICT_WAIT_EVENT, buildConflictWaitPayload(...))` | Documented for SP-903 | `VL_SLOT_CONFLICT_WAIT_EVENT` export |
| Scope overlap delegates to planner's glob-aware `fileScopesOverlap` (`src/planner/file-scope.mjs`) — the exact predicate used for VL packing; entry-level intersection was insufficient (draft 1) because planner scopes include directory/glob entries (`src/**`, `src/batch/`) | Imported, planner files untouched | `scopesOverlap` in helper |
| `conflict-wait` vs `idle`: empty ready list → `idle`; ready VLs all overlap-blocked or serial-queued behind their own running task → `conflict-wait` (payload separates `blockedByOverlap` vs `queuedBehindRunning`) | Unit-tested | `tests/batch/vl-slot-dispatch.test.mjs` |
| `tsconfig.batch.json` include list is curated; new module is not tsc-checked (file-scope forbids tsconfig edit) — covered by unit tests + full JSDoc | Note for SP-903/SP-902 | `tsconfig.batch.json` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-11-30 | Task staged | PROMPT.md and STATUS.md created |
| 2026-11-30 | Scope amend | Split M → S helper; engine wire → SP-903 |
| 2026-11-30 | Step 0 | Preflight: matrix slot pool + tick loop + #358 brief reviewed |
| 2026-11-30 | Step 1 | Helper + 17 unit tests written; overlap reuses planner `fileScopesOverlap` |
| 2026-11-30 | Step 2 | Contract testCommand green: lint + typecheck + 17/17 tests |
| 2026-11-30 | Step 3 | Discoveries logged; completion criteria verified; `.DONE` created |

---

## Blockers

*None*

---

## Notes

Release v2.36.0 — Partial #358 (dispatch helper).
