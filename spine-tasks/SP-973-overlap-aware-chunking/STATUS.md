# SP-973: Overlap-aware ready-set chunking — Status

**Current Step:** 2
**Status:** 🟡 In Progress
**Last Updated:** 2026-12-20
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `partitionReadySets` and `buildPlan` (upstream); record callers in STATUS
- [x] Re-read SP-970/SP-971/SP-972 code as landed on `main`

---

### Step 1: Component packing
**Status:** ✅ Complete

- [x] Add `maxParallel` (optional) to `partitionReadySets` and implement the segment/fill algorithm from the Mission, with `chunkReason` on every `waveMetadata` entry
- [x] Keep count-only and sorted-order paths when `maxParallel` is omitted
- [x] `buildPlan` passes `maxParallel`

---

### Step 2: Acceptance replay fixture
**Status:** 🟡 In Progress

- [ ] `tests/planner/ready-set-overlap-packing.test.mjs`: ~19 independent tasks shaped like the #436 batch, with overlapping `App/**`, `Features/**`, `Core/Playback/**`, `Core/State/**` globs plus disjoint singles, an S/M mix, and some Review Level 2. Use `maxParallel: 3`, `split`, `maxWeight: 9`. Run `partitionReadySets` then `assignLanesToWaves`, and assert that no wave has an idle lane while another lane carries more than 1.5× the wave's average lane weight, unless that lane is a single segment of one component
- [ ] Assert no two lanes in one tick overlap (reuse `fileScopesOverlap`), every task appears exactly once, and `chunkReason` values are in `count | weight | overlap | null`
- [ ] Determinism: shuffled input yields identical waves

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Run Contract `testCommand` — exit 0
- [ ] If an existing chunking or weight-packing expectation changes, change it only where `maxParallel` is now passed, and log each change with its reason in STATUS Discoveries

---

### Step 4: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus impact `partitionReadySets` upstream: **LOW risk**. d1 `buildPlan` (src/planner/index.mjs); d2 `startBatch` (src/batch/engine.mjs), `buildSequencePlan` (src/batch/sequence-plan.mjs), `runPreflightPlanCheck` (src/config/preflight/integrate-plan.mjs); d3 `runSpineSequence` (src/cli/sequence.mjs), `runBatchPreflight` (src/config/spine-preflight-lib.mjs). Processes touched: RunSpineSequence, StartBatchDetached, RunPreflightPlanCheck. | Recorded; additive `maxParallel`/`chunkReason` only, engine/sequence files untouched | GitNexus impact (main repo index) |
| GitNexus impact `buildPlan` upstream: **LOW risk**. d1 `startBatch`, `buildSequencePlan`, `runPreflightPlanCheck`; d2 `runSpineSequence`, `runBatchPreflight`; d3 `runDetachedStartPreflight` (src/batch/detached-wait.mjs), `runSequence` (src/batch/sequence-run.mjs). | Recorded | GitNexus impact (main repo index) |
| MCP index is 68 commits behind HEAD; SP-970/971/972 verified by reading landed code in this worktree + git log (SP-970 5a371bf4, SP-971 b44cc1fa, SP-972 53116fb5). | Confirmed landed | src/planner/waves.mjs, src/planner/graph.mjs, src/planner/overlap-components.mjs |
| SP-972's `overlap-components.mjs` already imports `resolveTaskWeight` from `waves.mjs`; adding `buildOverlapComponents` import into `waves.mjs` forms an ESM cycle. Safe: both modules use each other's bindings only inside function bodies, never at top-level evaluation. | Accepted | src/planner/waves.mjs, src/planner/overlap-components.mjs |
| `buildPlan` passes `config.lanes?.maxParallel ?? null` (the *configured* value, not the defaulted 1) so callers without `lanes.maxParallel` keep today's output — matches PROMPT "callers omitting `maxParallel` keep today's output". Audited every buildPlan-driven test in the contract set: integration.test.mjs uses default `warn` mode (unsplit), chunking test uses `lanes.maxParallel: 4` with disjoint fixtures (same chunks fall out of segment packing), weight-packing buildPlan tests have no `lanes` (legacy path). No existing expectation changes. | Decision recorded | src/planner/index.mjs |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-19 | Task staged | PROMPT.md and STATUS.md created (v2.43.0, #436 core) |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
