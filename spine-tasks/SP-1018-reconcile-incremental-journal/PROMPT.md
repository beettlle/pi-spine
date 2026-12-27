# Task: SP-1018 — Reconcile and supervisor use incremental journal

**Created:** 2026-12-27
**Size:** S
**Type:** llm

## Review Level: 2 (Plan and Code)

**Risk:** `reconcileBatch` feeds diagnose, recovery, and supervisor ticks. A missed event after wiring the incremental reader can hide drift or orphan state. `readJournalEvents` upstream impact is **HIGH**.
**Score:** 6/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 2
**Problem theory:** `reconcileBatch` currently `readFileSync`s and parses the whole journal, then may call `readJournalEvents` again after drift heal. Supervisor ticks call `reconcileBatch` every poll. Parent split: SP-1007.

## Mission

Closes #312 — Let reconcile reuse preloaded events and make supervisor ticks use the incremental reader from SP-1017.

- `reconcileBatch` accepts preloaded `journalEvents` so one read serves a tick.
- Supervisor tick uses the incremental reader.
- Reconcile diagnosis stays identical versus a full read.
- Do not grow `journal.mjs` or `reconcile-batch.mjs` past 500 lines.

## Dependencies

- **Task:** SP-1017 (incremental reader and parity tests land first)

## Context to Read First

- Parent split: SP-1007 — this packet owns the reconcile/supervisor wiring
- `src/batch/journal-incremental.mjs` — SP-1017 reader
- `src/batch/reconcile-batch.mjs` — journal read at tick start and after drift heal
- `src/batch/supervisor-spawn.mjs` — monitor loop after SP-1006
- `tests/batch/supervisor-spawn.test.mjs`
- `tests/batch/journal-incremental.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/journal-incremental.mjs`
- `src/batch/journal.mjs`
- `src/batch/reconcile-batch.mjs`
- `src/batch/supervisor-spawn.mjs`
- `tests/batch/journal-incremental.test.mjs`
- `tests/batch/supervisor-spawn.test.mjs`
- `tests/batch/journal.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/batch/journal-incremental.test.mjs tests/batch/journal.test.mjs tests/batch/supervisor-spawn.test.mjs` |
| fileScopeMustChange | `src/batch/reconcile-batch.mjs`, `src/batch/supervisor-spawn.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/dashboard/**` |
| artifactsMustExist | `src/batch/journal-incremental.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `reconcileBatch` (upstream); record callers and risk in STATUS
- [ ] Confirm SP-1017 incremental reader exists
- [ ] `wc -l src/batch/journal.mjs src/batch/reconcile-batch.mjs` — 499 and 489; do not exceed 500

### Step 1: Preloaded reconcile and supervisor tick

- [ ] `reconcileBatch` uses preloaded `journalEvents` when the caller already read the journal
- [ ] Supervisor tick uses the incremental reader
- [ ] Reconcile diagnosis is unchanged versus a full read

### Step 2: Testing & Verification

- [ ] Existing journal and supervisor tests stay green
- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/journal.mjs` and `src/batch/reconcile-batch.mjs` stay ≤ 500 lines

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs land in SP-1012

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — journal/reconcile notes

## Completion Criteria

- [ ] Reconcile can reuse preloaded journal events
- [ ] Supervisor tick uses the incremental reader
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-1018): complete Step N — description`
- `test(SP-1018): description`

## Do NOT

- Rewrite `readJournalEvents` callers outside File Scope
- Push `journal.mjs` or `reconcile-batch.mjs` over 500 lines
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
