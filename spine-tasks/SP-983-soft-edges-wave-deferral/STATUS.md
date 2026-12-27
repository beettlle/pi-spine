# SP-983: Soft-edge wave deferral and `waves.honorSoftEdges` — Status

**Current Step:** Step 4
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
**Status:** ✅ Complete

- [x] `waves.honorSoftEdges` validates (`tiebreak` | `strict` | `off`); default `tiebreak`; `off` ignores `prefer` entirely

---

### Step 2: Deferral
**Status:** ✅ Complete

- [x] `tiebreak` defers only when free; `strict` always defers and may add waves; the hard-order invariant holds in both

---

### Step 3: Tests
**Status:** ✅ Complete

- [x] `tests/planner/soft-edges-deferral.test.mjs`: free deferral; blocked deferral → `would_add_wave`; strict adds a wave and shifts a dependent; `off` equals the no-`prefer` plan; invariant check over each fixture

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
| `reportSoftEdges` gained an optional `blocked` param: a refused `tiebreak` edge that is still violated reports `would_add_wave` instead of `lane_order`; a blocked edge observed honored (soft-rank lane tie-break) stays honored — required to keep the SP-994 plan tests (in the Contract) green and to preserve the report's observational semantics | In scope (`src/planner/soft-edges.mjs`) | `reportSoftEdges` |
| `waves.honorSoftEdges: "off"` skips normalize/rank/deferral/report entirely and omits the `softEdges` plan key, so the plan deep-equals the no-`prefer` plan (asserted by test) | In scope | `src/planner/index.mjs` |
| Added `waves.honorSoftEdges` to `src/config/settings-fields.mjs` (enum) and to the expected-paths list in `tests/config/settings-fields.test.mjs` — advisory-scope edits so the schema's `suggestedCommand` (`spine settings set waves.honorSoftEdges …`) resolves to a registered setting; settings suites pass (95/95) | Advisory scope, noted for reviewer | `src/config/settings-fields.mjs`, `tests/config/settings-fields.test.mjs` |
| Wave size warnings (`waves.mode: "warn"`) now observe the deferred layout (`deferral.waves`) instead of raw `topoWaves` output — identical unless a deferral moved a task | In scope | `src/planner/index.mjs` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
