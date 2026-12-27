# Task: SP-1003 — Gate stays closed when required test evidence is missing

**Created:** 2026-12-27
**Size:** S
**Type:** llm
**Profile:** allegretto

## Review Level: 1 (Plan Only)

**Risk:** An integrate gate that opens without `evidence/test-output.txt` while `gates.collectTestEvidence: true` lets a land proceed without the listed proof.
**Score:** 4/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 1
**Problem theory:** `openIntegrateGate` saves a pending gate **before** extended evidence collection. Collection writes `evidence/test-output.txt` only when `gates.collectTestEvidence !== false` **and** `testing.test` is set. Empty `testing.test`, a thrown collector, or a missing file can still leave the gate pending. `src/batch/gate.mjs` is 498 lines; put fail-closed helpers in a leaf.

## Mission

Partial #465 — When `gates.collectTestEvidence` is true and `testing.test` is set, the integrate gate must not remain pending unless `evidence/test-output.txt` exists. If collection cannot write that file, fail closed: do not leave a pending gate, journal why the file is absent, and surface that reason to the operator.

## Dependencies

- **Task:** SP-1002 (same gate-open path; land the summary rewrite first)

## Context to Read First

- `src/batch/gate.mjs` — `openIntegrateGate` saves the gate before extended evidence
- `src/batch/gate-evidence-collect.mjs` — `collectExtendedEvidenceBundle`
- `src/doctor/run-doctor-checks.mjs` — existing empty-`testing.test` warning when collectTestEvidence is on

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/gate.mjs`
- `src/batch/gate-evidence-collect.mjs`
- `src/batch/gate-test-evidence.mjs`
- `tests/batch/gate-requires-test-evidence.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/batch/gate-requires-test-evidence.test.mjs tests/batch/evidence.test.mjs tests/batch/gate.test.mjs` |
| fileScopeMustChange | `src/batch/gate.mjs`, `tests/batch/gate-requires-test-evidence.test.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/dashboard/**` |
| artifactsMustExist | `tests/batch/gate-requires-test-evidence.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `openIntegrateGate` (upstream); record callers and risk in STATUS
- [ ] Record current behavior when `collectTestEvidence` is true and `testing.test` is empty or the test command fails
- [ ] `wc -l src/batch/gate.mjs` — 498 lines; do not grow it past 500

### Step 1: Fail closed without required test evidence

- [ ] Required `evidence/test-output.txt` missing → gate is not left pending
- [ ] Journal and operator output name why the file is absent

### Step 2: Testing & Verification

- [ ] Test: collectTestEvidence true + missing test-output → gate not pending
- [ ] Test: successful collection still opens the gate with `evidence/test-output.txt` listed
- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/gate.mjs` stays ≤ 500 lines (`wc -l`)

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs land in SP-1011

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — gate evidence notes

## Completion Criteria

- [ ] Pending integrate gate cannot exist without required test evidence
- [ ] Absence reason is journaled
- [ ] Scoped tests green

## Git Commit Convention

- `fix(SP-1003): complete Step N — description`
- `test(SP-1003): description`

## Do NOT

- Change summary Gate-line wording owned by SP-1002 except as needed to keep tests green after rebase
- Push `src/batch/gate.mjs` over the 500-line LOC cap
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
