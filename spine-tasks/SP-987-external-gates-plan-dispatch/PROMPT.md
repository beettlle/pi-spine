# Task: SP-987 — Honor external gates and holds in `spine plan`

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Changes `buildPlan`, which `spine plan`, `batch start`, and sequence runs all call. Tasks without gates must plan exactly as today; a task with gates and no resolver must stay held (fail closed). Engine dispatch wiring is SP-996.
**Score:** 4/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Partial #469 — Make `spine plan` honor `**Blocked Until Closed:**` (SP-984) and manual holds (SP-985) through the resolvers (SP-986, SP-995).

1. **buildPlan** (`src/planner/index.mjs`) takes an optional `externalGates: { holds, holdsError, resolveIssueState }`. Before graphing, it calls `resolveHeldTasks` (`src/planner/external-gates.mjs`) and removes held tasks from the planned waves. The plan gains `held: Array<{ taskId, code, blockers }>` (sorted by `compareTaskIds`); `scope.taskIds` keeps all selected IDs. Without `externalGates`, a task that declares refs is held with `no_resolver` (fail closed); a plan with no refs and no holds is byte-identical to today.
2. **Loader helper** `loadExternalGates({ projectRoot, config })` in `src/planner/external-gates-load.mjs` reads holds (`readTaskHolds`, SP-985; a read failure becomes `holdsError`) and creates the issue-state resolver (`createIssueStateResolver`, SP-995). `bin/spine-plan.mjs` passes its result to `buildPlan`. (SP-996 wires the same helper into `startBatch` and `buildSequencePlan`.)
3. **Plan output:** `formatPlanHuman` (`src/planner/format-plan.mjs`) prints a "Held (external gate)" section: one line per held task with code and blockers (for example `SP-356  external_gate_open  #453 open`; `SP-357  held_by_dependency  SP-356`; `SP-349  manual_hold  device run`; unknown states say why — `unknown (provider_unsupported:gitlab)`). Omitted when nothing is held.

## Dependencies

- **Task:** SP-984 (`blockedUntilClosed` on `tasksById`)
- **Task:** SP-985 (`readTaskHolds`)
- **Task:** SP-986 (`resolveHeldTasks`)
- **Task:** SP-995 (`createIssueStateResolver`)

## Context to Read First

- `src/planner/index.mjs` — `buildPlan`
- `src/planner/external-gates.mjs` — from SP-986
- `src/integrations/issues/issue-state.mjs` — from SP-995
- `src/tasks/holds.mjs` — from SP-985
- `bin/spine-plan.mjs` — `buildPlan` call (L100)
- `src/planner/format-plan.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/planner/index.mjs`
- `src/planner/external-gates-load.mjs`
- `src/planner/format-plan.mjs`
- `bin/spine-plan.mjs`
- `tests/planner/external-gates-plan.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/planner/external-gates-plan.test.mjs tests/planner/external-gates.test.mjs tests/planner/integration.test.mjs tests/planner/format-plan.test.mjs tests/planner/plan-output-weights.test.mjs tests/planner/wave-scope.test.mjs` |
| fileScopeMustChange | `src/planner/index.mjs`, `src/planner/external-gates-load.mjs`, `src/planner/format-plan.mjs`, `bin/spine-plan.mjs`, `tests/planner/external-gates-plan.test.mjs` |
| fileScopeMustNotChange | `src/planner/waves.mjs`, `src/tasks/packet/parse-prompt.mjs`, `src/batch/engine.mjs` |
| artifactsMustExist | `src/planner/external-gates-load.mjs`, `tests/planner/external-gates-plan.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `buildPlan` and `formatPlanHuman` (upstream); record risk in STATUS and stop to amend if any is CRITICAL
- [ ] `rg -l 'buildPlan\(' tests/ src/ bin/` — list callers; record which get gates here (`bin/spine-plan.mjs`) and which in SP-996

### Step 1: buildPlan and helper

- [ ] `externalGates` removes held tasks and emits `plan.held`; fail-closed `no_resolver`; plans without refs/holds unchanged
- [ ] `loadExternalGates` used by `bin/spine-plan.mjs`

### Step 2: Output

- [ ] Human "Held (external gate)" section as specified

### Step 3: Testing & Verification

- [ ] `tests/planner/external-gates-plan.test.mjs` (injected resolver): open issue held, dependent held, closed issue planned, manual hold, refs without resolver held, no-gates baseline deep-equal, human section text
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

- [ ] `spine plan` lists held tasks with blockers and their state
- [ ] Tracker failure keeps tasks held and says why
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-987): complete Step N — description`
- `test(SP-987): description`

## Do NOT

- Wire gates into `startBatch` or `buildSequencePlan` (SP-996)
- Call the real `gh` CLI from tests
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
