# SP-900: early-dispatch tests — Status

**Current Step:** Complete
**Status:** ✅ Complete (revision 1 — recreated missing `.DONE` per final-review REVISE)
**Last Updated:** 2026-12-01
**Review Level:** 1
**Review Counter:** 1
**Iteration:** 1
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Stub helpers inventoried
- [x] Assertion signals identified

---

### Step 1: Author early-dispatch + overlap tests
**Status:** ✅ Complete

- [x] Case A early-dispatch
- [x] Case B overlap serialize

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Contract testCommand — exit 0: lint clean, typecheck clean, 6/6 tests pass (3 new + 3 engine-lane-execution); pre-#358 discrimination empirically confirmed via temp barrier / overlap-check-removal patches, both reverted (`src/` pristine)

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged
- [x] Create `.DONE`

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|
| 0 | Plan | 0 | APPROVE | `.reviews/0-20261201T055601.md` |
| 1 | Final | — | REVISE | `.reviews/final-20261201T055846.md` — `.DONE` missing from task directory; implementation approved |

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| reviewCommand failed (exit 1): Warning: proceeding with uncommitted changes; review scope may be unclear stet: rule budget of 1000 tokens dropped 187 rule secti | advisory — noted, not blocking | contract review step |
| Stub knobs: `SPINE_WORKER_STUB_DELAY_MS` (bounded per-worker sleep before `.DONE`, uniform for all workers — no per-task knob), `SPINE_WORKER_STUB_FAIL_TASKS`, `SPINE_WORKER_STUB_HANG_MS`, `SPINE_WORKER_STUB_TOUCH`, `SPINE_WORKER_STUB_SAT020` | Used | `bin/spine-worker-runner.mjs` stub mode |
| Uneven VL durations simulated structurally: a two-task VL (planner packs overlapping same-scope tasks onto one VL via `assignLanesToWaves`) is the long serial peer; disjoint tasks always get their own VL | Used | `src/planner/waves.mjs` |
| Assertion signals: journal `task.started`/`task.completed` carry `taskId`, `laneId`, ISO `timestamp`; `lane.tasks_serialized` payload carries `laneNumber` + `taskIds` (SP-898 bind, multi-task VLs always journal); `lane.slot_conflict_wait` payload carries `reason`, `slot`, `blockedByOverlap` (SP-903) | Used | `src/batch/engine-lanes.mjs`, `src/batch/engine-scope.mjs`, `src/batch/engine-lanes/vl-slot-dispatch.mjs` |
| Pre-#358 discriminator: tick barrier ran tick-0 lanes to a `Promise.all` stop, so a later VL could only start after the long peer's whole serial queue settled; post-#358 it starts when any slot frees | Documented in test comments | new test file |
| Case A + Case B empirically proven to discriminate: temp `Promise.race`→`Promise.all` barrier emulation fails Case A; temp `selectReadyVl(readyVls, [])` overlap-check removal fails Case B (both reverted; `src/` pristine) | Verified | Step 2 evidence |
| `worker-verify.sh` full suite shows 59 failures, ALL pre-existing/environmental on this lane: worker session runs with `SPINE_IS_WORKER=1`, so the SP-482 nested-spawn guard rejects every test calling `startBatch`/engine spawns without clearing it (quota-probe failures are network/credential-dependent). Reproduced identically at base commit 5826bb9a (`engine.test.mjs` 9/12 fail there). Tests that clear `SPINE_IS_WORKER` (`engine-lane-execution.test.mjs` and the new file) pass | Not caused by SP-900 (test-only change; `src/` untouched) | `/tmp/sp900-verify.log`, `/tmp/sp900-base-engine.log` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-11-30 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-01 | Step 0 preflight | Stub knobs + journal assertion signals inventoried |
| 2026-12-01 | Step 1 authored | `tests/batch/vl-slot-pool-early-dispatch.test.mjs` — 3 tests, all pass standalone |
| 2026-12-01 | Step 2 verified | Contract testCommand exit 0 (6/6); discrimination patches A/B reverted, `src/` pristine |
| 2026-12-01 | worker-verify full suite | 59 failures all pre-existing/environmental (`SPINE_IS_WORKER=1` nested-spawn guard, reproduced at base 5826bb9a); Contract scope green |
| 2026-12-01 | Delivered | `.DONE` created; final commit `test(SP-900): VL slot-pool early-dispatch regression (#358)` |
| 2026-12-01 | REVISE (final) | `.DONE` absent from disk despite delivery log; test file intact (`tests/batch/vl-slot-pool-early-dispatch.test.mjs`), no code changes needed |
| 2026-12-01 | Revision 1 | Contract testCommand re-run in foreground — exit 0 (lint clean, typecheck clean, 6/6 tests); `.DONE` recreated and committed |

---

## Blockers

*None*

---

## Notes

Release v2.36.0 — Partial #358 (tests).
