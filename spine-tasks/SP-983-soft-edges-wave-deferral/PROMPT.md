# Task: SP-983 — Soft-edge wave deferral and `waves.honorSoftEdges`

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Moves tasks between topological waves. A wrong move can put a task before its hard dependency or after its dependent. The default mode must never add waves.
**Score:** 4/8 — Blast radius: 1, Pattern novelty: 2, Security: 0, Reversibility: 1

## Mission

Partial #470 — Defer a preferred-later task to a later topological wave when that is free, and add an opt-in strict mode. Builds on `src/planner/soft-edges.mjs` (SP-982) and its planner wiring (SP-994).

1. **Config** `waves.honorSoftEdges`: `"tiebreak"` (default — SP-994 ordering plus free deferral) | `"strict"` | `"off"` (ignore `prefer`). Validate in `src/config/spine-config-schema.mjs` with a `suggestedCommand` on error.
2. **Deferral** (new `deferSoftEdgeTasks({ waves, depsByTask, edges, mode })` in `src/planner/soft-edges.mjs`, applied in `buildPlan` to the `topoWaves` output **before** `partitionReadySets`): when `after` and `before` share a topological wave:
   - `tiebreak`: move `after` to the next wave only when that wave already exists **and** no task depending on `after` sits in that wave (the wave count does not grow and hard order holds).
   - `strict`: always move `after` behind `before`, shifting its transitive dependents as needed (the wave count may grow).
   - Every hard dependency still lands in a strictly earlier wave than its dependent; assert this invariant in code and tests.
3. **Reporting:** edges satisfied by deferral count as honored in `plan.softEdges`; edges the `tiebreak` mode could not defer stay unhonored with reason `would_add_wave`.

## Dependencies

- **Task:** SP-994 (planner wiring and `plan.softEdges`; builds on SP-982 `src/planner/soft-edges.mjs`)

## Context to Read First

- `src/planner/soft-edges.mjs` — from SP-982
- `src/planner/index.mjs` — `topoWaves` → `partitionReadySets` sequence
- `src/planner/graph.mjs` — `topoWaves`
- `src/config/spine-config-schema.mjs` — waves validation

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/planner/soft-edges.mjs`
- `src/planner/index.mjs`
- `src/config/spine-config-schema.mjs`
- `tests/planner/soft-edges-deferral.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/planner/soft-edges-deferral.test.mjs tests/planner/soft-edges.test.mjs tests/planner/soft-edges-plan.test.mjs tests/planner/integration.test.mjs tests/planner/ready-set-chunking.test.mjs` |
| fileScopeMustChange | `src/planner/soft-edges.mjs`, `src/planner/index.mjs`, `src/config/spine-config-schema.mjs`, `tests/planner/soft-edges-deferral.test.mjs` |
| fileScopeMustNotChange | `src/batch/engine.mjs`, `src/planner/graph.mjs` |
| artifactsMustExist | `tests/planner/soft-edges-deferral.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `buildPlan` (upstream); record risk in STATUS

### Step 1: Config

- [ ] `waves.honorSoftEdges` validates (`tiebreak` | `strict` | `off`); default `tiebreak`; `off` ignores `prefer` entirely

### Step 2: Deferral

- [ ] `tiebreak` defers only when free; `strict` always defers and may add waves; the hard-order invariant holds in both

### Step 3: Tests

- [ ] `tests/planner/soft-edges-deferral.test.mjs`: free deferral; blocked deferral → `would_add_wave`; strict adds a wave and shifts a dependent; `off` equals the no-`prefer` plan; invariant check over each fixture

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

- [ ] Default mode defers only without adding waves
- [ ] `strict` and `off` behave as specified and validate in config
- [ ] Hard dependency order never violated
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-983): complete Step N — description`
- `test(SP-983): description`

## Do NOT

- Change `topoWaves` or cycle detection
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
