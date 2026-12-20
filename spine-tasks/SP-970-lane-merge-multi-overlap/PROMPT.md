# Task: SP-970 — Merge lanes when a task overlaps several lanes

**Created:** 2026-12-19
**Size:** S
**Type:** llm

## Review Level: 2 (Plan + Code)

**Risk:** `assignLanesToWaves` decides which tasks may run in parallel. GitNexus impact (upstream): risk LOW, but callers are `planWaves` → `buildPlan` → `startBatch` (`src/batch/engine.mjs`), `buildSequencePlan` (`src/batch/sequence-plan.mjs`), and `runPreflightPlanCheck`. A wrong lane layout lets overlapping tasks run in the same tick and race on shared files.
**Score:** 5/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 2

## Mission

Refs #436 — Fix the multi-overlap correctness gap in `assignLanesToWaves` (`src/planner/waves.mjs`). Today a task joins the **first** virtual lane whose scopes it overlaps. If it also overlaps a later lane, the two lanes stay separate and can share a tick, so tasks with overlapping File Scopes run in parallel. When a task overlaps more than one virtual lane, merge all of those lanes into the lowest-indexed one (preserving each lane's task order, then appending the new task) and renumber the remaining lanes so indices stay dense. Keep the existing same-`parentTaskId` matrix exception: matrix rows of the same parent never count as overlapping each other.

## Dependencies

- **None**

## Context to Read First

- `src/planner/waves.mjs` — `taskOverlapsLane`, `assignLanesToWaves` (lane loop around L197–224, tick assignment after it)
- `src/planner/file-scope.mjs` — `fileScopesOverlap`
- `tests/planner/lanes.test.mjs`, `tests/planner/lanes-parallel.test.mjs`, `tests/planner/plan-matrix.test.mjs` — existing lane expectations

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/planner/waves.mjs`
- `tests/planner/lanes-multi-overlap.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/planner/lanes-multi-overlap.test.mjs tests/planner/lanes.test.mjs tests/planner/lanes-parallel.test.mjs tests/planner/plan-matrix.test.mjs tests/planner/file-scope-overlap.test.mjs tests/planner/integration.test.mjs` |
| fileScopeMustChange | `src/planner/waves.mjs`, `tests/planner/lanes-multi-overlap.test.mjs` |
| fileScopeMustNotChange | `src/batch/engine.mjs`, `src/batch/sequence-plan.mjs`, `src/planner/file-scope.mjs`, `src/planner/index.mjs` |
| artifactsMustExist | `tests/planner/lanes-multi-overlap.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `assignLanesToWaves` (upstream); record callers in STATUS
- [ ] Read the lane loop and tick assignment; note how `virtualLaneForTask` indices feed ticks

### Step 1: Lane merge

- [ ] Collect every virtual lane the task overlaps (skipping same-parent matrix lanes), not just the first
- [ ] Zero overlaps: new lane. One: join it. Several: merge them into the lowest index, append the task, remove the merged lanes, and remap `virtualLaneForTask` so indices stay dense and ordered
- [ ] Tick/laneInTick assignment unchanged apart from using the remapped indices

### Step 2: Tests

- [ ] `tests/planner/lanes-multi-overlap.test.mjs`: A (`a/**`) and B (`b/**`) disjoint, C (`a/x.mjs`, `b/y.mjs`) overlaps both → A, B, C on one virtual lane; A's lane and B's lane never share a tick
- [ ] Chain case: three disjoint lanes then one task overlapping all three → single lane, `virtualLaneCount` 1
- [ ] Matrix rows of one parent still parallelize; a disjoint task stays on its own lane
- [ ] Existing lane tests pass unchanged

### Step 3: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- None

## Completion Criteria

- [ ] No two lanes in the same tick contain overlapping File Scopes
- [ ] Multi-overlap and chain tests green; existing lane tests unchanged

## Git Commit Convention

- `fix(SP-970): complete Step N — description`
- `test(SP-970): description`

## Do NOT

- Change `partitionReadySets`, `packWeightedReadySet`, or weight logic (SP-971 / SP-973 own them)
- Change `fileScopesOverlap` semantics or `src/planner/index.mjs`
- Edit engine or sequence code
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
