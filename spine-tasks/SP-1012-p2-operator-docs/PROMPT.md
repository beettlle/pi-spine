# Task: SP-1012 — Document supervisor, agentSession, and test-hook changes

**Created:** 2026-12-27
**Size:** S
**Type:** llm
**Profile:** allegretto

## Review Level: 0 (None)

**Risk:** Docs only. Stale supervisor or agentSession wording would hide the new quiet observation loop and lane-isolation rules.
**Score:** 1/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Partial #312 #317 #318 — Document the shipped P2 behavior after SP-1006, SP-1017, SP-1018, SP-1008, SP-1019, SP-1020, and SP-1021 through SP-1024.

Update `docs/adoption/operator-runbook.md`:

- `supervisor.observation` is written on diagnosis/phase/count change plus a heartbeat, not every poll
- Reconcile/supervisor ticks use the incremental journal reader
- `agentSession` tools use per-lane context; multi-lane is allowed only after that isolation
- Production code no longer honors `SPINE_TEST_*` hooks

## Dependencies

- **Task:** SP-1018
- **Task:** SP-1020
- **Task:** SP-1024
- **Task:** SP-1011 (shared `docs/adoption/operator-runbook.md`)

## Context to Read First

- `docs/adoption/operator-runbook.md` — supervisor observation table and agentSession notes
- Landed STATUS notes from SP-1006, SP-1008, and SP-1017 through SP-1024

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

- [ ] Confirm SP-1018, SP-1020, SP-1024, and SP-1011 are `.DONE` on this lane's base
- [ ] `rg -n 'supervisor.observation|agentSession|SPINE_TEST_' docs/adoption/operator-runbook.md`

### Step 1: Operator runbook

- [ ] Runbook matches shipped supervisor, journal, agentSession, and test-hook behavior

### Step 2: Testing & Verification

- [ ] `rg -l 'operator-runbook.md' tests/` and run only the hits; if none, record "no tests reference this doc"
- [ ] Run Contract `testCommand` — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/adoption/operator-runbook.md` — supervisor observations, incremental journal, agentSession lane context, no production `SPINE_TEST_*` hooks

**Check If Affected:**
- `docs/adoption/create-agent-session-spike.md` — agentSession notes
- `.spine/agents/supervisor.md` — observation cadence; do not edit `.spine/` (engine-owned)

## Completion Criteria

- [ ] Runbook matches the shipped #312 / #317 / #318 behavior
- [ ] Scoped docs checks recorded

## Git Commit Convention

- `docs(SP-1012): complete Step N — description`

## Do NOT

- Change engine code
- Edit `.spine/agents/supervisor.md`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
