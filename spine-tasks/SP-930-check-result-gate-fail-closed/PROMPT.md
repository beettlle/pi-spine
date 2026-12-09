# Task: SP-930 — check result gate fail closed

**Created:** 2026-12-09
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Unknown check outcomes can still auto-approve or look like pass at the integrate gate.
**Score:** 5/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 2


## Mission

Partial #361 — Wire the integrate-gate / evidence posture path to consume `CheckResult`: when any required check is `unknown`, block auto-approve and force manual `spine gate approve`, journaling the underlying error. Leave remaining call-site burn-down for later releases.

## Dependencies

- **Task:** SP-929 (CheckResult module)

## Context to Read First

- GitHub #361
- Parent split: SP-929 — CheckResult type
- `src/batch/gate-posture-approve.mjs`
- `src/batch/gate.mjs` / evidence collect
- `src/batch/check-result.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/gate-posture-approve.mjs`
- `src/batch/gate.mjs`
- `src/batch/check-result.mjs`
- `tests/batch/check-result-gate.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/check-result-gate.test.mjs` |
| fileScopeMustChange | `src/batch/gate-posture-approve.mjs`, `tests/batch/check-result-gate.test.mjs` |
| fileScopeMustNotChange | `bin/spine-worker-runner.mjs` |
| artifactsMustExist | `tests/batch/check-result-gate.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Locate auto-approve / posture path that today treats missing/error as pass or empty
- [ ] Import CheckResult helpers from SP-929

### Step 1: Fail-closed unknown at gate

- [ ] Map at least one required gate/evidence check through CheckResult
- [ ] unknown blocks auto-approve and requires manual gate approval; journal error context
- [ ] Regression test for unknown → manual gate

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
- `docs/adoption/operator-runbook.md` — gate approve when checks unknown

## Completion Criteria

- [ ] unknown required checks cannot auto-approve the integrate gate
- [ ] Manual approve path remains available
- [ ] Lint, typecheck, and Contract `testCommand` pass

## Git Commit Convention

- `fix(SP-930): complete Step N — description`
- `feat(SP-930): complete Step N — description`
- `docs(SP-930): complete Step N — description`
- `test(SP-930): description`

## Do NOT

- Claim full #361 burn-down across every reconcile site
- Auto-approve on unknown
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
