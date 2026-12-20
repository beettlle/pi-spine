# Task: SP-971 — Critical-path ordering of ready tasks

**Created:** 2026-12-19
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Changes the order tasks enter ready-set chunks and lanes. Waves still come from `topoWaves`, so dependency safety is unchanged; only which independent task goes first moves. GitNexus impact on `partitionReadySets`: risk LOW, one direct caller (`buildPlan`).
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Refs #436 — Order ready tasks so unblockers land in the earliest chunk instead of relying on task ID. Add `computeTaskPriority(graph)` to `src/planner/graph.mjs`. It returns, per task, `{ dependents, chain }`: `dependents` is the count of transitive dependents and `chain` is the longest downstream path length (0 for a leaf). Add `compareTaskPriority(priorityByTask)`, a comparator sorting by `dependents` desc, then `chain` desc, then `compareTaskIds`. `partitionReadySets` accepts an optional `priorityByTask`. When given, both count-only slicing and `packWeightedReadySet` iterate tasks in priority order. When omitted, they keep today's ordering. `buildPlan` computes priority from the graph it already builds and passes it in.

## Dependencies

- **Task:** SP-970 (both edit `src/planner/waves.mjs`)

## Context to Read First

- `src/planner/graph.mjs` — `buildGraph` (`dependentsByTask`), `topoWaves`
- `src/planner/waves.mjs` — `partitionReadySets`, `packWeightedReadySet`
- `src/planner/index.mjs` — `buildPlan` (graph built around L93, `partitionReadySets` call around L112)
- `tests/planner/ready-set-chunking.test.mjs`, `tests/planner/ready-set-weight-packing.test.mjs`, `tests/planner/graph.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/planner/graph.mjs`
- `src/planner/waves.mjs`
- `src/planner/index.mjs`
- `tests/planner/critical-path-priority.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/planner/critical-path-priority.test.mjs tests/planner/graph.test.mjs tests/planner/ready-set-chunking.test.mjs tests/planner/ready-set-weight-packing.test.mjs tests/planner/integration.test.mjs tests/planner/wave-scope.test.mjs` |
| fileScopeMustChange | `src/planner/graph.mjs`, `src/planner/waves.mjs`, `tests/planner/critical-path-priority.test.mjs` |
| fileScopeMustNotChange | `src/batch/engine.mjs`, `src/batch/sequence-plan.mjs`, `src/planner/file-scope.mjs` |
| artifactsMustExist | `tests/planner/critical-path-priority.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `partitionReadySets` and `buildGraph` (upstream); record in STATUS
- [ ] Confirm existing chunking tests call `partitionReadySets` without priority (they must stay green unchanged)

### Step 1: Priority

- [ ] `computeTaskPriority(graph)` in `graph.mjs` (memoized DFS over `dependentsByTask`; graph is acyclic by the time `buildPlan` calls it) and `compareTaskPriority(priorityByTask)`, with JSDoc types
- [ ] `partitionReadySets({ ..., priorityByTask })`: when provided, order each ready-set by `compareTaskPriority` before count slicing or `packWeightedReadySet`; when omitted, behavior is byte-identical to today
- [ ] `buildPlan` passes `computeTaskPriority(graph)`

### Step 2: Tests

- [ ] `tests/planner/critical-path-priority.test.mjs`: dependents/chain values on a small DAG; comparator tiebreak by task ID; a ready-set where the highest-ID task has 3 dependents lands in chunk 0 under `split` with `maxTasks: 1`
- [ ] Omitted `priorityByTask` gives the same output as before (assert against the sorted-ID result)

### Step 3: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0. If an integration expectation changes only because of new ordering, update it and log the reason in STATUS Discoveries

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- None

## Completion Criteria

- [ ] Unblockers are packed into the earliest chunk of their ready-set
- [ ] Callers that omit priority see unchanged behavior
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-971): complete Step N — description`
- `test(SP-971): description`

## Do NOT

- Change `topoWaves` wave membership (priority only reorders within a ready-set)
- Change lane assignment in `assignLanesToWaves` (SP-970) or add overlap-aware packing (SP-973)
- Edit engine or sequence code
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
