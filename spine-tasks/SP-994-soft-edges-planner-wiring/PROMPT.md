# Task: SP-994 — Soft edges as planner tie-breakers

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Changes task order inside ready-sets and lanes when `prefer` is present. With no `prefer` section, every plan must stay byte-identical. Soft edges must never raise a cycle error or block a task.
**Score:** 4/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 2

## Mission

Partial #470 — Wire the soft-edge module from SP-982 (`normalizeSoftEdges`, `softEdgeRank`, `reportSoftEdges` in `src/planner/soft-edges.mjs`) into the planner.

1. **Tie-breaker:** extend `compareTaskPriority` (`src/planner/graph.mjs`) with an optional soft-edge rank: after `dependents` and `chain` tie, the lower `softEdgeRank` sorts first. With no soft edges, ordering is unchanged.
2. **Lane order:** in `assignLanesToWaves` (`src/planner/waves.mjs`), when two tasks land on the same virtual lane, a preferred predecessor runs first in that lane.
3. **buildPlan** (`src/planner/index.mjs`): when `prefer` is non-empty, normalize the edges against the selected tasks and hard deps, pass the rank into priority and lane ordering, and add `softEdges: { honored, unhonored }` from `reportSoftEdges` to the plan. No `prefer` → no `softEdges` key.
4. **Human output:** `formatPlanHuman` (`src/planner/format-plan.mjs`) prints an "Unhonored soft edges" section listing each edge and reason, omitted when empty.

Wave deferral (moving a task to a later wave) is SP-983.

## Dependencies

- **Task:** SP-982 (`src/planner/soft-edges.mjs`)

## Context to Read First

- `src/planner/soft-edges.mjs` — from SP-982
- `src/planner/graph.mjs` — `computeTaskPriority`, `compareTaskPriority`
- `src/planner/waves.mjs` — `partitionReadySets` ordering, `assignLanesToWaves`
- `src/planner/index.mjs` — `buildPlan`
- `src/planner/format-plan.mjs` — `formatPlanHuman`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/planner/graph.mjs`
- `src/planner/waves.mjs`
- `src/planner/index.mjs`
- `src/planner/format-plan.mjs`
- `src/planner/soft-edges.mjs`
- `tests/planner/soft-edges-plan.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/planner/soft-edges-plan.test.mjs tests/planner/soft-edges.test.mjs tests/planner/critical-path-priority.test.mjs tests/planner/ready-set-chunking.test.mjs tests/planner/ready-set-overlap-packing.test.mjs tests/planner/format-plan.test.mjs tests/planner/integration.test.mjs tests/planner/wave-scope.test.mjs` |
| fileScopeMustChange | `src/planner/graph.mjs`, `src/planner/index.mjs`, `tests/planner/soft-edges-plan.test.mjs` |
| fileScopeMustNotChange | `src/batch/engine.mjs`, `src/tasks/packet/merge-deps.mjs` |
| artifactsMustExist | `tests/planner/soft-edges-plan.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `compareTaskPriority`, `assignLanesToWaves`, `buildPlan` (upstream); record risk in STATUS

### Step 1: Ordering

- [ ] Soft-edge rank breaks `compareTaskPriority` ties; same-lane order honors soft edges; no `prefer` → identical plans

### Step 2: Plan field and output

- [ ] `plan.softEdges` from `reportSoftEdges`; human "Unhonored soft edges" section, omitted when empty

### Step 3: Testing & Verification

- [ ] `tests/planner/soft-edges-plan.test.mjs` (fixture tasks root): SP-358 ordered after SP-341/348/350 in one ready-set; SP-345 after SP-338 in one lane; a soft cycle reported as unhonored (no throw); no-`prefer` baseline deep-equal; human section text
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

- [ ] Soft edges reorder ready-sets and lanes without blocking
- [ ] `spine plan` lists unhonored soft edges with reasons
- [ ] No-`prefer` plans unchanged; scoped tests green

## Git Commit Convention

- `feat(SP-994): complete Step N — description`
- `test(SP-994): description`

## Do NOT

- Change `src/planner/soft-edges.mjs` semantics (amend via STATUS if a gap appears)
- Move tasks between waves (SP-983)
- Add soft edges to `depsByTask`, `findCyclePath`, or `topoWaves`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)

- 2026-12-26: Contract failed because wiring `buildPlan` pulled `src/planner/soft-edges.mjs` into the batch typecheck project and the worker applied a JSDoc-only annotation the original `fileScopeMustNotChange` forbade. Allow JSDoc/type-only edits to that file; keep the semantic ban. The JSDoc fix is already on `main`.
