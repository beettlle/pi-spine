# Task: SP-908 — Advisory overlap warning and single-lane multi-task batches

**Created:** 2026-12-04
**Size:** M
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Downgrading overlap findings could let genuinely overlapping parallel lanes run concurrently. Overlap packing must stay in the planner and dispatch code.
**Score:** 3/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 0

## Mission

Partial #399 — In `advisory` mode:

1. `analyze` reports `parallel_file_scope_overlap` as `warning`, not `blocking`.
2. `canStartMultiTaskBatch` accepts a single-wave batch with `virtualLaneCount === 1`, which runs its tasks serially on one lane, instead of returning `multi_task_not_allowed`.

Keep overlap packing in `src/planner/waves.mjs` and `src/batch/engine-lanes/vl-slot-dispatch.mjs` unchanged, so overlapping File Scope hints still serialize when `maxParallel > 1`. Strict mode must not change.

## Dependencies

- **Task:** SP-906 (`resolveFileScopeMode` must exist)

## Context to Read First

- GitHub #399 — advisory overlap and multi-task acceptance criteria
- `src/config/file-scope-mode.mjs` (SP-906)
- `src/tasks/analyze/index.mjs` — `parallel_file_scope_overlap` finding around the wave loop
- `src/batch/engine-scope.mjs` — `canStartMultiTaskBatch(plan, scope)`
- `src/batch/engine.mjs` — the `canStartMultiTaskBatch` call near the top of `startBatch`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/tasks/analyze/index.mjs`
- `src/batch/engine-scope.mjs`
- `src/batch/engine.mjs`
- `tests/batch/file-scope-advisory-multitask.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/file-scope-advisory-multitask.test.mjs tests/tasks/analyze-cli.test.mjs` |
| fileScopeMustChange | `src/tasks/analyze/index.mjs`, `src/batch/engine-scope.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/batch/engine-lanes/vl-slot-dispatch.mjs` |
| artifactsMustExist | `tests/batch/file-scope-advisory-multitask.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Read the overlap loop in `src/tasks/analyze/index.mjs`
- [ ] Read `canStartMultiTaskBatch` in `src/batch/engine-scope.mjs`
- [ ] Read the call site in `src/batch/engine.mjs`
- [ ] `rg -l 'parallel_file_scope_overlap|multi_task_not_allowed' tests/` and list the hits

### Step 1: Analyzer warning downgrade

- [ ] `analyze` takes an options object with `fileScopeMode` (default `strict`)
- [ ] In `advisory`, overlap findings use `severity: 'warning'`; the code and message stay the same
- [ ] In `strict`, output is identical to today

### Step 2: Single-lane multi-task start

- [ ] `canStartMultiTaskBatch(plan, scope, { fileScopeMode })`
- [ ] In `advisory`, a single wave with `virtualLaneCount === 1` returns `ok: true`
- [ ] `strict` keeps the `singleWave && multiLane` rule
- [ ] `src/batch/engine.mjs` passes `resolveFileScopeMode(config)` at the call site

### Step 3: Tests

- [ ] Create `tests/batch/file-scope-advisory-multitask.test.mjs` covering: analyze strict → blocking; analyze advisory → warning; canStart strict single-lane → `multi_task_not_allowed`; canStart advisory single-lane → ok
- [ ] `tests/tasks/analyze-cli.test.mjs` stays green

### Step 4: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 5: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (docs land in SP-909)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Advisory warning and single-lane start behave as specified
- [ ] Strict behavior unchanged; tests prove it
- [ ] Planner and dispatch overlap packing unchanged
- [ ] Lint and Contract `testCommand` pass

## Git Commit Convention

- `feat(SP-908): complete Step N — description`
- `test(SP-908): description`

## Do NOT

- Change `src/planner/**` or `vl-slot-dispatch.mjs`
- Change strict-mode behavior
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
