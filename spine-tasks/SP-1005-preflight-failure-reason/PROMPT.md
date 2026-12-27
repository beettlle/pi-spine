# Task: SP-1005 — Preflight names the failing check

**Created:** 2026-12-27
**Size:** S
**Type:** llm
**Profile:** allegretto

## Review Level: 1 (Plan Only)

**Risk:** `spine preflight` during an active batch can fail with no listed check, so the operator cannot tell whether to wait, dismiss, or fix git state.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 1
**Problem theory:** Human preflight prints per-check lines, then `❌ Preflight failed.` Some CLI paths may exit before that table, or `checkNoActiveBatch` may fail without a headline. Reproduce first, then make every failing exit name the failed check.

## Mission

Partial #465 — `spine preflight` failure output must name the failing check.

When a batch is active, the failing line must say so (batch id and diagnosis). Never exit non-zero with only `❌ Preflight failed.` and no failed check. Keep passing output unchanged.

## Dependencies

- **None**

## Context to Read First

- `src/config/spine-preflight-lib.mjs` — `formatPreflightHuman`, `runSpinePreflight`
- `src/config/preflight/git-batch.mjs` — `checkNoActiveBatch`
- `bin/spine-preflight.mjs` — CLI print path
- `tests/spine-preflight.test.mjs` — existing human-output coverage

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/config/spine-preflight-lib.mjs`
- `src/config/preflight/git-batch.mjs`
- `bin/spine-preflight.mjs`
- `tests/spine-preflight.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/spine-preflight.test.mjs` |
| fileScopeMustChange | `src/config/spine-preflight-lib.mjs`, `tests/spine-preflight.test.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/batch/engine.mjs` |
| artifactsMustExist | `tests/spine-preflight.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Reproduce `spine preflight` with an active batch fixture; record whether any failed check is printed
- [ ] GitNexus impact on `formatPreflightHuman` (upstream); record callers and risk

### Step 1: Name every failing check

- [ ] Non-zero preflight always lists each failed check id and message
- [ ] Active-batch failure names the batch and diagnosis

### Step 2: Testing & Verification

- [ ] Test: active batch → output includes the failed check, not only `Preflight failed.`
- [ ] Test: a passing preflight still prints the success line
- [ ] Run Contract `testCommand` — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs land in SP-1011

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — preflight notes

## Completion Criteria

- [ ] Failed preflight names the failing check
- [ ] Active-batch failure is explicit
- [ ] Scoped tests green

## Git Commit Convention

- `fix(SP-1005): complete Step N — description`
- `test(SP-1005): description`

## Do NOT

- Change pre-landed file-scope logic (SP-1013)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
