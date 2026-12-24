# Task: SP-982 — Soft edges as planner tie-breakers

**Created:** 2026-12-24
**Size:** M
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Changes task order inside ready-sets and lanes when `prefer` is present. With no `prefer` section, every plan must stay byte-identical. Soft edges must never raise a cycle error or block a task.
**Score:** 4/8 — Blast radius: 1, Pattern novelty: 2, Security: 0, Reversibility: 1

## Mission

Partial #470 — Use the `prefer` soft edges loaded by SP-981 (`loadDependenciesJson(...).prefer`, shape `{ [taskId]: string[] }` = "task prefers to land after these") to order work, without blocking.

1. **New module** `src/planner/soft-edges.mjs`:
   - `normalizeSoftEdges({ prefer, selectedTaskIds, depsByTask })` → keeps edges whose both ends are selected, drops self edges and edges that duplicate or contradict a hard dependency, and drops the edges that close a cycle among soft edges (deterministic: drop the edge whose `(after, before)` pair sorts last by `compareTaskIds`). Returns `{ edges, dropped: Array<{ after, before, reason }> }` with reasons `not_selected`, `self`, `hard_edge_conflict`, `cycle`.
2. **Tie-breaker:** extend `compareTaskPriority` (`src/planner/graph.mjs`) with an optional soft-edge rank: after `dependents` and `chain` tie, a task that others prefer to follow sorts **before** them (a topological rank over soft edges). With no soft edges, ordering is unchanged.
3. **Lane order:** in `assignLanesToWaves` (`src/planner/waves.mjs`), when two tasks land on the same virtual lane, a preferred predecessor runs first in that lane.
4. **Reporting:** `buildPlan` (`src/planner/index.mjs`) adds `softEdges: { honored: [...], unhonored: [{ after, before, reason }] }` to the plan when `prefer` is non-empty. An edge is unhonored when it was dropped, or when `after` ends up in an **earlier** wave than `before`, or ahead of it in the same lane. `formatPlanHuman` (`src/planner/format-plan.mjs`) prints an "Unhonored soft edges" section listing each edge and reason, omitted when empty.

Wave deferral (moving a task to a later wave) is **out of scope** here; it lands in SP-983.

## Dependencies

- **Task:** SP-981 (`loadDependenciesJson` returns `prefer`)

## Context to Read First

- `src/planner/graph.mjs` — `computeTaskPriority`, `compareTaskPriority`
- `src/planner/waves.mjs` — `partitionReadySets` ordering, `assignLanesToWaves`
- `src/planner/index.mjs` — `buildPlan`
- `src/planner/format-plan.mjs` — `formatPlanHuman`
- `src/tasks/packet/discover.mjs` — `compareTaskIds`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/planner/soft-edges.mjs`
- `src/planner/graph.mjs`
- `src/planner/waves.mjs`
- `src/planner/index.mjs`
- `src/planner/format-plan.mjs`
- `tests/planner/soft-edges.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/planner/soft-edges.test.mjs tests/planner/critical-path-priority.test.mjs tests/planner/ready-set-chunking.test.mjs tests/planner/ready-set-overlap-packing.test.mjs tests/planner/format-plan.test.mjs tests/planner/integration.test.mjs tests/planner/wave-scope.test.mjs` |
| fileScopeMustChange | `src/planner/soft-edges.mjs`, `src/planner/graph.mjs`, `src/planner/index.mjs`, `tests/planner/soft-edges.test.mjs` |
| fileScopeMustNotChange | `src/batch/engine.mjs`, `src/tasks/packet/merge-deps.mjs` |
| artifactsMustExist | `src/planner/soft-edges.mjs`, `tests/planner/soft-edges.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `compareTaskPriority`, `assignLanesToWaves`, `buildPlan` (upstream); record risk in STATUS
- [ ] Confirm the critical-path test file name (`rg -l 'computeTaskPriority' tests/`); amend `testCommand` in Amendments if it differs

### Step 1: Normalize soft edges

- [ ] `normalizeSoftEdges` drops not-selected, self, hard-conflict, and cycle-closing edges deterministically, with reasons

### Step 2: Ordering

- [ ] Soft-edge rank breaks `compareTaskPriority` ties; same-lane order honors soft edges; no `prefer` → identical plans

### Step 3: Reporting and tests

- [ ] `plan.softEdges` and the human "Unhonored soft edges" section list dropped and violated edges with reasons
- [ ] `tests/planner/soft-edges.test.mjs`: the two #470 consumer cases (SP-358 after SP-341/348/350 in one ready-set; SP-345 after SP-338 in one lane), a soft cycle dropped with a warning (no throw), a hard-edge conflict, and the no-`prefer` baseline deep-equal

### Step 4: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0

### Step 5: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (docs land in SP-988 / SP-989)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Soft edges reorder ready-sets and lanes without blocking
- [ ] Soft cycles never throw; dropped edges are reported
- [ ] `spine plan` lists unhonored soft edges with reasons
- [ ] No-`prefer` plans unchanged; scoped tests green

## Git Commit Convention

- `feat(SP-982): complete Step N — description`
- `test(SP-982): description`

## Do NOT

- Move tasks between waves (SP-983)
- Add soft edges to `depsByTask`, `findCyclePath`, or `topoWaves`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
