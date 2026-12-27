# Task: SP-1024 — Arch guard against SPINE_TEST hooks

**Created:** 2026-12-27
**Size:** S
**Type:** llm
**Profile:** allegretto

## Review Level: 1 (Plan Only)

**Risk:** Without a guard, `SPINE_TEST_*` hooks can return to production `src/` or `bin/` after the three seam packets land.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 1, Reversibility: 0
**Problem theory:** Issue #318 requires an arch test that fails if `SPINE_TEST_` appears in `src/` or `bin/`. Parent split: SP-1010.

## Mission

Closes #318 — Add `tests/arch/no-test-hooks.test.mjs` that fails if `SPINE_TEST_` appears in `src/` or `bin/`.

- Confirm SP-1021, SP-1022, and SP-1023 already removed the three production hooks.
- Leave `SPINE_WORKER_STUB` / `SPINE_REVIEW_STUB` and the unrelated `SPINE_TEST_NODE` helper in `tests/batch/matrix-execution.test.mjs` alone.
- Do not re-edit the three production modules unless a leftover `SPINE_TEST_` string remains.

## Dependencies

- **Task:** SP-1021 (porcelain hook removed)
- **Task:** SP-1022 (inspection hook removed)
- **Task:** SP-1023 (strip-DONE hook removed)

## Context to Read First

- Parent split: SP-1010 — this packet owns the arch guard and issue close
- `tests/arch/` — existing arch tests
- `src/batch/lane-commit.mjs`
- `src/batch/reconcile-classify.mjs`
- `src/batch/engine-lanes.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `tests/arch/no-test-hooks.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/arch/no-test-hooks.test.mjs` |
| fileScopeMustChange | `tests/arch/no-test-hooks.test.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `tests/batch/matrix-execution.test.mjs` |
| artifactsMustExist | `tests/arch/no-test-hooks.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] `rg -n 'SPINE_TEST_' src bin tests` and record that production hooks are gone
- [ ] Confirm `SPINE_TEST_NODE` remains only in `tests/batch/matrix-execution.test.mjs`

### Step 1: Arch guard

- [ ] Arch guard fails if a `SPINE_TEST_` string is reintroduced under `src/` or `bin/`
- [ ] Guard does not flag `SPINE_WORKER_STUB` or `SPINE_REVIEW_STUB`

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

- [ ] Production code has no `SPINE_TEST_` hooks
- [ ] Arch guard is in place
- [ ] Scoped tests green

## Git Commit Convention

- `test(SP-1024): complete Step N — description`

## Do NOT

- Remove `SPINE_WORKER_STUB` or `SPINE_REVIEW_STUB`
- Change `SPINE_TEST_NODE` in `tests/batch/matrix-execution.test.mjs`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
