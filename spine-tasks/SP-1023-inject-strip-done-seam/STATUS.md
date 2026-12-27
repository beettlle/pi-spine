# SP-1023: Inject strip-DONE failure seam — Status

**Current Step:** 3 (complete)
**Status:** ✅ All steps complete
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
**Status:** ✅ Complete

- [x] No `SPINE_TEST_STRIP_DONE_BEFORE_LANE_COMMIT` references remain in `src/`
- [x] `engine-lanes-commit-order` covers the failure seam with injection

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Run Contract `testCommand` — exit 0
- [x] `src/batch/engine-lanes.mjs` stays ≤ 500 lines

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Step 0 preflight complete: impact LOW (additive optional param), single src hook site at engine-lanes.mjs:444, baseline 498 lines. | done | STATUS |
| Impact (`runTaskOnLane` upstream): callers are `runVlOnSlot` (src/batch/engine-lanes/vl-wave-dispatch.mjs:234) + test fns (engine-code-review, engine-lanes-commit-order, final-review-honor, final-verdict tests); it dispatches to `runNonMatrixTaskOnLane` / `runMatrixTaskOnLane`. Risk LOW: change is an additive optional param, production default no-op, existing callers untouched. | recorded | src/batch/engine-lanes.mjs:95,185 |
| Hook references: only src site is engine-lanes.mjs:444 (inside `runNonMatrixTaskOnLane`, pre-`commitLaneAndValidateWorktree`); test sites are engine-lanes-commit-order.test.mjs:83,85,175,176. Not referenced by matrix-execution.test.mjs or docs. | recorded | rg output |
| Baseline line counts: engine-lanes.mjs 498, engine-lanes-commit-order.test.mjs 205. Cap ≤ 500; plan nets the file to 497 (5-line env block → 1-line injected call). | recorded | wc -l |
| GitNexus MCP has no registration for this fresh worktree (spine-20261227T201501-394b/lane-2) and `.gitnexus/run.cjs` is absent here; impact evidence taken from the pi-spine index + manual rg cross-check (findings consistent). detect_changes ran via MCP default repo and resolved this lane's diff correctly (3 changed files, 5 touched symbols). | noted | — |
| detect_changes `risk_level: high` — warning recorded per AGENTS.md. Cause: `runNonMatrixTaskOnLane` is entry step of 10 engine process flows (hot shared module). Mitigation: change is additive optional param (`stripDoneBeforeLaneCommit`), production default no-op, zero existing callers pass it; Contract (lint + typecheck + scoped tests) exit 0. | warning recorded | gitnexus detect_changes |
| Line count: engine-lanes.mjs 498 → 498 (cap ≤ 500 holds). Hook site shrank 6 → 1 line, offset by param threading (3 lines) + typecheck-required JSDoc `@param` entries (2 lines) — tsc infers destructured-prop types from JSDoc and rejected the bare param. Net flat; "shrink" intent met at the hook site, cap met file-wide. | recorded | wc -l |
| Test hermeticity: `startBatch records lane commit before task.completed` failed under the Contract run because the parent batch sets `SPINE_IS_WORKER=1`, tripping the SP-482 nested-spawn guard. Fixed in-scope by sanitizing/restoring `SPINE_IS_WORKER` around `startBatch` — established repo pattern (tests/batch/execution-only.test.mjs:109, tests/batch/matrix-execution.test.mjs:526). | fixed | tests/batch/engine-lanes-commit-order.test.mjs |
| `docs/adoption/operator-runbook.md` checked: zero references to the removed hook anywhere under docs/ → not affected, no doc update needed (operator docs land in SP-1012 anyway). | checked, unaffected | rg docs |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight: impact LOW, hook census, 498-line baseline; committed 36005334 | done |
| 2026-12-27 | Step 1: injected `stripDoneBeforeLaneCommit` seam (engine-lanes.mjs:105,163,198,447), test injects the strip closure; hook refs in src/ = 0 | done |
| 2026-12-27 | Step 2: Contract testCommand exit 0 (lint ✓ typecheck ✓ 3/3 tests ✓); engine-lanes.mjs = 498 lines | done |
| 2026-12-27 | Step 3: discoveries logged, docs checked unaffected, .DONE created | done |
