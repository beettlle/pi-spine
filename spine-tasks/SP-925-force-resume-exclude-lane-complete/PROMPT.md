# Task: SP-925 — force resume exclude lane complete

**Created:** 2026-12-09
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Forced resume re-pends lane-complete tasks → state_drift and false 0/N progress.
**Score:** 5/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 2

**Problem theory:** Force-resume pending set / handoff lists tasks that already reached `lane.completed` (or journal terminal success) while batch-state still shows `running` / `doneFileFound: false`.

## Mission

Partial #425 — On forced multi-task resume, never put a lane-complete / journal-terminal-success task back into `pendingTaskIds` or the resumable worker queue. Prefer journal + classification evidence over a stale `status: running` cache row when deciding eligibility.

## Dependencies

- **None**

## Context to Read First

- GitHub #425 — HarmoniAudio forced resume_handoff sequence
- `src/batch/resume-multi-validate.mjs` — `computePendingTasks`, `isTerminalSuccessForResume`
- `src/batch/resume-validation.mjs` — pending computation
- `src/batch/resume-multi.mjs` — handoff `pendingTaskIds` journal payload
- `src/batch/resume-common.mjs` — `journalHasTaskCompleted`
- Parent split: SP-925 / SP-926 — #425 pending-set vs cache heal

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/resume-multi-validate.mjs`
- `src/batch/resume-validation.mjs`
- `src/batch/resume-common.mjs`
- `tests/batch/force-resume-lane-complete.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/force-resume-lane-complete.test.mjs` |
| fileScopeMustChange | `src/batch/resume-multi-validate.mjs`, `tests/batch/force-resume-lane-complete.test.mjs` |
| fileScopeMustNotChange | `bin/spine-worker-runner.mjs` |
| artifactsMustExist | `tests/batch/force-resume-lane-complete.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Reproduce: lane.completed + force resume still lists that taskId in pendingTaskIds
- [ ] Map `computePendingTasks` vs journal `lane.completed` / `task.completed`

### Step 1: Exclude lane-complete from force-resume pending

- [ ] Treat journal lane-complete / terminal-success evidence as non-pending even when cache status lags as `running`
- [ ] Ensure `batch.resume_handoff_started` / `batch.resumed` pendingTaskIds omit those tasks
- [ ] Add regression test covering the #425 sequence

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
- `docs/adoption/operator-runbook.md` — resume/force-resume troubleshooting if headlines change

## Completion Criteria

- [ ] Force resume does not re-queue lane-complete tasks
- [ ] Regression test covers stale `running` cache + journal complete
- [ ] Lint, typecheck, and Contract `testCommand` pass

## Git Commit Convention

- `fix(SP-925): complete Step N — description`
- `feat(SP-925): complete Step N — description`
- `docs(SP-925): complete Step N — description`
- `test(SP-925): description`

## Do NOT

- Fix cross-lane re-home of in-progress tasks (#426 / SP-927)
- Heal full ownership cache rows (SP-926)
- Modify `.spine/` runtime state by hand
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
