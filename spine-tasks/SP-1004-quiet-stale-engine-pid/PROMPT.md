# Task: SP-1004 — Quiet stale_engine_pid on healthy diagnose

**Created:** 2026-12-27
**Size:** S
**Type:** llm
**Profile:** allegretto

## Review Level: 1 (Plan Only)

**Risk:** Diagnose noise trains operators to ignore a real stale-writer refusal. Hiding a live conflict would be worse, so only suppress when the batch is healthy.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1
**Problem theory:** `latestStaleEnginePidRefusal` surfaces the newest `batch.state_write_rejected` / `stale_engine_pid` event even after the engine recovered and later writes succeeded. Healthy running or completed detached batches then print the refusal on every `spine status --diagnose`.

## Mission

Partial #465 — Stop printing `State write refused (stale_engine_pid)` on healthy diagnose.

Keep the signal when a refusal is still the current write-ownership problem. Suppress it when later successful state writes exist, or when the live engine PID matches the authoritative owner and the batch is running or completed. Do not change the write-refusal guard itself.

## Dependencies

- **None**

## Context to Read First

- `src/batch/reconcile-stale-engine-pid.mjs` — `latestStaleEnginePidRefusal`, `applyStaleEnginePidDiagnoseSignals`
- `src/batch/state-guards.mjs` — write refusal reason `stale_engine_pid`
- `tests/batch/batch-state-stale-writer.test.mjs` — existing stale-writer coverage

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/reconcile-stale-engine-pid.mjs`
- `tests/batch/stale-engine-pid-diagnose.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/batch/stale-engine-pid-diagnose.test.mjs tests/batch/batch-state-stale-writer.test.mjs` |
| fileScopeMustChange | `src/batch/reconcile-stale-engine-pid.mjs`, `tests/batch/stale-engine-pid-diagnose.test.mjs` |
| fileScopeMustNotChange | `src/batch/state-guards.mjs`, `src/planner/**` |
| artifactsMustExist | `tests/batch/stale-engine-pid-diagnose.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `latestStaleEnginePidRefusal` (upstream); record callers and risk in STATUS
- [ ] Read `tests/batch/batch-state-stale-writer.test.mjs` and record which cases must stay refusals

### Step 1: Suppress stale refusals on healthy diagnose

- [ ] Healthy running or completed batch with a recovered PID does not print the stale_engine_pid summary
- [ ] A still-current ownership conflict still prints the refusal

### Step 2: Testing & Verification

- [ ] Test: historical refusal + later successful writes → diagnose has no stale_engine_pid summary
- [ ] Test: live stale writer still reports the refusal
- [ ] Run Contract `testCommand` — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs land in SP-1011

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — diagnose signal notes

## Completion Criteria

- [ ] Healthy diagnose is quiet for recovered stale_engine_pid events
- [ ] Live stale writers still fail closed
- [ ] Scoped tests green

## Git Commit Convention

- `fix(SP-1004): complete Step N — description`
- `test(SP-1004): description`

## Do NOT

- Weaken `state-guards.mjs` write refusal
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
