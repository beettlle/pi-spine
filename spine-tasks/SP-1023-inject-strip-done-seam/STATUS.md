# SP-1023: Inject strip-DONE failure seam — Status

**Current Step:** 0
**Status:** 🔄 Step 0 Preflight in progress
**Last Updated:** 2026-12-27
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on the strip-DONE site in `engine-lanes.mjs`; record callers and risk in STATUS
- [x] `rg -n 'SPINE_TEST_STRIP_DONE_BEFORE_LANE_COMMIT' src tests`
- [x] `wc -l src/batch/engine-lanes.mjs`

---

### Step 1: Inject strip-DONE seam
**Status:** ⬜ Not Started

- [ ] No `SPINE_TEST_STRIP_DONE_BEFORE_LANE_COMMIT` references remain in `src/`
- [ ] `engine-lanes-commit-order` covers the failure seam with injection

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/engine-lanes.mjs` stays ≤ 500 lines

---

### Step 3: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Step 0 preflight complete: impact LOW (additive optional param), single src hook site at engine-lanes.mjs:444, baseline 498 lines. | done | STATUS |
| Impact (`runTaskOnLane` upstream): callers are `runVlOnSlot` (src/batch/engine-lanes/vl-wave-dispatch.mjs:234) + test fns (engine-code-review, engine-lanes-commit-order, final-review-honor, final-verdict tests); it dispatches to `runNonMatrixTaskOnLane` / `runMatrixTaskOnLane`. Risk LOW: change is an additive optional param, production default no-op, existing callers untouched. | recorded | src/batch/engine-lanes.mjs:95,185 |
| Hook references: only src site is engine-lanes.mjs:444 (inside `runNonMatrixTaskOnLane`, pre-`commitLaneAndValidateWorktree`); test sites are engine-lanes-commit-order.test.mjs:83,85,175,176. Not referenced by matrix-execution.test.mjs or docs. | recorded | rg output |
| Baseline line counts: engine-lanes.mjs 498, engine-lanes-commit-order.test.mjs 205. Cap ≤ 500; plan nets the file to 497 (5-line env block → 1-line injected call). | recorded | wc -l |
| GitNexus MCP has no registration for this fresh worktree (spine-20261227T201501-394b/lane-2) and `.gitnexus/run.cjs` is absent here; impact evidence taken from the pi-spine index + manual rg cross-check (findings consistent). detect_changes will run via MCP default repo if resolvable at commit time. | noted | — |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
