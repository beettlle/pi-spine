# Task: SP-978 — Deterministic early-honor reviewer test

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Test-only by default. If Step 0 shows the race is in `review-spawn.mjs`, a small production change to artifact-cleanup ordering is allowed and must keep the early-honor behavior unchanged.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 0

## Mission

Closes #466 — `tests/batch/reviewer-artifact-early-honor.test.mjs` "runStepReview honors on-disk APPROVE while pi hangs — seconds not stall timeout" failed once under the coverage pass of `npm run release:check`: it ran the full 300 s review timeout (`SPINE_REVIEW_TIMEOUT_MS`), then failed `assert.equal(result.honored, true)`.

Working hypothesis (confirm or refute in Step 0): the test writes the APPROVE artifact on a fixed 50 ms timer. Under coverage load that write can land **before** `runStepReview` clears stale artifacts and starts polling, so the artifact is deleted and the hung `pi` shim runs to the timeout.

- Make the test deterministic: write the artifact only after the review has started watching. Wait on an observable signal (a journal `review.started` / spawn event, the shim process having started, or an injected hook) instead of wall time.
- Bound the miss: lower `SPINE_REVIEW_TIMEOUT_MS` in the test (for example 30 s) and set the test's own `timeout`, so a regression fails fast with a clear message instead of burning 300 s.
- If the race is in production code (cleanup after the poll starts), fix the ordering in `src/batch/review-spawn.mjs` / `src/batch/review.mjs` so a pre-existing fresh artifact is never deleted after polling begins.

## Dependencies

- **None**

## Context to Read First

- `tests/batch/reviewer-artifact-early-honor.test.mjs`
- `src/batch/review-spawn.mjs` — artifact poll (`checkArtifact`, around L290–L400)
- `src/batch/review.mjs` — `runStepReview` (stale-artifact handling before spawn)
- `src/batch/task-stall-budget.mjs` — `resolveReviewArtifactPollIntervalMs`, `resolveReviewArtifactQuiescenceMs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `tests/batch/reviewer-artifact-early-honor.test.mjs`
- `src/batch/review-spawn.mjs`
- `src/batch/review.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/batch/reviewer-artifact-early-honor.test.mjs` |
| fileScopeMustChange | `tests/batch/reviewer-artifact-early-honor.test.mjs` |
| fileScopeMustNotChange | `src/batch/engine.mjs`, `src/planner/**` |

## Steps

### Step 0: Preflight

- [ ] Read `runStepReview` → spawn path; confirm or refute the cleanup-race hypothesis and record file:line evidence in STATUS
- [ ] If production code changes: GitNexus impact (upstream) on each changed function; record risk in STATUS

### Step 1: Deterministic signal

- [ ] The artifact is written after an observable "review is polling" signal, not a fixed timer
- [ ] Test `SPINE_REVIEW_TIMEOUT_MS` and the `node:test` timeout bound a miss well below 300 s, with a clear failure message

### Step 2: Load proof

- [ ] 20 consecutive runs pass under coverage: `for i in $(seq 1 20); do node --experimental-test-coverage --test --test-reporter=dot tests/batch/reviewer-artifact-early-honor.test.mjs || exit 1; done` — record the pass count in STATUS

### Step 3: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0
- [ ] If `src/batch/review*.mjs` changed: also run `node --test --test-reporter=dot` on every `tests/batch/*review*` file that `rg -l 'runStepReview|ARTIFACT_READY_HONOR_REASON' tests/` finds — exit 0

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- None

## Completion Criteria

- [ ] Early-honor detection in the test no longer depends on wall-clock timing
- [ ] A miss fails fast (well below 300 s)
- [ ] 20 consecutive coverage-mode runs pass
- [ ] Scoped tests green

## Git Commit Convention

- `test(SP-978): complete Step N — description`
- `fix(SP-978): description`

## Do NOT

- Delete or `skip` the test
- Change `DEFAULT_REVIEW_SPAWN_TIMEOUT_MS`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
