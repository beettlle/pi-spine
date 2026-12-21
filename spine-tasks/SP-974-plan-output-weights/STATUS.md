# SP-974: Richer plan output (weights, profile, split reason) — Status

**Current Step:** Complete
**Status:** ✅ Done — REVISE findings addressed, pending engine re-review
**Last Updated:** 2026-12-21
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `buildPlan` and `formatPlanHuman` (upstream); record JSON consumers in STATUS
- [x] `rg` for consumers of `plan.tasks[...]` / `plan.waves[...]` fields to confirm additive-only

---

### Step 1: JSON fields
**Status:** ✅ Complete

- [x] Task entries gain `size`, `reviewLevel`, `profile`, `weight`; wave entries gain `weight`, `reviewLevel2Count`, `profileCounts`; existing fields unchanged

---

### Step 2: Human output and tests
**Status:** ✅ Complete

- [x] `formatPlanHuman` prints per-task weight and the per-wave summary line described in the Mission
- [x] `tests/planner/plan-output-weights.test.mjs`: fixture with S/M, L2, two profiles and a `split` ready-set → assert JSON fields, wave sums, and `chunkReason`; assert human lines for split and unsplit waves
- [x] Update `tests/planner/format-plan.test.mjs` expectations only for the new lines

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] Run Contract `testCommand` — exit 0

---

### Step 4: Documentation & Delivery
**Status:** ⏸ Superseded by REVISE — `.DONE` withdrawn

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

### REVISE Fix (final review final-20261221T002315)
**Status:** ✅ Complete

- [x] `tests/planner/plan-output-weights.test.mjs`: `withFixturePlan(callback)` keeps `tasksRoot` alive while `formatPlanHuman(plan)` runs; cleanup afterwards
- [x] Standalone `node --test tests/planner/plan-output-weights.test.mjs` passes without `SPINE_WORKER_STUB=1` — 4/4
- [x] `npm test` green — 3862/3862 (run with worker-session env vars unset; with `SPINE_IS_WORKER=1` inherited, 60 spawn-based `startBatch`/`spine run` tests fail on the SP-482 nested-batch guard — environmental, not a lane regression)
- [x] Contract `testCommand` re-run — exit 0
- [x] Re-create `.DONE`

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|
| 0 | Plan | 0 | APPROVE | `.reviews/0-20261221T002247.md` |
| — | Final | all | REVISE | `.reviews/final-20261221T002315.md` |

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus impact: `buildPlan` upstream LOW risk — direct callers `startBatch` (src/batch/engine.mjs), `buildSequencePlan` (src/batch/sequence-plan.mjs), `runPreflightPlanCheck` (src/config/preflight/integrate-plan.mjs); all read existing fields only. `formatPlanHuman` upstream LOW risk — `runPreflightPlanCheck` direct; human output is display-only | Additive-only change is safe | STATUS (this row) |
| `rg` scan: `plan.tasks` consumers read `fileScope`/`dependencies`/`title` (vl-wave-dispatch.mjs, sequence-waves.mjs, wave-scope.mjs, format-plan.mjs); `plan.waves` consumers read `taskIds`/`index`/`length` (engine.mjs, engine-scope.mjs, sequence-*.mjs). No consumer enumerates task/wave entry keys → adding fields is non-breaking | Confirmed additive-only | STATUS (this row) |
| SP-973 `chunkReason` already present in `waveMetadata` (src/planner/waves.mjs L330-334); no `waves.mjs` change needed for this task | Deny-list respected | STATUS (this row) |
| Fixture task IDs must match `[A-Z][A-Z0-9]*-\d{3,}` (discover.mjs `TASK_ID_RE`) and packets need a Testing step (`## Testing` or a step titled "Testing") — first fixture draft failed both, fixed with TP-901..904 + "Testing & Verification" step | Fixture-learning, no product change | tests/planner/plan-output-weights.test.mjs |
| `docs/QUICK-REFERENCE.md` mentions `spine plan all --json` as a command but does not document the JSON field schema → "Check If Affected" resolves to not affected | Documentation check | docs/QUICK-REFERENCE.md |
| `detect_changes` could not run for this lane: the worktree has no GitNexus index (no `.gitnexus/run.cjs`, MCP/CLI reject unindexed repo paths) and the main-repo index is 79 commits behind and not aware of lane diffs. Pre-edit `impact` (LOW on both targets) plus the `rg` consumer scan stand in as blast-radius evidence | Tooling limitation, recorded | STATUS (this row) |
| Human summary line is omitted entirely for plans with no weight info (legacy fixtures / old JSON), so downstream human-output consumers see no churn on old plans | Backward-compat choice | src/planner/format-plan.mjs |
| Final review caught: `buildFixturePlan()` deleted the fixture `tasksRoot` before `formatPlanHuman(plan)` ran; `appendBatchSizeGuidanceToPlanOutput` re-scans `plan.metadata.tasksRoot` via `discoverTasks` → ENOENT under plain `node --test` and `npm test`. `SPINE_WORKER_STUB=1` masked it (`isStubWorkerMode()` short-circuits the scan). Fixed with `withFixturePlan(callback)` lifecycle | REVISE fix | tests/planner/plan-output-weights.test.mjs |
| Fixture has 1 M task < `WARN_AT_MEDIUM_LARGE_COUNT` (4), so once `tasksRoot` stays alive the batch-size guidance appends nothing — human-output assertions unaffected | Review-fix analysis | src/doctor/batch-size-guidance.mjs |
| Running `npm test` inside a worker session fails ~60 spawn-based `startBatch`/`spine run` tests with "Nested batch start blocked: SPINE_IS_WORKER=1" — child processes inherit the var and hit the SP-482 guard. Suite is 3862/3862 green when run with the SPINE_* worker vars unset (engine-side default). In-worker full-suite runs must `env -u SPINE_IS_WORKER npm test` | Environment learning, no product change | STATUS (this row) |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-19 | Task staged | PROMPT.md and STATUS.md created (v2.43.0, #436 core) |
| 2026-12-21 | Step 0 complete | Impact LOW both targets; rg scan confirms additive-only consumers |
| 2026-12-21 | Step 1 complete | `index.mjs`: tasksById `profile`; plan.tasks gains size/reviewLevel/profile/weight; waves gain weight/reviewLevel2Count/profileCounts (f589a614) |
| 2026-12-21 | Step 2 complete | `format-plan.mjs` per-task `(wN)` + wave summary line; new test file; format-plan test extended (cd2dd756) |
| 2026-12-21 | Step 3 complete | Contract testCommand (lint + typecheck + 5 planner test files) exit 0 after adding `profile` to tasksById JSDoc type |
| 2026-12-21 | Step 4 complete | .DONE created; QUICK-REFERENCE unaffected |
| 2026-12-21 | Final review REVISE | Fixture cleanup raced `formatPlanHuman` re-scan; `.DONE` withdrawn, REVISE Fix opened |
| 2026-12-21 | REVISE fix applied | `withFixturePlan(callback)` keeps tasksRoot alive through `formatPlanHuman`; standalone `node --test` and `npm test` re-verified |
| 2026-12-21 | REVISE verification | Standalone 4/4; Contract testCommand exit 0; `npm test` 3862/3862 (SPINE_* worker vars unset); .DONE re-created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
