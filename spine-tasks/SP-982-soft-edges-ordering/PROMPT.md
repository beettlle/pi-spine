# Task: SP-982 — Soft-edge normalization and report module

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** New pure module with no callers yet. It defines the soft-edge semantics SP-994 and SP-983 build on, so the drop rules and the honored/unhonored report must be deterministic.
**Score:** 2/8 — Blast radius: 0, Pattern novelty: 2, Security: 0, Reversibility: 0

## Mission

Partial #470 — Build `src/planner/soft-edges.mjs`, a pure module (no I/O, no planner wiring) for the `prefer` soft edges loaded by SP-981 (`loadDependenciesJson(...).prefer`, shape `{ [taskId]: string[] }` = "task prefers to land after these").

1. `normalizeSoftEdges({ prefer, selectedTaskIds, depsByTask })` keeps edges whose both ends are selected. It drops self edges, edges that duplicate or contradict a hard dependency (direct or transitive), and the edges that close a cycle among soft edges (deterministic: drop the edge whose `(after, before)` pair sorts last by `compareTaskIds`). Returns `{ edges: Array<{ after, before }>, dropped: Array<{ after, before, reason }> }` with reasons `not_selected`, `self`, `hard_edge_conflict`, `cycle`. Never throws on cycles.
2. `softEdgeRank(edges)` returns `Record<taskId, number>`: a topological rank over the soft edges, where a preferred predecessor gets a lower rank than the tasks that prefer to follow it. Tasks not in any edge get rank 0.
3. `reportSoftEdges({ edges, dropped, waves })` takes the planned waves (each with lanes and ordered task IDs, the shape `buildPlan` emits) and returns `{ honored, unhonored }`. An edge is unhonored when it was dropped (keeps its reason), when `after` lands in an **earlier** wave than `before` (`reason: "earlier_wave"`), or ahead of it in the same lane (`reason: "lane_order"`). Same wave, different lanes counts as honored.

Planner wiring (tie-breaks, lane order, `plan.softEdges`, human output) is SP-994; wave deferral is SP-983.

## Dependencies

- **Task:** SP-981 (`prefer` shape from `loadDependenciesJson`)

## Context to Read First

- `src/tasks/packet/merge-deps.mjs` — `loadDependenciesJson` (`prefer` after SP-981)
- `src/tasks/packet/discover.mjs` — `compareTaskIds`
- `src/planner/index.mjs` — the emitted `plan.waves` shape (read only)
- `src/planner/overlap-components.mjs` — style reference for a small pure planner module

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/planner/soft-edges.mjs`
- `tests/planner/soft-edges.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/planner/soft-edges.test.mjs` |
| fileScopeMustChange | `src/planner/soft-edges.mjs`, `tests/planner/soft-edges.test.mjs` |
| fileScopeMustNotChange | `src/planner/index.mjs`, `src/planner/graph.mjs`, `src/planner/waves.mjs`, `src/tasks/packet/merge-deps.mjs` |
| artifactsMustExist | `src/planner/soft-edges.mjs`, `tests/planner/soft-edges.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Confirm SP-981's `prefer` shape in `loadDependenciesJson` and the `plan.waves` lane shape in `buildPlan`; record both in STATUS

### Step 1: Normalize and rank

- [ ] `normalizeSoftEdges` drops not-selected, self, hard-conflict (direct and transitive), and cycle-closing edges deterministically, with reasons
- [ ] `softEdgeRank` ranks preferred predecessors lower

### Step 2: Report

- [ ] `reportSoftEdges` classifies honored, dropped, `earlier_wave`, and `lane_order`

### Step 3: Testing & Verification

- [ ] `tests/planner/soft-edges.test.mjs`: the two #470 consumer cases (SP-358 after SP-341/348/350; SP-345 after SP-338), a soft cycle dropped deterministically (no throw), direct and transitive hard-edge conflicts, not-selected ends, rank order, and each report reason
- [ ] Run Contract `testCommand` — exit 0

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (docs land in SP-988 / SP-989)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Soft edges normalize deterministically; cycles never throw
- [ ] Rank and report functions cover every reason
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-982): complete Step N — description`
- `test(SP-982): description`

## Do NOT

- Wire the module into `buildPlan`, `compareTaskPriority`, or lane assignment (SP-994)
- Move tasks between waves (SP-983)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
