# Task: SP-1011 — Document the diagnostics fixes

**Created:** 2026-12-27
**Size:** S
**Type:** llm
**Profile:** allegretto

## Review Level: 0 (None)

**Risk:** Docs only. Wrong recovery wording would send operators to the old diagnose/preflight/gate behavior.
**Score:** 1/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Closes #465 — Document the shipped diagnostics behavior after SP-1002, SP-1003, SP-1004, SP-1005, and SP-1013.

Update `docs/adoption/operator-runbook.md` so operators know:

- `evidence/summary.md` Gate and integrate lines match live gate/status after gate open
- A required `evidence/test-output.txt` keeps the integrate gate from staying pending when collection cannot write it
- Healthy diagnose no longer prints a recovered `stale_engine_pid` refusal
- Failed `spine preflight` names the failing check, including an active batch
- Pre-landed warnings ignore paths created by a declared dependency

## Dependencies

- **Task:** SP-1002
- **Task:** SP-1003
- **Task:** SP-1004
- **Task:** SP-1005
- **Task:** SP-1013

## Context to Read First

- `docs/adoption/operator-runbook.md` — diagnose, preflight, gate evidence, pre-landed warning
- Landed STATUS notes from SP-1002, SP-1003, SP-1004, SP-1005, SP-1013

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `docs/adoption/operator-runbook.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `docs/adoption/operator-runbook.md` |
| fileScopeMustNotChange | `src/**`, `bin/**` |

## Steps

### Step 0: Preflight

- [ ] Confirm SP-1002, SP-1003, SP-1004, SP-1005, and SP-1013 are `.DONE` on this lane's base
- [ ] `rg -n 'stale_engine_pid|Pre-landed|collectTestEvidence|summary.md|preflight' docs/adoption/operator-runbook.md`

### Step 1: Operator runbook

- [ ] Runbook describes the five shipped diagnostics behaviors

### Step 2: Testing & Verification

- [ ] `rg -l 'operator-runbook.md' tests/` and run only the hits; if none, record "no tests reference this doc"
- [ ] Run Contract `testCommand` — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/adoption/operator-runbook.md` — diagnostics, preflight failure reason, quiet stale_engine_pid, test-evidence gate, dependency-aware pre-landed warning

**Check If Affected:**
- `docs/QUICK-REFERENCE.md` — only if it repeats the old diagnose wording

## Completion Criteria

- [ ] Runbook matches the shipped #465 behavior
- [ ] Scoped docs checks recorded

## Git Commit Convention

- `docs(SP-1011): complete Step N — description`

## Do NOT

- Change engine code
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
