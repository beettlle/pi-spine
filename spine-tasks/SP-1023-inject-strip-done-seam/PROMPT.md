# Task: SP-1023 — Inject strip-DONE failure seam

**Created:** 2026-12-27
**Size:** S
**Type:** llm

## Review Level: 2 (Plan and Code)

**Risk:** Production lane commit honors `SPINE_TEST_STRIP_DONE_BEFORE_LANE_COMMIT` and can delete `.DONE`. `src/batch/engine-lanes.mjs` is a hot shared module at 498 lines.
**Score:** 6/8 — Blast radius: 2, Pattern novelty: 1, Security: 1, Reversibility: 2
**Problem theory:** `engine-lanes.mjs` unlinks `.DONE` just before lane commit when the env hook is set. Tests should inject the seam instead. Parent split: SP-1010.

## Mission

Partial #318 — Remove `SPINE_TEST_STRIP_DONE_BEFORE_LANE_COMMIT` from production engine-lanes and drive the same failure through an injected dependency.

- Replace the hook with a production-default injectable (or a `*-testing.mjs` setter that production code never imports).
- Update `tests/batch/engine-lanes-commit-order.test.mjs`.
- Removing the hook should shrink `engine-lanes.mjs`; do not exceed 500 lines.
- Do not add the arch guard. That is SP-1024.

## Dependencies

- **None**

## Context to Read First

- Parent split: SP-1010 — this packet owns only the strip-DONE hook
- `src/batch/engine-lanes.mjs` — strip `.DONE` hook
- `tests/batch/engine-lanes-commit-order.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/engine-lanes.mjs`
- `tests/batch/engine-lanes-commit-order.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/batch/engine-lanes-commit-order.test.mjs` |
| fileScopeMustChange | `src/batch/engine-lanes.mjs`, `tests/batch/engine-lanes-commit-order.test.mjs` |
| fileScopeMustNotChange | `src/batch/lane-commit.mjs`, `src/batch/reconcile-classify.mjs`, `src/planner/**`, `tests/batch/matrix-execution.test.mjs` |
| artifactsMustExist | `src/batch/engine-lanes.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on the strip-DONE site in `engine-lanes.mjs`; record callers and risk in STATUS
- [ ] `rg -n 'SPINE_TEST_STRIP_DONE_BEFORE_LANE_COMMIT' src tests`
- [ ] `wc -l src/batch/engine-lanes.mjs`

### Step 1: Inject strip-DONE seam

- [ ] No `SPINE_TEST_STRIP_DONE_BEFORE_LANE_COMMIT` references remain in `src/`
- [ ] `engine-lanes-commit-order` covers the failure seam with injection

### Step 2: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/engine-lanes.mjs` stays ≤ 500 lines

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs land in SP-1012

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — test-hook notes if any

## Completion Criteria

- [ ] Production lane commit has no strip-DONE env hook
- [ ] Affected test still covers the failure seam
- [ ] Scoped tests green

## Git Commit Convention

- `refactor(SP-1023): complete Step N — description`
- `test(SP-1023): description`

## Do NOT

- Change the other two `SPINE_TEST_*` hooks (SP-1021, SP-1022)
- Add the arch guard (SP-1024)
- Push `engine-lanes.mjs` over 500 lines
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
