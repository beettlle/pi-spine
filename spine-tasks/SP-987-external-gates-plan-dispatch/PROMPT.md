# Task: SP-987 — Honor external gates and holds in plan and batch start

**Created:** 2026-12-24
**Size:** M
**Type:** llm

## Review Level: 2 (Plan + Code)

**Risk:** Changes which tasks `spine batch start` dispatches (`src/batch/engine.mjs` is a hot module) and what `spine plan` prints. Fail closed: a held task must never dispatch, and tasks without gates must plan exactly as today.
**Score:** 5/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 2 (hot engine module → Level 2)

## Mission

Closes #469 — Make `spine plan` and `spine batch start` honor `**Blocked Until Closed:**` (SP-984) and manual holds (SP-985) through the resolver (SP-986).

1. **buildPlan** (`src/planner/index.mjs`) takes an optional `externalGates: { holds, holdsError, resolveIssueState }`. Before graphing, it calls `resolveHeldTasks` (`src/planner/external-gates.mjs`) and removes held tasks from the planned waves. The plan gains `held: Array<{ taskId, code, blockers }>` (sorted by `compareTaskIds`); `scope.taskIds` keeps all selected IDs. Without `externalGates`, a task that declares refs is held with `no_resolver` (fail closed); a plan with no refs and no holds is unchanged.
2. **Callers build the gates** via one helper (for example `loadExternalGates({ projectRoot, config })` in `src/planner/external-gates-load.mjs`) that reads holds (`readTaskHolds`) and creates the issue-state resolver (`createIssueStateResolver`). The helper is used by `bin/spine-plan.mjs`, `src/batch/engine.mjs` (`startBatch` → `buildPlan`), and `src/batch/sequence-plan.mjs`.
3. **Plan output:** `formatPlanHuman` (`src/planner/format-plan.mjs`) prints a "Held (external gate)" section: one line per held task with code and blockers (for example `SP-356  external_gate_open  #453 open`; `SP-357  held_by_dependency  SP-356`; `SP-349  manual_hold  device run`; unknown states say why — `unknown (provider_unsupported:gitlab)`).
4. **Dispatch:** `spine batch start <scope>` and `spine batch start pending --wave N` skip held tasks and print the held list on stdout. When every selected task is held, start fails with exit 1, error `all_tasks_held`, and the held list.

## Dependencies

- **Task:** SP-984 (`blockedUntilClosed` on `tasksById`)
- **Task:** SP-985 (`readTaskHolds`)
- **Task:** SP-986 (`resolveHeldTasks`, `createIssueStateResolver`)

## Context to Read First

- `src/planner/index.mjs` — `buildPlan`
- `src/planner/external-gates.mjs`, `src/integrations/issues/issue-state.mjs` — from SP-986
- `src/tasks/holds.mjs` — from SP-985
- `src/batch/engine.mjs` — `startBatch` plan build (L100–L140)
- `src/batch/engine-scope.mjs` — scope checks against the plan
- `src/batch/sequence-plan.mjs` — `buildPlan` call (L257)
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
- `src/batch/engine.mjs`
- `src/batch/engine-scope.mjs`
- `src/batch/sequence-plan.mjs`
- `tests/planner/external-gates-plan.test.mjs`
- `tests/batch/start-external-gates.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/planner/external-gates-plan.test.mjs tests/batch/start-external-gates.test.mjs tests/planner/external-gates.test.mjs tests/planner/integration.test.mjs tests/planner/format-plan.test.mjs tests/planner/plan-output-weights.test.mjs` |
| fileScopeMustChange | `src/planner/index.mjs`, `src/planner/external-gates-load.mjs`, `src/planner/format-plan.mjs`, `src/batch/engine.mjs`, `tests/planner/external-gates-plan.test.mjs`, `tests/batch/start-external-gates.test.mjs` |
| fileScopeMustNotChange | `src/planner/waves.mjs`, `src/tasks/packet/parse-prompt.mjs` |
| artifactsMustExist | `src/planner/external-gates-load.mjs`, `tests/planner/external-gates-plan.test.mjs`, `tests/batch/start-external-gates.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `buildPlan`, `startBatch`, `buildSequencePlan`, `formatPlanHuman` (upstream); record risk in STATUS and stop to amend if any is CRITICAL
- [ ] `rg -l 'buildPlan\(' tests/ src/ bin/` — list callers; each caller that should honor gates uses the helper; record the list in STATUS

### Step 1: buildPlan and helper

- [ ] `externalGates` removes held tasks and emits `plan.held`; fail-closed `no_resolver`; plans without refs/holds unchanged
- [ ] `loadExternalGates` used by `bin/spine-plan.mjs`, `startBatch`, and `buildSequencePlan`

### Step 2: Output and dispatch

- [ ] Human "Held (external gate)" section as specified
- [ ] `batch start` skips held tasks and prints them; all held → exit 1 `all_tasks_held`

### Step 3: Tests

- [ ] `tests/planner/external-gates-plan.test.mjs`: open issue held, dependent held, closed issue planned, manual hold, no-gates baseline deep-equal, human section text
- [ ] `tests/batch/start-external-gates.test.mjs` (stub worker): held task not dispatched; all-held start fails `all_tasks_held`; uses an injected resolver or a stubbed `gh` on `PATH`

### Step 4: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0 (inside a worker session prefix `env -u SPINE_IS_WORKER` so spawn-based `startBatch` tests do not hit the SP-482 nested-batch guard)
- [ ] `src/batch/engine.mjs` stays ≤ 500 lines (`wc -l`)

### Step 5: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (docs land in SP-988 / SP-989)

**Check If Affected:**
- None

## Completion Criteria

- [ ] `spine plan` lists held tasks with blockers and their state
- [ ] `spine batch start` never dispatches a held task or its dependents
- [ ] Tracker failure keeps tasks held and says why
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-987): complete Step N — description`
- `test(SP-987): description`

## Do NOT

- Re-evaluate gates for tasks already running in an active batch (start-time only)
- Push `src/batch/*.mjs` files over the 500-line LOC cap
- Call the real `gh` CLI from tests
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
