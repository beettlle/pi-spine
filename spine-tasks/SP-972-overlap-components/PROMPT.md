# Task: SP-972 — Overlap components module

**Created:** 2026-12-19
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** New pure module with no callers until SP-973 wires it in. A wrong component split would later let overlapping tasks run in parallel, so transitive overlap must be exact.
**Score:** 2/8 — Blast radius: 0, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Refs #436 — Add `src/planner/overlap-components.mjs`, a pure module that groups a ready-set into file-scope overlap components with union-find over `fileScopesOverlap`. Export `buildOverlapComponents(taskIds, tasksById, { compareTasks } = {})`. It returns `Array<{ taskIds: string[], weight: number }>`, where `weight` sums `resolveTaskWeight` from `src/planner/waves.mjs`. Overlap is transitive: if A overlaps B and B overlaps C, all three share a component even when A and C are disjoint. Tasks with an empty File Scope are singletons. Output is deterministic. Task IDs inside a component use `compareTasks` (default `compareTaskIds`). Components sort by weight desc, then by their first task under `compareTasks`. The module does no I/O and is typed without `@ts-nocheck`.

## Dependencies

- **None**

## Context to Read First

- `src/planner/file-scope.mjs` — `fileScopesOverlap`
- `src/planner/waves.mjs` — `resolveTaskWeight`, `TASK_SIZE_WEIGHTS`
- `src/tasks/packet/discover.mjs` — `compareTaskIds`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/planner/overlap-components.mjs`
- `tests/planner/overlap-components.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/planner/overlap-components.test.mjs` |
| fileScopeMustChange | `src/planner/overlap-components.mjs`, `tests/planner/overlap-components.test.mjs` |
| fileScopeMustNotChange | `src/planner/waves.mjs`, `src/planner/file-scope.mjs`, `src/planner/index.mjs` |
| artifactsMustExist | `src/planner/overlap-components.mjs`, `tests/planner/overlap-components.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus context on `fileScopesOverlap` and `resolveTaskWeight`; confirm import paths and that importing `waves.mjs` creates no cycle

### Step 1: Module

- [ ] Union-find with path compression over all task pairs (O(n²) overlap checks are fine for ready-sets ≤ a few hundred tasks)
- [ ] `buildOverlapComponents` returns sorted components with summed weight; JSDoc types; no `@ts-nocheck`

### Step 2: Tests

- [ ] `tests/planner/overlap-components.test.mjs`: disjoint tasks → singletons; A–B–C transitive chain → one component; empty scopes → singletons; weights summed via `resolveTaskWeight` (S/M plus L2 bump); deterministic regardless of input order; custom `compareTasks` respected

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

- [ ] Pure, typed module with deterministic output
- [ ] Transitive overlap test green

## Git Commit Convention

- `feat(SP-972): complete Step N — description`
- `test(SP-972): description`

## Do NOT

- Wire the module into `partitionReadySets` or `buildPlan` (SP-973 owns that)
- Change `fileScopesOverlap` or `resolveTaskWeight`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
