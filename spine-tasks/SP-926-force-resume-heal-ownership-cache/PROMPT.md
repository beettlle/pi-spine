# Task: SP-926 — force resume heal ownership cache

**Created:** 2026-12-09
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Stale ownership cache after force resume keeps diagnose in state_drift after work already finished.
**Score:** 5/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 2

**Problem theory:** After force resume handoff, batch-state task rows stay `status: running`, `endedAt: null`, `doneFileFound: false` despite journal terminal success — diagnose reports state_drift.

## Mission

Closes #425 — After forced resume handoff (and before / while scheduling remaining work), heal ownership cache rows for tasks with journal terminal-success / lane-complete evidence: set succeeded (or equivalent), `doneFileFound` consistent with verified markers, and clear false `running` ownership so diagnose matches journal.

## Dependencies

- **Task:** SP-925 (pending-set exclusion must land first)

## Context to Read First

- GitHub #425
- Parent split: SP-925 — pending-set exclusion
- `src/batch/resume-multi.mjs` / `resume-engine.mjs` — handoff path
- `src/batch/state.mjs` — `recordTaskSucceeded`
- `src/batch/attached-runner-reconcile.mjs` — related heal patterns

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/resume-multi.mjs`
- `src/batch/resume-engine.mjs`
- `src/batch/state.mjs`
- `tests/batch/force-resume-ownership-heal.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/force-resume-ownership-heal.test.mjs` |
| fileScopeMustChange | `src/batch/resume-multi.mjs`, `tests/batch/force-resume-ownership-heal.test.mjs` |
| fileScopeMustNotChange | `bin/spine-worker-runner.mjs` |
| artifactsMustExist | `tests/batch/force-resume-ownership-heal.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Confirm SP-925 behavior: completed tasks absent from pending set
- [ ] Locate where force-resume handoff writes task ownership rows

### Step 1: Heal ownership cache

- [ ] On force-resume handoff, sync task rows from journal terminal-success / lane-complete evidence
- [ ] Clear false `running` + null `endedAt` + false `doneFileFound` for those tasks
- [ ] Add regression test: diagnose/cache no longer state_drift for healed task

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
- `docs/adoption/operator-runbook.md` — state_drift after force resume

## Completion Criteria

- [ ] Force-resume heals cache for journal-complete tasks
- [ ] Issue #425 acceptance met (with SP-925)
- [ ] Lint, typecheck, and Contract `testCommand` pass

## Git Commit Convention

- `fix(SP-926): complete Step N — description`
- `feat(SP-926): complete Step N — description`
- `docs(SP-926): complete Step N — description`
- `test(SP-926): description`

## Do NOT

- Re-home in-progress tasks across lanes (#426)
- Hand-edit `.spine/batch-state.json` in tests beyond fixtures
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
