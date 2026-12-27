# Task: SP-1007 — Incremental journal reader for reconcile ticks

**Created:** 2026-12-27
**Size:** M
**Type:** llm

## Review Level: 2 (Plan and Code)

**Risk:** `readJournalEvents` is a journal hub. GitNexus upstream impact is **HIGH**: 32 direct callers, 116 impacted, epistemic lower-bound. A bad incremental reader can hide events from reconcile, gates, and recovery.
**Score:** 6/8 — Blast radius: 2, Pattern novelty: 2, Security: 0, Reversibility: 2
**Problem theory:** Supervisor ticks and `reconcileBatch` call `readJournalEvents`, which re-reads and re-checksums the whole journal every time. Cost grows with batch length. `src/batch/journal.mjs` is 499 lines and `src/batch/reconcile-batch.mjs` is 489 lines, so the incremental reader must live in a leaf module.

## Mission

Closes #312 — Add an incremental journal reader and let reconcile reuse preloaded events.

- Parse only new journal bytes. Keep a per-file byte offset and the parsed events. Full re-read only when the file shrinks or its inode changes.
- `reconcileBatch` accepts preloaded `journalEvents` so one read serves a tick.
- Parity: incremental results match a full `readJournalEvents` across appends, truncation, and rotation.
- Do not grow `journal.mjs` or `reconcile-batch.mjs` past 500 lines.

## Dependencies

- **Task:** SP-1006 (observation-on-change and advisory fsync land first)

## Context to Read First

- `src/batch/journal.mjs` — `readJournalEvents`, `readJournalEventsCached`
- `src/batch/reconcile-batch.mjs` — journal read at tick start and after drift heal
- `src/batch/supervisor-spawn.mjs` — monitor loop after SP-1006
- `tests/batch/journal.test.mjs` — existing journal coverage
- `tests/batch/journal-cache.test.mjs` — mtime cache behavior

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/journal-incremental.mjs`
- `src/batch/journal.mjs`
- `src/batch/reconcile-batch.mjs`
- `src/batch/supervisor-spawn.mjs`
- `tests/batch/journal-incremental.test.mjs`
- `tests/batch/journal.test.mjs`
- `tests/batch/supervisor-spawn.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/batch/journal-incremental.test.mjs tests/batch/journal.test.mjs tests/batch/journal-cache.test.mjs tests/batch/supervisor-spawn.test.mjs` |
| fileScopeMustChange | `src/batch/journal-incremental.mjs`, `src/batch/reconcile-batch.mjs`, `tests/batch/journal-incremental.test.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/dashboard/**` |
| artifactsMustExist | `src/batch/journal-incremental.mjs`, `tests/batch/journal-incremental.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `readJournalEvents` (upstream); record **HIGH** risk, 32 direct callers, 116 impacted, and lower-bound epistemic in STATUS
- [ ] `wc -l src/batch/journal.mjs src/batch/reconcile-batch.mjs` — 499 and 489; leaf module required

### Step 1: Incremental reader and preloaded reconcile

- [ ] Incremental reader parses only new bytes; full re-read on shrink or inode change
- [ ] `reconcileBatch` uses preloaded `journalEvents` when the caller already read the journal
- [ ] Supervisor tick uses the incremental reader

### Step 2: Testing & Verification

- [ ] Parity test: incremental and full read return identical events across appends, truncation, and rotation
- [ ] Existing journal tests stay green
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

- [ ] Per-tick parse cost tracks new bytes, not total journal size
- [ ] Reconcile diagnosis is unchanged versus a full read
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-1007): complete Step N — description`
- `test(SP-1007): description`

## Do NOT

- Rewrite `readJournalEvents` callers outside File Scope
- Push `journal.mjs` or `reconcile-batch.mjs` over 500 lines
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
