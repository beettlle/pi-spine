# Task: SP-1002 — Evidence summary matches live gate and integrate state

**Created:** 2026-12-27
**Size:** S
**Type:** llm
**Profile:** allegretto

## Review Level: 1 (Plan Only)

**Risk:** `evidence/summary.md` is the operator land-loop snapshot. A stale Gate or integrate line can send the operator to the wrong recovery command.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1
**Problem theory:** `openIntegrateGate` writes `summary.md` in `collectCoreEvidenceBundle` **before** `saveGateRecord`. `describeGateStatus` then reports `not opened`. Later, if `main` already contains the orch tip, the summary can still say integrate is pending. `src/batch/gate.mjs` is 498 lines; put any helper in a leaf module.

## Mission

Partial #465 — Make `evidence/summary.md` match live gate and integrate state at write time.

- After the integrate gate record is saved, rewrite `evidence/summary.md` so the Gate line is the live pending (or later) status, never `not opened`.
- When reconciliation already shows `orchMergedToBase`, the integrate line must not say `integrate pending`.
- Keep salvage summary wording unchanged.

## Dependencies

- **None**

## Context to Read First

- `src/batch/gate.mjs` — `openIntegrateGate` order: core evidence, then `saveGateRecord`
- `src/batch/gate-evidence-collect.mjs` — `collectCoreEvidenceBundle` writes `summary.md`
- `src/batch/postmortem.mjs` — `describeGateStatus`, `describeIntegrateStatus`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/gate.mjs`
- `src/batch/gate-evidence-collect.mjs`
- `src/batch/gate-summary-refresh.mjs`
- `src/batch/postmortem.mjs`
- `tests/batch/evidence-summary-live-gate.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/batch/evidence-summary-live-gate.test.mjs tests/batch/evidence.test.mjs tests/batch/gate.test.mjs` |
| fileScopeMustChange | `src/batch/gate.mjs`, `tests/batch/evidence-summary-live-gate.test.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/dashboard/**` |
| artifactsMustExist | `tests/batch/evidence-summary-live-gate.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `openIntegrateGate` and `describeGateStatus` (upstream); record callers and risk in STATUS
- [ ] Confirm `collectCoreEvidenceBundle` runs before `saveGateRecord` in `openIntegrateGate`
- [ ] `wc -l src/batch/gate.mjs` — 498 lines; do not grow it past 500

### Step 1: Rewrite summary after the gate record exists

- [ ] After `saveGateRecord`, `evidence/summary.md` Gate line matches the live gate, not `not opened`
- [ ] When orch is already merged to base, summary does not claim integrate is pending

### Step 2: Testing & Verification

- [ ] New test: open integrate gate → summary Gate line is pending (or equivalent live status), not `not opened`
- [ ] New test: orch already merged → summary integrate line is not `integrate pending`
- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/gate.mjs` stays ≤ 500 lines (`wc -l`)

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs land in SP-1011

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — evidence summary notes

## Completion Criteria

- [ ] Fresh gate open writes a summary whose Gate line matches `spine gate status`
- [ ] Already-merged orch is not reported as integrate pending
- [ ] Scoped tests green

## Git Commit Convention

- `fix(SP-1002): complete Step N — description`
- `test(SP-1002): description`

## Do NOT

- Change salvage gate-open wording
- Expand into SP-1003 missing-test-evidence behavior
- Push `src/batch/gate.mjs` over the 500-line LOC cap
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
