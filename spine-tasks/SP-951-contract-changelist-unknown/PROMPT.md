# Task: SP-951 — contract change-list unknown

**Created:** 2026-12-12
**Size:** S
**Type:** llm

## Review Level: 2 (Plan and Code)

**Risk:** A failed or timed-out contract `git diff` still becomes an empty change list. Must-change and later allow-list checks can then decide on missing evidence. Contract verification is a shared gate on every lane.
**Score:** 5/8 — Blast radius: 2, Pattern novelty: 1, Security: 1, Reversibility: 1
**Problem theory:** `verifyContract` in `src/batch/contract-exec.mjs` sets `indexAndWorktreeFiles` to `[]` when `git diff --name-only HEAD` fails. #309 already fail-closes `fileScopeMustNotChange` when patterns are declared, but the change list itself is still empty, so `fileScopeMustChange` and other list consumers can treat "could not inspect" as "no changes". #361 requires that failed inspection to be CheckResult `unknown`, not `[]`.

## Mission

Partial #361 — When contract change-list collection fails or times out, represent that as CheckResult `unknown` with the git error, fail the affected File Scope checks closed, and journal `check.unknown` with `{ check, site, error }`. Keep the existing #309 must-not-change fail-closed messages and tests. Do not reopen #309 traversal or glob work. Do not edit the `src/batch/contract-verify.mjs` wrapper.

## Dependencies

- **None**

## Context to Read First

- GitHub #361 remaining AC: contract change-list
- Parent split: SP-929 — CheckResult type; SP-930 — gate unknown posture (`gate.check_unknown` already landed)
- `src/batch/check-result.mjs` — `unknown()`, `isPassing()`
- `src/batch/contract-exec.mjs` — failed `git diff` currently yields `[]`
- `tests/batch/contract-exec.test.mjs` — #309 fail-closed coverage
- `src/batch/contract-verify.mjs` — re-export/stage wrapper; leave unchanged

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/contract-exec.mjs`
- `tests/batch/contract-exec.test.mjs`
- `tests/batch/check-result-contract.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/contract-exec.test.mjs tests/batch/check-result-contract.test.mjs` |
| fileScopeMustChange | `src/batch/contract-exec.mjs`, `tests/batch/check-result-contract.test.mjs` |
| fileScopeMustNotChange | `src/batch/contract-verify.mjs`, `src/batch/reconcile-classify.mjs`, `src/batch/gate-auto-approve-checks.mjs`, `src/batch/check-result.mjs` |
| artifactsMustExist | `tests/batch/check-result-contract.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Confirm failed `git diff --name-only HEAD` still maps to an empty uncommitted file list
- [ ] Confirm #309 must-not-change fail-closed checks already exist when patterns are declared
- [ ] Confirm CheckResult helpers and gate `gate.check_unknown` already exist

### Step 1: Type the failed change list

- [ ] A failed or timed-out uncommitted or committed change-list probe is CheckResult `unknown`, not `[]`
- [ ] `fileScopeMustChange` and `fileScopeMustNotChange` cannot pass on that unknown list
- [ ] Existing #309 must-not-change fail-closed tests remain green
- [ ] When `projectRoot` and `batchId` are present, the unknown is journaled as `check.unknown`

### Step 2: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] `rg -l 'verifyContract|fileScopeMustNotChange|git diff --name-only HEAD' tests/batch/contract-exec.test.mjs tests/batch/check-result-contract.test.mjs` — run every hit in the scoped command
- [ ] New tests inject a failing `git diff` and assert unknown, not an empty list
- [ ] Run Contract `testCommand` — exit 0
- [ ] Fix all failures

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md, including the journal event name actually written
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs are SP-949

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — deferred to SP-949

## Completion Criteria

- [ ] Failed contract git change-list collection is `unknown`, not `[]`
- [ ] File Scope checks fail closed on that unknown
- [ ] `check.unknown` is journaled when batch context exists
- [ ] #309 tests remain green; Contract verified

## Git Commit Convention

- `fix(SP-951): complete Step N — description`
- `test(SP-951): description`

## Do NOT

- Edit `src/batch/contract-verify.mjs` — GitNexus impact for that wrapper is HIGH; keep the shim
- Re-implement gate auto-approve or SP-930
- Change reconcile git helpers (SP-952)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
