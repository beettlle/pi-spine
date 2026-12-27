# Task: SP-1006 — Supervisor observations only on change plus heartbeat

**Created:** 2026-12-27
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Duplicate `supervisor.observation` events bloat the journal. Dropping observations on real diagnosis changes would hide monitor history.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1
**Problem theory:** `runSupervisorMonitorLoop` appends an fsync'd `supervisor.observation` every tick even when diagnosis, phase, and task counts are unchanged.

## Mission

Partial #312 — Append `supervisor.observation` only when diagnosis, phase, or task counts change, plus a periodic heartbeat every N ticks (default N large enough that idle batches stay quiet). Keep `supervisor.nudge` transition behavior. Skip fsync for these advisory observation events; keep fsync for structural events.

## Dependencies

- **None**

## Context to Read First

- `src/batch/supervisor-spawn.mjs` — `runSupervisorMonitorLoop`
- `src/batch/journal.mjs` — `appendJournalEvent`
- `src/batch/journal-checksum.mjs` — fsync on append
- `tests/batch/supervisor-spawn.test.mjs` — observation assertions

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/supervisor-spawn.mjs`
- `src/batch/journal.mjs`
- `src/batch/journal-checksum.mjs`
- `src/batch/supervisor-observation-policy.mjs`
- `tests/batch/supervisor-spawn.test.mjs`
- `tests/batch/journal.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/batch/supervisor-spawn.test.mjs tests/batch/journal.test.mjs` |
| fileScopeMustChange | `src/batch/supervisor-spawn.mjs`, `tests/batch/supervisor-spawn.test.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/dashboard/**` |
| artifactsMustExist | `tests/batch/supervisor-spawn.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `runSupervisorMonitorLoop` (upstream); record callers and risk
- [ ] `wc -l src/batch/journal.mjs src/batch/supervisor-spawn.mjs` — journal is 499 lines; keep any journal.mjs change to a one-line pass-through and do not grow it past 500

### Step 1: Observation on change

- [ ] Unchanged idle ticks do not append duplicate observations
- [ ] Diagnosis/phase/count changes still append
- [ ] Heartbeat observation still appears on the configured interval
- [ ] Advisory observations are not fsync'd; structural events still are

### Step 2: Testing & Verification

- [ ] Update `tests/batch/supervisor-spawn.test.mjs`: unchanged state → no duplicate observations
- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/journal.mjs` stays ≤ 500 lines (`wc -l`)

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs land in SP-1012

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — supervisor observation table

## Completion Criteria

- [ ] Idle supervisor does not journal an observation every tick
- [ ] Change and heartbeat observations still appear
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-1006): complete Step N — description`
- `test(SP-1006): description`

## Do NOT

- Implement the incremental journal reader (SP-1017, SP-1018)
- Push `journal.mjs` over 500 lines
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
