# SP-982: Soft-edge normalization and report module — Status

**Current Step:** — (all steps complete)
**Status:** 🔄 In Progress
**Last Updated:** 2026-12-24
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Confirm SP-981's `prefer` shape in `loadDependenciesJson` and the `plan.waves` lane shape in `buildPlan`; record both in STATUS

**Preflight findings (recorded per PROMPT Step 0):**

1. **SP-981 `prefer` shape** — `loadDependenciesJson(tasksRoot)` (`src/tasks/packet/merge-deps.mjs`) returns `{ version, tasks, prefer: Record<string, string[]> }`. `prefer[taskId]` lists tasks the task prefers to land AFTER. Defaults to `{}`; malformed (non-object) normalizes to `{}`; never merged into hard deps.
2. **`plan.waves` lane shape** — `buildPlan` (`src/planner/index.mjs`) emits waves from `assignLanesToWaves` (`src/planner/waves.mjs`): each wave is `{ index, taskIds: string[], virtualLaneCount, ticks: Array<{ index, lanes: string[][] }>, laneAssignments: Record<string, { virtualLane, tick, laneInTick }>, weight, reviewLevel2Count, profileCounts }`.
3. GitNexus impact on `compareTaskIds` (only symbol imported by the new module): MEDIUM risk reflects its existing callers if modified — this task imports it read-only and edits no existing file. Both new files have zero callers (PROMPT risk note: blast radius 0).

---

### Step 1: Normalize and rank
**Status:** ✅ Complete

- [x] `normalizeSoftEdges` drops not-selected, self, hard-conflict (direct and transitive), and cycle-closing edges deterministically, with reasons
- [x] `softEdgeRank` ranks preferred predecessors lower

---

### Step 2: Report
**Status:** ✅ Complete

- [x] `reportSoftEdges` classifies honored, dropped, `earlier_wave`, and `lane_order`

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] `tests/planner/soft-edges.test.mjs`: the two #470 consumer cases (SP-358 after SP-341/348/350; SP-345 after SP-338), a soft cycle dropped deterministically (no throw), direct and transitive hard-edge conflicts, not-selected ends, rank order, and each report reason
- [x] Run Contract `testCommand` — exit 0

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Reason precedence pinned as `not_selected` → `self` → `hard_edge_conflict` → `cycle` (matches PROMPT reason list order); cycle drops = greedy acceptance of canonically-sorted candidates, so the dropped edge is the `(after, before)` pair sorting last among its cycle | Documented in module header JSDoc | `src/planner/soft-edges.mjs` |
| `softEdgeRank` = longest-chain level ranking; absent keys read as 0 (`rank[id] ?? 0`); cyclic input never throws, cycle members stay 0 | Documented in JSDoc | `src/planner/soft-edges.mjs` |
| `reportSoftEdges` positions scan `wave.ticks[].lanes` (buildPlan shape); waves without `ticks` fall back to single implicit lane ordered by `taskIds`; ends missing from waves count as honored (unhonored conditions are exhaustive) | Documented in JSDoc | `src/planner/soft-edges.mjs` |
| Report outputs sort canonically by `(after, before)` so results are independent of input order | Documented in JSDoc | `src/planner/soft-edges.mjs` |
| GitNexus `detect_changes` reports 0 affected processes — index is 35 commits behind and the new module has zero callers (SP-994 wires it) | No action | — |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
