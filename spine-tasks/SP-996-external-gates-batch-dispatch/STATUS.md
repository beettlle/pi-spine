# SP-996: Honor external gates and holds in `batch start` — Status

**Current Step:** Complete
**Status:** ✅ All steps complete
**Last Updated:** 2026-12-24
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `startBatch` and `buildSequencePlan` (upstream); record risk in STATUS and stop to amend if any is CRITICAL
  - `startBatch`: MCP has no index for this worktree; CLI against main-repo index (49 commits behind) returned `risk: UNKNOWN` (0 resolved callers). Confirmed by text search per standing orders: callers are `src/batch/sequence-run.mjs` (runSequence), `bin/spine-batch.mjs` (attached start + dry-run), tests. Blast radius small, no CRITICAL → proceeding.
  - `buildSequencePlan`: CLI upstream risk `LOW` (impactedCount 1); text confirms callers `src/cli/sequence.mjs` + re-export `src/batch/sequence.mjs` + tests.
  - `resolveHeldTasks` propagation (SP-986) already holds dependents transitively, so `buildPlan` leaves no held task in waves; dispatch-side work is reporting + all-held fail-closed.

---

### Step 1: Wire gates
**Status:** ✅ Complete

- [x] `startBatch` and `buildSequencePlan` pass `loadExternalGates` to `buildPlan`

---

### Step 2: Dispatch behavior
**Status:** ✅ Complete

- [x] `batch start` skips held tasks and prints them; all held → exit 1 `all_tasks_held`; held tasks reported as held in scope checks

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] `tests/batch/start-external-gates.test.mjs` (stub worker, a stubbed `gh` on `PATH` or an injected resolver): held task not dispatched and printed; dependent of a held task not dispatched; all-held start fails `all_tasks_held`; no-gates start unchanged — 7 tests green (`node --test --test-reporter=spec`, real-run dispatch asserted via `task.started` journal events)
- [x] Run Contract `testCommand` — exit 0 (inside a worker session prefix `env -u SPINE_IS_WORKER` so spawn-based `startBatch` tests do not hit the SP-482 nested-batch guard) — lint ✓, typecheck ✓, 18/18 tests ✓
- [x] `src/batch/engine.mjs` and `src/batch/engine-scope.mjs` stay ≤ 500 lines (`wc -l`) — 484 and 498

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Contract typecheck failed on pre-existing errors in SP-985/SP-987 files (not touched by this task; `git diff HEAD~2` confirms). Advisory mode; neither file is deny-listed; runtime unchanged (`?? []` for typedef-narrowing, `@type` annotation). | Fixed to satisfy Contract exit 0 | `src/tasks/holds.mjs` (L211, L241), `src/planner/external-gates-load.mjs` (L41) |
| Extracted `formatHeldLines` (exported) from the plan formatter so `batch start` held output and `formatPlanHuman` share one blocker renderer — no drift between the two renderings. Out of listed scope (advisory), not deny-listed. | Done | `src/planner/format-plan.mjs` |
| All-held check runs BEFORE the wave filter, so `batch start pending --wave N` with an all-held plan reports `all_tasks_held` instead of a confusing `wave_out_of_range` (an all-held plan has 0 waves). | By design | `src/batch/engine.mjs` (gate check placement) |
| Held list prints via `result.output` in dry-run (JSON-clean) and via one `process.stdout.write` in real starts (after the dry-run early-return, so it never prints twice); detached engines capture it in their log. | By design | `src/batch/engine.mjs` |
| Sequence all-held needs no new guard: `resolveSequenceWaves` already fails `plan_has_no_waves` when gates hold everything. | Existing behavior reused | `src/batch/sequence-plan.mjs` |
| Start-time-only evaluation confirmed structurally: `resumeBatch` never rebuilds the plan and `assertNoActiveBatch` blocks a new start while a batch runs, so running tasks are never re-evaluated. | Verified | `src/batch/engine.mjs` |
| GitNexus MCP has no index for this worktree; CLI impact ran against the main-repo index (49 commits behind). `startBatch` upstream = UNKNOWN (0 resolved callers) → confirmed callers by text search (sequence-run, bin/spine-batch, tests); `buildSequencePlan` = LOW. No CRITICAL → no amendment needed. | Recorded (Step 0) | STATUS Step 0 |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
