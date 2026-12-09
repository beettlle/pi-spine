# Task: SP-929 — check result tri state type

**Created:** 2026-12-09
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Without a shared tri-state type, check failures keep being coerced to pass/false.
**Score:** 4/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 2


## Mission

Partial #361 — Introduce a shared `CheckResult` tri-state (`pass` | `fail` | `unknown`) helper module for gate/reconcile checks. `unknown` must never coerce to pass. No wide call-site migration in this task — that is SP-930.

## Dependencies

- **None**

## Context to Read First

- GitHub #361 — tri-state AC
- Parent split: SP-929 type / SP-930 gate wire
- `src/batch/gate-posture-approve.mjs` — gate decisions (read for shape only)
- Harness² rule of thumb: failed judge ≠ zero

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/check-result.mjs`
- `tests/batch/check-result.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/check-result.test.mjs` |
| fileScopeMustChange | `src/batch/check-result.mjs`, `tests/batch/check-result.test.mjs` |
| fileScopeMustNotChange | `src/batch/gate-posture-approve.mjs` |
| artifactsMustExist | `src/batch/check-result.mjs`, `tests/batch/check-result.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Confirm no existing CheckResult module
- [ ] Define exported helpers: constructors + `isPassing` / `blocksGate` semantics

### Step 1: Tri-state module

- [ ] Add `src/batch/check-result.mjs` with pass/fail/unknown and helpers that treat unknown as non-passing / gate-blocking
- [ ] Unit tests: unknown never equals pass; serialization/shape stable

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
- None

## Completion Criteria

- [ ] Shared CheckResult module exists with fail-closed unknown semantics
- [ ] No gate wiring yet (SP-930)
- [ ] Lint, typecheck, and Contract `testCommand` pass

## Git Commit Convention

- `fix(SP-929): complete Step N — description`
- `feat(SP-929): complete Step N — description`
- `docs(SP-929): complete Step N — description`
- `test(SP-929): description`

## Do NOT

- Mass-migrate all check sites
- Wire gate approve in this task (SP-930)
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
