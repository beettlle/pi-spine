# Task: SP-1016 — Document CI branch coverage and real-Pi gate

**Created:** 2026-12-27
**Size:** S
**Type:** llm
**Profile:** allegretto

## Review Level: 0 (None)

**Risk:** Docs only. Operators need the new branch gate and real-Pi skip/run behavior.
**Score:** 1/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Partial #323 — Document the shipped CI coverage and real-Pi workflow after SP-1025, SP-1026, and SP-1015.

Update `docs/adoption/operator-runbook.md` and `docs/adoption/real-pi-e2e.md`:

- `coverage:check` fails below the branch threshold and the recovery-module file floors
- CI runs `npm run coverage:check` without `--if-present`
- The real-Pi workflow runs a real batch or records an explicit skip; failures are visible
- `coverage/` stays untracked

## Dependencies

- **Task:** SP-1026
- **Task:** SP-1015
- **Task:** SP-1012 (shared `docs/adoption/operator-runbook.md`)

## Context to Read First

- `docs/adoption/operator-runbook.md` — `release:check` / coverage notes
- `docs/adoption/real-pi-e2e.md`
- Landed STATUS notes from SP-1025, SP-1026, and SP-1015

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `docs/adoption/operator-runbook.md`
- `docs/adoption/real-pi-e2e.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `docs/adoption/operator-runbook.md`, `docs/adoption/real-pi-e2e.md` |
| fileScopeMustNotChange | `src/**`, `bin/**`, `.github/**` |

## Steps

### Step 0: Preflight

- [ ] Confirm SP-1026, SP-1015, and SP-1012 are `.DONE` on this lane's base
- [ ] `rg -n 'coverage:check|real-pi|branch' docs/adoption/operator-runbook.md docs/adoption/real-pi-e2e.md`

### Step 1: Operator docs

- [ ] Runbook records the branch gate, file floors, and CI coverage command
- [ ] Real-Pi doc records PATH/skip behavior and visible failures

### Step 2: Testing & Verification

- [ ] `rg -l 'operator-runbook.md|real-pi-e2e.md' tests/` and run only the hits; if none, record "no tests reference this doc"
- [ ] Run Contract `testCommand` — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/adoption/operator-runbook.md` — branch coverage gate and CI coverage command
- `docs/adoption/real-pi-e2e.md` — real-Pi workflow run or explicit skip

**Check If Affected:**
- `docs/QUICK-REFERENCE.md` — CI notes

## Completion Criteria

- [ ] Operator docs match the shipped #323 CI behavior
- [ ] Scoped docs checks recorded

## Git Commit Convention

- `docs(SP-1016): complete Step N — description`

## Do NOT

- Change coverage scripts or workflow files
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
