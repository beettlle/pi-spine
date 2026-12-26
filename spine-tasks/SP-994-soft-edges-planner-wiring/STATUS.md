# SP-994: Soft edges as planner tie-breakers — Status

**Current Step:** Done
**Status:** ✅ Complete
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
**Status:** ✅ Complete

- [x] `tests/planner/soft-edges-plan.test.mjs` (fixture tasks root): SP-358 ordered after SP-341/348/350 in one ready-set; SP-345 after SP-338 in one lane; a soft cycle reported as unhonored (no throw); no-`prefer` baseline deep-equal; human section text

  8 tests, all green: the two #470 cases (ready-set order deep-equal `[338, 341, 348, 350, 345, 358]` — SP-345's rank-1 demotion proves the tie-break; serial lane `[338, 345]`), cycle → `unhonored: [{ after: 'SP-503', before: 'SP-501', reason: 'cycle' }]` with no throw, no-`prefer` vs empty-`prefer` deep-equal (after stripping `generatedAt` and temp `metadata.tasksRoot`) with `softEdges` absent in both, human section present with reason / omitted when empty, plus two unit tests: `compareTaskPriority` rank flips lexicographic order, and `assignLanesToWaves` re-orders a lane when priority placed the follower first (the case the wave-order tie-break alone cannot fix).
- [x] Run Contract `testCommand` — exit 0

  `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test …` (all 8 scoped files) → **exit 0**; scoped total 73/73 pass. Extra diligence: full `tests/planner/*.test.mjs` 212/212 pass. An extended set of batch/sequence tests (10 files, beyond the contract) shows 9 failures, verified **pre-existing at the lane base commit** (`ac61fb1f`) — unrelated to SP-994.

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

Completion criteria: soft edges reorder ready-sets and lanes without blocking (cycle drops are reported, never thrown) ✓; the plan lists unhonored soft edges with reasons (`plan.softEdges` + human "Unhonored soft edges" section) ✓; no-`prefer` plans byte-identical with no `softEdges` key, scoped tests green (contract exit 0, 73/73) ✓. Documentation itself lands in SP-988/SP-989 per PROMPT. SP-983 (wave deferral) remains open by design.

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Wiring `buildPlan` → `soft-edges.mjs` pulls that file into the `tsconfig.batch.json` project for the first time (transitively via `src/batch/engine.mjs`), surfacing 3 **pre-existing** JSDoc inference errors intrinsic to the SP-982 module (reproduced by standalone typecheck at base `ac61fb1f`). | **Deny-list exception applied — type-only, zero runtime change**: `const dropped` annotated `@type {DroppedSoftEdge[]}`; `compareDroppedEdges` params widened to a structural supertype (`reason: string`). Diff is one inserted annotation comment + one JSDoc block replacement; semantics unchanged (module's own SP-982 suite still green). Contract gate (`typecheck` exit 0) is impossible without it; PROMPT Do NOT forbids semantic changes only. Flagged for engine review. | `src/planner/soft-edges.mjs` (2 JSDoc hunks) |
| `reportSoftEdges` orders ticks within a wave (`compareLaneOrder` includes `tickIndex`), so a surviving soft edge whose ends land in different ticks/lane-groups of the same wave can legitimately report `lane_order` (earlier tick runs first). Relevant to SP-983 wave deferral. | Noted; behavior matches SP-982 docs | tests + STATUS |
| GitNexus `detect_changes` could not run for this worktree (not a registered repo; main-repo index 49 commits behind main). Pre-edit upstream impact for all three symbols recorded at Step 0 (all LOW, blast radius enumerated). | Accepted; CLI `node .gitnexus/run.cjs` unavailable in worktree | Step 0 |
| Fixture task folders must match `TASK_FOLDER_RE` (`^SP-\\d{3,}-slug$`, uppercase ID); lowercase folders are silently skipped by `discoverTasks`. | Test-helper note | `tests/planner/soft-edges-plan.test.mjs` |
| 9 failures in extended batch/sequence tests (`batch-start-wave`, `sequence`, etc.) pre-date SP-994 — identical failures at lane base `ac61fb1f`. | Out of scope; not introduced by this task | /tmp base-worktree verification |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-26 | Step 0: GitNexus upstream impact ×3 | LOW risk on all; additive-param plan |
| 2026-12-26 | Steps 1–2: rank tie-break, lane order, `plan.softEdges`, human section | committed `ed1a2cee` |
| 2026-12-26 | Step 3: contract testCommand + type-only soft-edges fix | exit 0; 73/73 scoped, 212/212 planner |
| 2026-12-26 | Step 4: discoveries logged, .DONE | complete |
| 2026-12-26 | Retry after contract failure (PROMPT amendment: JSDoc/type-only edits to `src/planner/soft-edges.mjs` now allowed; fix already on main): packet re-synced (`be0e7032`), all SP-994 wiring + test artifacts verified present, Contract `testCommand` re-run in foreground → **exit 0** (lint clean, both tsconfig projects clean, 73/73 scoped tests). | .DONE recreated |
