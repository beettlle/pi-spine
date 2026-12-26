# SP-994: Soft edges as planner tie-breakers — Status

**Current Step:** Step 3
**Status:** 🔄 In Progress
**Last Updated:** 2026-12-26
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `compareTaskPriority`, `assignLanesToWaves`, `buildPlan` (upstream); record risk in STATUS

  Risk (GitNexus, main-repo index — this worktree is not separately registered; call structure verified against worktree files by reading them):
  - `compareTaskPriority` upstream: **LOW** — direct callers `packOverlapAwareReadySet`, `partitionReadySets` (src/planner/waves.mjs); depth-2 `buildPlan`; depth-3 `startBatch`, `buildSequencePlan`, `runPreflightPlanCheck`. No other src callers (grep-confirmed).
  - `assignLanesToWaves` upstream: **LOW** — direct caller `planWaves` → `buildPlan` → batch/preflight flows. Also called directly by tests/planner/ready-set-overlap-packing.test.mjs (named-args object → additive optional param is safe).
  - `buildPlan` upstream: **LOW** — direct callers `startBatch` (src/batch/engine.mjs), `buildSequencePlan` (src/batch/sequence-plan.mjs), `runPreflightPlanCheck` (src/config/preflight/integrate-plan.mjs).
  - Plan: all changes are additive optional parameters (`softRankByTask = null`); null/absent rank keeps every existing ordering path byte-identical.

---

### Step 1: Ordering
**Status:** ✅ Complete

- [x] Soft-edge rank breaks `compareTaskPriority` ties; same-lane order honors soft edges; no `prefer` → identical plans

  - `compareTaskPriority(priorityByTask, softRankByTask = null)` (`src/planner/graph.mjs`): after `dependents` and `chain` tie, lower `softEdgeRank` sorts first; missing rank reads 0; null/empty map keeps ordering byte-identical.
  - `partitionReadySets` + `packOverlapAwareReadySet` (`src/planner/waves.mjs`): optional `softRankByTask` threaded through both comparators (`packWeightedReadySet` untouched — it preserves the already-ranked caller order).
  - `assignLanesToWaves` / `planWaves`: optional `softRankByTask`; after greedy placement, each output lane is stable-sorted by soft rank, so a preferred predecessor runs first even when critical-path priority placed the follower earlier in the wave. Stable sort + rank-less-reads-0 keeps no-`prefer` plans byte-identical (verified by test).

### Step 2: Plan field and output
**Status:** ✅ Complete

- [x] `plan.softEdges` from `reportSoftEdges`; human "Unhonored soft edges" section, omitted when empty

  - `buildPlan` (`src/planner/index.mjs`): when `depsJson.prefer` is non-empty, normalizes edges against selected tasks + filtered hard `depsByTask`, computes `softEdgeRank`, passes it into `partitionReadySets` and `planWaves`, and adds `softEdges: { honored, unhonored }` from `reportSoftEdges` over the emitted waves. No `prefer` → no `softEdges` key (gated on `Object.keys(prefer).length > 0`, so an empty `prefer` behaves like absence). Soft edges never touch `findCyclePath`/`topoWaves`/`depsByTask`.
  - `formatPlanHuman` (`src/planner/format-plan.mjs`): "Unhonored soft edges:" section after the wave listing, one line per edge — `  <after> prefers to land after <before> (<reason>)` — omitted when `softEdges` is absent/empty.

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `tests/planner/soft-edges-plan.test.mjs` (fixture tasks root): SP-358 ordered after SP-341/348/350 in one ready-set; SP-345 after SP-338 in one lane; a soft cycle reported as unhonored (no throw); no-`prefer` baseline deep-equal; human section text
- [ ] Run Contract `testCommand` — exit 0

---

### Step 4: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
