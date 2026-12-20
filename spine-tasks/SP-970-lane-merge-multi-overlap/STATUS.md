# SP-970: Merge lanes when a task overlaps several lanes — Status

**Current Step:** Done
**Status:** ✅ Complete — all steps finished
**Last Updated:** 2026-12-19
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `assignLanesToWaves` (upstream); record callers in STATUS
- [x] Read the lane loop and tick assignment; note how `virtualLaneForTask` indices feed ticks

**Impact (GitNexus, risk LOW, epistemic exact):** depth 1 `planWaves` (waves.mjs) → depth 2 `buildPlan` (planner/index.mjs) → depth 3 `startBatch` (batch/engine.mjs), `buildSequencePlan` (batch/sequence-plan.mjs), `runPreflightPlanCheck` (config/preflight/integrate-plan.mjs); processes `runSpineSequence` + `RunPreflightPlanCheck` affected. Output shape (`virtualLaneCount`, `ticks`, `laneAssignments`) must stay unchanged. Note: `tests/planner/lanes.test.mjs` imports the thin re-export `src/planner/lanes.mjs` which re-exports this function.

**Lane loop read:** for each wave task, the loop scans lanes in index order and places the task in the **first** lane with no same-`parentTaskId` conflict that its `fileScope` overlaps (`taskOverlapsLane` → `fileScopesOverlap`); otherwise appends a new lane. After the loop, `virtualLaneCount = virtualLanes.length`, `tick = floor(virtualLane / maxParallel)`, `laneInTick = virtualLane % maxParallel` (when `queueExcess`), all read from `virtualLaneForTask`. Bug: a task overlapping lanes 0 and 1 joins lane 0 but lane 1 survives, so the overlapped task in lane 1 can share a tick with the merged pair.

---

### Step 1: Lane merge
**Status:** ✅ Complete

- [x] Collect every virtual lane the task overlaps (skipping same-parent matrix lanes), not just the first
- [x] Zero overlaps: new lane. One: join it. Several: merge them into the lowest index, append the task, remove the merged lanes, and remap `virtualLaneForTask` so indices stay dense and ordered
- [x] Tick/laneInTick assignment unchanged apart from using the remapped indices

---

### Step 2: Tests
**Status:** ✅ Complete

- [x] `tests/planner/lanes-multi-overlap.test.mjs`: A (`a/**`) and B (`b/**`) disjoint, C (`a/x.mjs`, `b/y.mjs`) overlaps both → A, B, C on one virtual lane; A's lane and B's lane never share a tick
- [x] Chain case: three disjoint lanes then one task overlapping all three → single lane, `virtualLaneCount` 1
- [x] Matrix rows of one parent still parallelize; a disjoint task stays on its own lane
- [x] Existing lane tests pass unchanged

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] Run Contract `testCommand` — exit 0 (lint ✓, typecheck ✓, 39 planner tests ✓)

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Same-parent matrix rows intentionally share a tick with overlapping scopes (the kept exception), so the test invariant sweep exempts same-parent pairs from the "no overlapping lanes per tick" check — the completion criterion holds modulo that documented exception. | Kept per PROMPT mission | `tests/planner/lanes-multi-overlap.test.mjs` (`assertNoOverlappingLanesShareTick`) |
| A non-matrix task overlapping matrix row lanes merges those lanes (rows have identical inherited scopes, so overlap with one row implies overlap with all) — rows lose parallelism only when a foreign task genuinely conflicts with them. | By design (multi-overlap fix) | `src/planner/waves.mjs` merge branch |
| GitNexus `detect_changes` post-edit: 2 changed symbols (`assignLanesToWaves` + inner `index` property), affected_processes empty, risk_level low. | Clean | GitNexus output, pre-commit |
| `tests/planner/lanes.test.mjs` and `lanes-parallel.test.mjs` exercise the thin re-export `src/planner/lanes.mjs` → same canonical implementation in `waves.mjs`. | No action needed | `src/planner/lanes.mjs` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-19 | Task staged | PROMPT.md and STATUS.md created (v2.43.0, #436 core) |
| 2026-12-20 | Step 0 | GitNexus impact (risk LOW): planWaves → buildPlan → startBatch/buildSequencePlan/runPreflightPlanCheck; lane loop + tick mapping read |
| 2026-12-20 | Step 1 | Multi-overlap lane merge implemented in `src/planner/waves.mjs` |
| 2026-12-20 | Step 2 | 5 tests in `tests/planner/lanes-multi-overlap.test.mjs` green |
| 2026-12-20 | Step 3 | Contract testCommand (lint + typecheck + 39 tests) exit 0 |
| 2026-12-20 | Step 4 | Discoveries logged, .DONE created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
