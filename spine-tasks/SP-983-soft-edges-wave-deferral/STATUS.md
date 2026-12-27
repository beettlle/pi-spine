# SP-983: Soft-edge wave deferral and `waves.honorSoftEdges` — Status

**Current Step:** Step 5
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
**Status:** ✅ Complete

- [x] Run Contract `testCommand` — exit 0

> **Verification (2026-12-27, foreground):** `npm run lint` ✅ · `npm run typecheck` (tsconfig + tsconfig.batch) ✅ ·
> Contract scoped tests ✅ — `CONTRACT_EXIT=0`. Extra: full `tests/planner/` suite 259/259 pass, settings/config
> suites 95/95 pass.

> **detect_changes:** `partial: true` (`risk_level: unknown`) — GitNexus index 20 commits stale; `buildPlan`
> touched (matches Step-0 exact impact, risk LOW), `soft-edges.mjs` unmapped by the stale index. Zero affected
> processes was treated as "unseen, not unaffected": re-verified via the full planner suite and the caller-level
> plan-shape tests (default plans without `prefer` are byte-identical; assert in `soft-edges-plan.test.mjs`).

---

### Step 5: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| `reportSoftEdges` gained an optional `blocked` param: a refused `tiebreak` edge that is still violated reports `would_add_wave` instead of `lane_order`; a blocked edge observed honored (soft-rank lane tie-break) stays honored — required to keep the SP-994 plan tests (in the Contract) green and to preserve the report's observational semantics | In scope (`src/planner/soft-edges.mjs`) | `reportSoftEdges` |
| `waves.honorSoftEdges: "off"` skips normalize/rank/deferral/report entirely and omits the `softEdges` plan key, so the plan deep-equals the no-`prefer` plan (asserted by test) | In scope | `src/planner/index.mjs` |
| Added `waves.honorSoftEdges` to `src/config/settings-fields.mjs` (enum) and to the expected-paths list in `tests/config/settings-fields.test.mjs` — advisory-scope edits so the schema's `suggestedCommand` (`spine settings set waves.honorSoftEdges …`) resolves to a registered setting; settings suites pass (95/95) | Advisory scope, noted for reviewer | `src/config/settings-fields.mjs`, `tests/config/settings-fields.test.mjs` |
| Wave size warnings (`waves.mode: "warn"`) now observe the deferred layout (`deferral.waves`) instead of raw `topoWaves` output — identical unless a deferral moved a task | In scope | `src/planner/index.mjs` |
| Strict-mode deferral is implemented as Kahn layering over hard deps + same-wave soft constraints (minimal-wave assignment; greedy cycle rejection mirroring `normalizeSoftEdges`); transitive dependents shift automatically and unconstrained tasks keep their `topoWaves` layer. Combined hard+soft constraint cycles are impossible for valid topo input (hard edges strictly increase wave index, constraints are horizontal), so the defensive unassigned-node throw is unreachable in `buildPlan` | In scope | `deferSoftEdgeTasks` / `deferStrict` |
| Same-wave lane violations cannot surface post-SP-994 when the soft-rank lane re-order applies (rank 1 sorts after rank 0 within a lane); the `would_add_wave` path exercises the case where `after` has higher critical-path priority and packs into an earlier lane (blocked-fixture test) | Test design note | `tests/planner/soft-edges-deferral.test.mjs` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
