# Task: SP-913 — Advisory single-lane multi-task batch start

**Created:** 2026-12-04
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Relaxing the multi-task gate could start batches that the strict gate would block. Only `advisory` changes, and the change is limited to single-wave plans.
**Score:** 3/8 — Blast radius: 2, Pattern novelty: 0, Security: 0, Reversibility: 1

## Mission

Partial #399 — In `advisory` mode, `canStartMultiTaskBatch` accepts a single-wave plan (one lane, tasks run serially) instead of returning `multi_task_not_allowed`. The engine passes the resolved mode at the call site. Strict mode is unchanged. Planner and dispatch code are unchanged.

## Dependencies

- **Task:** SP-906 (`resolveFileScopeMode` must exist)

## Context to Read First

- GitHub #399 — single-lane multi-task acceptance criteria
- `src/config/file-scope-mode.mjs` (SP-906)
- `src/batch/engine-scope.mjs` — `canStartMultiTaskBatch(plan, scope)` (around L125–150)
- `src/batch/engine.mjs` — the `canStartMultiTaskBatch` call near the start of batch start (around L135)
- `tests/batch/resume-multi-validation.test.mjs` — existing multi-task behavior to preserve

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/engine-scope.mjs`
- `src/batch/engine.mjs`
- `tests/batch/file-scope-advisory-multitask.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/file-scope-advisory-multitask.test.mjs tests/batch/resume-multi-validation.test.mjs` |
| fileScopeMustChange | `src/batch/engine-scope.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/batch/engine-lanes/vl-slot-dispatch.mjs`, `src/batch/salvage.mjs` |
| artifactsMustExist | `tests/batch/file-scope-advisory-multitask.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Read `canStartMultiTaskBatch` and its return shape
- [ ] Read the call site in `engine.mjs` and what `scope` it passes
- [ ] `rg -l 'multi_task_not_allowed|canStartMultiTaskBatch' tests/` — list the hits

### Step 1: Mode-aware gate

- [ ] `canStartMultiTaskBatch(plan, scope, { fileScopeMode })`, default `strict`
- [ ] In `advisory`, a plan with `singleWave` returns `ok: true` (covers `virtualLaneCount === 1`; multi-lane single-wave is already ok)
- [ ] Multi-wave plans still return `multi_task_not_allowed` in both modes
- [ ] `strict` keeps today's `singleWave && multiLane` rule

### Step 2: Engine call site

- [ ] `engine.mjs` passes `resolveFileScopeMode(config)` into `canStartMultiTaskBatch`

### Step 3: Tests

- [ ] Create `tests/batch/file-scope-advisory-multitask.test.mjs`: strict single-lane → `multi_task_not_allowed`; advisory single-lane single-wave → ok; advisory multi-wave → still rejected; explicit scope unchanged in both modes
- [ ] `resume-multi-validation` tests stay green

### Step 4: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 5: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (docs land in SP-914)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Advisory single-wave batches start; strict and multi-wave behavior unchanged
- [ ] Planner and dispatch code unchanged
- [ ] Lint and Contract `testCommand` pass

## Git Commit Convention

- `feat(SP-913): complete Step N — description`
- `test(SP-913): description`

## Do NOT

- Change `src/planner/**`, `vl-slot-dispatch.mjs`, or `salvage.mjs`
- Relax multi-wave gating in either mode
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
