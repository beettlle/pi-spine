# Task: SP-1010 — Replace SPINE_TEST production hooks with injection

**Created:** 2026-12-27
**Size:** M
**Type:** llm

## Review Level: 2 (Plan and Code)

**Risk:** Production lane-commit, reconcile, and engine-lanes paths currently honor `SPINE_TEST_*` env vars. One hook mutates `process.env`. A stray variable can fake git failures or delete `.DONE`. `gitPorcelain` upstream impact is MEDIUM (8 direct callers).
**Score:** 6/8 — Blast radius: 2, Pattern novelty: 1, Security: 1, Reversibility: 2
**Problem theory:** Three test-only hooks live in shipped code: `SPINE_TEST_GIT_PORCELAIN_THROW` in `lane-commit.mjs`, `SPINE_TEST_GIT_INSPECTION_THROW` in `reconcile-classify.mjs`, and `SPINE_TEST_STRIP_DONE_BEFORE_LANE_COMMIT` in `engine-lanes.mjs`. Tests should inject the seam instead.

## Mission

Closes #318 — Remove `SPINE_TEST_*` hooks from production `src/` and `bin/` paths and drive the same failures through injected dependencies.

- Replace each hook with a production-default injectable (or a `*-testing.mjs` setter that production code never imports).
- Update the four tests that currently set those three hooks.
- Add `tests/arch/no-test-hooks.test.mjs` that fails if `SPINE_TEST_` appears in `src/` or `bin/`.
- Leave `SPINE_WORKER_STUB` / `SPINE_REVIEW_STUB` and the unrelated `SPINE_TEST_NODE` helper in `tests/batch/matrix-execution.test.mjs` alone.
- `src/batch/engine-lanes.mjs` is 498 lines and `src/batch/reconcile-classify.mjs` is 493 lines. Removing the hooks should shrink them; do not exceed 500.

## Dependencies

- **None**

## Context to Read First

- `src/batch/lane-commit.mjs` — `gitPorcelain` env mutation
- `src/batch/reconcile-classify.mjs` — inspection throw hook
- `src/batch/engine-lanes.mjs` — strip `.DONE` hook
- `tests/batch/resume-engine-crash.test.mjs`
- `tests/batch/reconcile-git-error.test.mjs`
- `tests/batch/reconcile-light.test.mjs`
- `tests/batch/engine-lanes-commit-order.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/lane-commit.mjs`
- `src/batch/reconcile-classify.mjs`
- `src/batch/engine-lanes.mjs`
- `tests/batch/resume-engine-crash.test.mjs`
- `tests/batch/reconcile-git-error.test.mjs`
- `tests/batch/reconcile-light.test.mjs`
- `tests/batch/engine-lanes-commit-order.test.mjs`
- `tests/arch/no-test-hooks.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/batch/resume-engine-crash.test.mjs tests/batch/reconcile-git-error.test.mjs tests/batch/reconcile-light.test.mjs tests/batch/engine-lanes-commit-order.test.mjs tests/arch/no-test-hooks.test.mjs` |
| fileScopeMustChange | `src/batch/lane-commit.mjs`, `src/batch/reconcile-classify.mjs`, `src/batch/engine-lanes.mjs`, `tests/arch/no-test-hooks.test.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `tests/batch/matrix-execution.test.mjs` |
| artifactsMustExist | `tests/arch/no-test-hooks.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `gitPorcelain` (upstream); record MEDIUM risk and 8 direct callers in STATUS
- [ ] `rg -n 'SPINE_TEST_' src bin tests` and record the three production hooks plus the four affected tests
- [ ] `wc -l src/batch/engine-lanes.mjs src/batch/reconcile-classify.mjs`

### Step 1: Inject seams and drop env hooks

- [ ] No `SPINE_TEST_` references remain in `src/` or `bin/`
- [ ] The four affected tests pass using injected dependencies
- [ ] Arch guard fails if a `SPINE_TEST_` string is reintroduced under `src/` or `bin/`

### Step 2: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/engine-lanes.mjs` and `src/batch/reconcile-classify.mjs` stay ≤ 500 lines

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs land in SP-1012

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — test-hook notes if any

## Completion Criteria

- [ ] Production code has no `SPINE_TEST_` hooks
- [ ] Affected tests still cover the failure seams
- [ ] Arch guard is in place
- [ ] Scoped tests green

## Git Commit Convention

- `refactor(SP-1010): complete Step N — description`
- `test(SP-1010): description`

## Do NOT

- Remove `SPINE_WORKER_STUB` or `SPINE_REVIEW_STUB`
- Change `SPINE_TEST_NODE` in `tests/batch/matrix-execution.test.mjs`
- Push capped modules over 500 lines
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
