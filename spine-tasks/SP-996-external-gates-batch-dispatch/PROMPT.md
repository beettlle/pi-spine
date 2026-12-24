# Task: SP-996 — Honor external gates and holds in `batch start`

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 2 (Plan + Code)

**Risk:** Changes which tasks `spine batch start` dispatches (`src/batch/engine.mjs` is a hot module). Fail closed: a held task or its dependents must never dispatch, and tasks without gates must dispatch exactly as today.
**Score:** 5/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 2 (hot engine module → Level 2)

## Mission

Closes #469 — Make `spine batch start` and sequence runs honor external gates and manual holds, using the `buildPlan` support and `loadExternalGates` helper from SP-987.

1. **Engine:** `startBatch` (`src/batch/engine.mjs`, `buildPlan` call near L122) passes `loadExternalGates({ projectRoot, config })` to `buildPlan`. `src/batch/sequence-plan.mjs` (`buildPlan` call near L257) does the same.
2. **Dispatch:** `spine batch start <scope>` and `spine batch start pending --wave N` skip held tasks and print the held list (task, code, blockers) on stdout. When every selected task is held, start fails with exit 1, error `all_tasks_held`, and the held list. Check `src/batch/engine-scope.mjs` scope checks so a held task is reported as held, not as "not in plan".
3. Gates are evaluated at start time only; tasks already running in an active batch are not re-evaluated.

## Dependencies

- **Task:** SP-987 (`buildPlan` `externalGates`, `plan.held`, `loadExternalGates`)

## Context to Read First

- `src/planner/external-gates-load.mjs`, `src/planner/index.mjs` — from SP-987
- `src/batch/engine.mjs` — `startBatch` plan build (L100–L140)
- `src/batch/engine-scope.mjs` — scope checks against the plan
- `src/batch/sequence-plan.mjs` — `buildPlan` call (L257)

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/engine.mjs`
- `src/batch/engine-scope.mjs`
- `src/batch/sequence-plan.mjs`
- `tests/batch/start-external-gates.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/batch/start-external-gates.test.mjs tests/planner/external-gates-plan.test.mjs tests/planner/integration.test.mjs` |
| fileScopeMustChange | `src/batch/engine.mjs`, `tests/batch/start-external-gates.test.mjs` |
| fileScopeMustNotChange | `src/planner/waves.mjs`, `src/planner/index.mjs`, `src/tasks/packet/parse-prompt.mjs` |
| artifactsMustExist | `tests/batch/start-external-gates.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `startBatch` and `buildSequencePlan` (upstream); record risk in STATUS and stop to amend if any is CRITICAL

### Step 1: Wire gates

- [ ] `startBatch` and `buildSequencePlan` pass `loadExternalGates` to `buildPlan`

### Step 2: Dispatch behavior

- [ ] `batch start` skips held tasks and prints them; all held → exit 1 `all_tasks_held`; held tasks reported as held in scope checks

### Step 3: Testing & Verification

- [ ] `tests/batch/start-external-gates.test.mjs` (stub worker, a stubbed `gh` on `PATH` or an injected resolver): held task not dispatched and printed; dependent of a held task not dispatched; all-held start fails `all_tasks_held`; no-gates start unchanged
- [ ] Run Contract `testCommand` — exit 0 (inside a worker session prefix `env -u SPINE_IS_WORKER` so spawn-based `startBatch` tests do not hit the SP-482 nested-batch guard)
- [ ] `src/batch/engine.mjs` and `src/batch/engine-scope.mjs` stay ≤ 500 lines (`wc -l`)

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (docs land in SP-988 / SP-989)

**Check If Affected:**
- None

## Completion Criteria

- [ ] `spine batch start` never dispatches a held task or its dependents
- [ ] All-held start fails with a clear `all_tasks_held` message
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-996): complete Step N — description`
- `test(SP-996): description`

## Do NOT

- Re-evaluate gates for tasks already running in an active batch (start-time only)
- Push `src/batch/*.mjs` files over the 500-line LOC cap
- Call the real `gh` CLI from tests
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
