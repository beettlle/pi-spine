# Task: SP-915 — Diagnose fail-closed mid-REVISE done markers

**Created:** 2026-12-05
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** False `terminal-success` / `doneFileFound` during REVISE misleads operators and outer-loop agents into treating an in-flight task as finished.
**Score:** 4/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 1
**Problem theory:** `classifyTaskDoneSemantics` / reconcile trust batch-state `doneFileFound` (or similar) without verifying a real lane/main `.DONE`, and `stale_engine_pid` write refusals are not surfaced in diagnose headlines when the attached engine is still alive.

## Mission

Closes #401 — Fail closed in `spine status --diagnose`: never report `doneFileFound: true` / `terminal-success` for a task while REVISE (or another non-terminal review phase) is in flight and no real `.DONE` exists on the lane worktree path actually used. Surface `stale_engine_pid` write refusals in diagnose signals when they block a state write. Keep an attached live engine PID authoritative even if top-level `enginePid` was cleared in batch-state.

## Dependencies

- **None**

## Context to Read First

- GitHub #401 — acceptance criteria and HarmoniAudio evidence
- `src/batch/diagnosis-task-done.mjs` — `classifyTaskDoneSemantics`, done-marker path checks
- `src/batch/reconcile-classify.mjs` — maps done flags → `terminal-success`
- `src/batch/state-guards.mjs` — `stale_engine_pid` write refusal
- `bin/spine-status.mjs` / diagnose formatting — where signals/headlines are emitted

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/diagnosis-task-done.mjs`
- `src/batch/reconcile-classify.mjs`
- `src/batch/state-guards.mjs`
- `bin/spine-status.mjs`
- `tests/batch/diagnosis-revise-done-marker.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/diagnosis-revise-done-marker.test.mjs` |
| fileScopeMustChange | `src/batch/diagnosis-task-done.mjs`, `tests/batch/diagnosis-revise-done-marker.test.mjs` |
| fileScopeMustNotChange | `src/planner/**` |
| artifactsMustExist | `tests/batch/diagnosis-revise-done-marker.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Reproduce the false-positive path: mid-REVISE / no `.DONE` must not classify as `terminal-success`
- [ ] Locate where diagnose prints `doneFileFound` and where `stale_engine_pid` refusals are swallowed
- [ ] Confirm which tree (lane worktree vs main) `.DONE` checks must use

### Step 1: Fail-closed done classification

- [ ] Require a verified `.DONE` on the lane worktree (or main, per documented policy) before `doneFileFound: true` / `terminal-success`
- [ ] Keep REVISE / re-review in-flight tasks classified as `running` (or an explicit non-terminal phase), never succeeded, until final PASS + `.DONE` policy is met
- [ ] Do not treat a cleared top-level `enginePid` as "engine missing" when an attached live PID is known

### Step 2: Surface stale_engine_pid in diagnose

- [ ] When a batch-state write is refused with `stale_engine_pid`, emit a diagnose signal/headline naming authoritative vs on-disk PID
- [ ] Add regression tests covering mid-REVISE false success and the refusal signal

### Step 3: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (behavior fix; runbook only if diagnose headline text needs operator notes — prefer Check If Affected)

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — diagnose / REVISE section if headlines change

## Completion Criteria

- [ ] Mid-REVISE + absent `.DONE` never yields `terminal-success` / `doneFileFound: true`
- [ ] `stale_engine_pid` refusals visible in diagnose when they fire
- [ ] Lint, typecheck, and Contract `testCommand` pass

## Git Commit Convention

- `fix(SP-915): complete Step N — description`
- `test(SP-915): description`

## Do NOT

- Soften mixed-outcome merge policy or invent wave failure strategies (#124)
- Change planner ready-set chunking (#402 / #403)
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
