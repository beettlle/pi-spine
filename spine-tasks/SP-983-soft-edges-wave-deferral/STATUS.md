# SP-983: Soft-edge wave deferral and `waves.honorSoftEdges` — Status

**Current Step:** Step 1
**Status:** 🔄 In Progress
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `buildPlan` (upstream); record risk in STATUS

> **Impact (2026-12-27):** `buildPlan` upstream blast radius — risk **LOW** (epistemic: exact), 7 impacted
> (depth 1: `startBatch` in `src/batch/engine.mjs`, `buildSequencePlan` in `src/batch/sequence-plan.mjs`,
> `runPreflightPlanCheck` in `src/config/preflight/integrate-plan.mjs`; affected processes: StartBatchDetached,
> RunSpineSequence, RunSequence, RunPreflightPlanCheck; modules Preflight/Batch/Cli). All callers consume the
> plan output shape, which is unchanged — deferral happens between `topoWaves` and `partitionReadySets` inside
> `buildPlan`. Deny-listed files (`src/batch/engine.mjs`, `src/planner/graph.mjs`) are not touched.
> Note: GitNexus index flagged `staleness: behind` (20 commits) — informational only; the caller set matches source.

---

### Step 1: Config
**Status:** ⬜ Not Started

- [ ] `waves.honorSoftEdges` validates (`tiebreak` | `strict` | `off`); default `tiebreak`; `off` ignores `prefer` entirely

---

### Step 2: Deferral
**Status:** ⬜ Not Started

- [ ] `tiebreak` defers only when free; `strict` always defers and may add waves; the hard-order invariant holds in both

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] `tests/planner/soft-edges-deferral.test.mjs`: free deferral; blocked deferral → `would_add_wave`; strict adds a wave and shifts a dependent; `off` equals the no-`prefer` plan; invariant check over each fixture

---

### Step 4: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Run Contract `testCommand` — exit 0

---

### Step 5: Documentation & Delivery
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
