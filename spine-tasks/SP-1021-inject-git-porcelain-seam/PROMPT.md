# Task: SP-1021 — Inject gitPorcelain failure seam

**Created:** 2026-12-27
**Size:** S
**Type:** llm

## Review Level: 2 (Plan and Code)

**Risk:** Production `gitPorcelain` honors `SPINE_TEST_GIT_PORCELAIN_THROW` and mutates `process.env`. A stray variable can fake git failures. `gitPorcelain` upstream impact is MEDIUM (8 direct callers).
**Score:** 6/8 — Blast radius: 2, Pattern novelty: 1, Security: 1, Reversibility: 2
**Problem theory:** `lane-commit.mjs` fakes porcelain failures from env. Tests should inject the seam instead. Parent split: SP-1010.

## Mission

Partial #318 — Remove `SPINE_TEST_GIT_PORCELAIN_THROW` from production `gitPorcelain` and drive the same failure through an injected dependency.

- Replace the hook with a production-default injectable (or a `*-testing.mjs` setter that production code never imports).
- Update `tests/batch/resume-engine-crash.test.mjs` to inject the seam.
- Preserve default porcelain behavior for the 8 production callers.
- Do not add the arch guard. That is SP-1024.

## Dependencies

- **None**

## Context to Read First

- Parent split: SP-1010 — this packet owns only the porcelain hook
- `src/batch/lane-commit.mjs` — `gitPorcelain` env mutation
- `tests/batch/resume-engine-crash.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/lane-commit.mjs`
- `tests/batch/resume-engine-crash.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/batch/resume-engine-crash.test.mjs` |
| fileScopeMustChange | `src/batch/lane-commit.mjs`, `tests/batch/resume-engine-crash.test.mjs` |
| fileScopeMustNotChange | `src/batch/reconcile-classify.mjs`, `src/batch/engine-lanes.mjs`, `src/planner/**`, `tests/batch/matrix-execution.test.mjs` |
| artifactsMustExist | `src/batch/lane-commit.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `gitPorcelain` (upstream); record MEDIUM risk and 8 direct callers in STATUS
- [ ] `rg -n 'SPINE_TEST_GIT_PORCELAIN_THROW' src tests`

### Step 1: Inject porcelain seam

- [ ] No `SPINE_TEST_GIT_PORCELAIN_THROW` references remain in `src/`
- [ ] `resume-engine-crash` covers the failure seam with injection
- [ ] Default `gitPorcelain` behavior is unchanged for production callers

### Step 2: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs land in SP-1012

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — test-hook notes if any

## Completion Criteria

- [ ] Production `gitPorcelain` has no `SPINE_TEST_*` hook
- [ ] Resume crash coverage still exercises the failure seam
- [ ] Scoped tests green

## Git Commit Convention

- `refactor(SP-1021): complete Step N — description`
- `test(SP-1021): description`

## Do NOT

- Change the other two `SPINE_TEST_*` hooks (SP-1022, SP-1023)
- Add the arch guard (SP-1024)
- Remove `SPINE_WORKER_STUB` or `SPINE_REVIEW_STUB`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
