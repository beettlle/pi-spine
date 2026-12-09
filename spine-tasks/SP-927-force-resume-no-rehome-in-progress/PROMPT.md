# Task: SP-927 — force resume no rehome in progress

**Created:** 2026-12-09
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Forced resume re-homes in-progress tasks onto another lane while the original worker finishes — dual progress / engine_orphaned.
**Score:** 6/8 — Blast radius: 2, Pattern novelty: 2, Security: 0, Reversibility: 2

**Problem theory:** Force resume reassigns an actively running taskId into another lane serial queue and emits a second `task.started` without stopping/adopting the original lane worker.

## Mission

Closes #426 — Forced resume must not re-home an in-progress task onto a different lane or start a second worker for the same taskId while the original lane still owns live work. Keep sticky `task.laneNumber` / refuse dual `task.started` for the same attempt; prefer adopt/wait/fail-closed over reassignment.

## Dependencies

- **Task:** SP-925 (shared resume pending semantics)

## Context to Read First

- GitHub #426 — complementary to #425
- `src/batch/resume-multi-queue.mjs` — sticky lane / VL serial queues
- `src/batch/resume-multi-lanes.mjs`
- `src/batch/attached-runner-reconcile.mjs` — `enforceAttachedEngineSingleOwner`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/resume-multi-queue.mjs`
- `src/batch/resume-multi-lanes.mjs`
- `src/batch/resume.mjs`
- `tests/batch/force-resume-no-rehome.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/force-resume-no-rehome.test.mjs` |
| fileScopeMustChange | `src/batch/resume-multi-queue.mjs`, `tests/batch/force-resume-no-rehome.test.mjs` |
| fileScopeMustNotChange | `bin/spine-worker-runner.mjs` |
| artifactsMustExist | `tests/batch/force-resume-no-rehome.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Trace where force resume can change `task.laneNumber` or enqueue the same taskId on another VL
- [ ] Confirm sticky-lane comments in `resume-multi-queue.mjs`

### Step 1: Refuse cross-lane re-home

- [ ] Keep in-progress tasks bound to their existing lane; do not emit a second `task.started` for the same live attempt
- [ ] Fail closed or no-op with a clear journal/diagnose signal rather than dual workers
- [ ] Add regression test for the #426 re-home scenario

### Step 2: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — forced resume / orphan recovery

## Completion Criteria

- [ ] Force resume never re-homes a live in-progress task to another lane
- [ ] No dual `task.started` for the same live attempt
- [ ] Lint, typecheck, and Contract `testCommand` pass

## Git Commit Convention

- `fix(SP-927): complete Step N — description`
- `feat(SP-927): complete Step N — description`
- `docs(SP-927): complete Step N — description`
- `test(SP-927): description`

## Do NOT

- Weaken single-owner engine enforcement
- Expand into OpsSink / dashboard (#400)
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
