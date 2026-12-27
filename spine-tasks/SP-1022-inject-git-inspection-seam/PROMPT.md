# Task: SP-1022 — Inject git inspection failure seam

**Created:** 2026-12-27
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Production reconcile inspection honors `SPINE_TEST_GIT_INSPECTION_THROW`. A stray variable can fake git inspection failure. `src/batch/reconcile-classify.mjs` is 493 lines.
**Score:** 4/8 — Blast radius: 1, Pattern novelty: 1, Security: 1, Reversibility: 1
**Problem theory:** `inspectGitState` skips real git inspection when the env hook is set. Tests should inject the seam instead. Parent split: SP-1010.

## Mission

Partial #318 — Remove `SPINE_TEST_GIT_INSPECTION_THROW` from production reconcile classify and drive the same failure through an injected dependency.

- Replace the hook with a production-default injectable (or a `*-testing.mjs` setter that production code never imports).
- Update `tests/batch/reconcile-git-error.test.mjs` and `tests/batch/reconcile-light.test.mjs`.
- Removing the hook should shrink `reconcile-classify.mjs`; do not exceed 500 lines.
- Do not add the arch guard. That is SP-1024.

## Dependencies

- **None**

## Context to Read First

- Parent split: SP-1010 — this packet owns only the inspection hook
- `src/batch/reconcile-classify.mjs` — inspection throw hook
- `tests/batch/reconcile-git-error.test.mjs`
- `tests/batch/reconcile-light.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/reconcile-classify.mjs`
- `tests/batch/reconcile-git-error.test.mjs`
- `tests/batch/reconcile-light.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/batch/reconcile-git-error.test.mjs tests/batch/reconcile-light.test.mjs` |
| fileScopeMustChange | `src/batch/reconcile-classify.mjs` |
| fileScopeMustNotChange | `src/batch/lane-commit.mjs`, `src/batch/engine-lanes.mjs`, `src/planner/**`, `tests/batch/matrix-execution.test.mjs` |
| artifactsMustExist | `src/batch/reconcile-classify.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `inspectGitState` (upstream); record callers and risk in STATUS
- [ ] `rg -n 'SPINE_TEST_GIT_INSPECTION_THROW' src tests`
- [ ] `wc -l src/batch/reconcile-classify.mjs`

### Step 1: Inject inspection seam

- [ ] No `SPINE_TEST_GIT_INSPECTION_THROW` references remain in `src/`
- [ ] The two affected tests pass using injected dependencies

### Step 2: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/reconcile-classify.mjs` stays ≤ 500 lines

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs land in SP-1012

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — test-hook notes if any

## Completion Criteria

- [ ] Production reconcile inspection has no `SPINE_TEST_*` hook
- [ ] Affected tests still cover the failure seam
- [ ] Scoped tests green

## Git Commit Convention

- `refactor(SP-1022): complete Step N — description`
- `test(SP-1022): description`

## Do NOT

- Change the other two `SPINE_TEST_*` hooks (SP-1021, SP-1023)
- Add the arch guard (SP-1024)
- Push `reconcile-classify.mjs` over 500 lines
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
