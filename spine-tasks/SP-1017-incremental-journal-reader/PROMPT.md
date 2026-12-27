# Task: SP-1017 — Incremental journal reader leaf

**Created:** 2026-12-27
**Size:** S
**Type:** llm

## Review Level: 2 (Plan and Code)

**Risk:** `readJournalEvents` is a journal hub. GitNexus upstream impact is **HIGH**: 32 direct callers, 116 impacted, epistemic lower-bound. A bad incremental reader can hide events from later reconcile wiring.
**Score:** 6/8 — Blast radius: 2, Pattern novelty: 2, Security: 0, Reversibility: 2
**Problem theory:** `readJournalEvents` re-reads and re-checksums the whole journal on every call. Cost grows with batch length. `src/batch/journal.mjs` is 499 lines, so the incremental reader must live in a leaf module. Parent split: SP-1007.

## Mission

Partial #312 — Add a parity-tested incremental journal reader.

- Parse only new journal bytes. Keep a per-file byte offset and the parsed events. Full re-read only when the file shrinks or its inode changes.
- Parity: incremental results match a full `readJournalEvents` across appends, truncation, and rotation.
- Do not wire reconcile or the supervisor tick. That is SP-1018.
- Do not grow `journal.mjs` past 500 lines.

## Dependencies

- **Task:** SP-1006 (observation-on-change and advisory fsync land first)

## Context to Read First

- Parent split: SP-1007 — incremental reader was split from reconcile/supervisor wiring
- `src/batch/journal.mjs` — `readJournalEvents`, `parseJournalLines`, `readJournalEventsCached`
- `tests/batch/journal.test.mjs` — existing journal coverage
- `tests/batch/journal-cache.test.mjs` — mtime cache behavior

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/journal-incremental.mjs`
- `tests/batch/journal-incremental.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/batch/journal-incremental.test.mjs tests/batch/journal.test.mjs tests/batch/journal-cache.test.mjs` |
| fileScopeMustChange | `src/batch/journal-incremental.mjs`, `tests/batch/journal-incremental.test.mjs` |
| fileScopeMustNotChange | `src/batch/reconcile-batch.mjs`, `src/batch/supervisor-spawn.mjs`, `src/planner/**`, `src/dashboard/**` |
| artifactsMustExist | `src/batch/journal-incremental.mjs`, `tests/batch/journal-incremental.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `readJournalEvents` (upstream); record **HIGH** risk, 32 direct callers, 116 impacted, and lower-bound epistemic in STATUS
- [ ] `wc -l src/batch/journal.mjs` — 499; leaf module required

### Step 1: Incremental reader

- [ ] Incremental reader parses only new bytes; full re-read on shrink or inode change
- [ ] Incremental results match a full `readJournalEvents` for the same file

### Step 2: Testing & Verification

- [ ] Parity test: incremental and full read return identical events across appends, truncation, and rotation
- [ ] Existing journal tests stay green
- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/journal.mjs` stays ≤ 500 lines

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs land in SP-1012

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — journal notes

## Completion Criteria

- [ ] Per-tick parse cost tracks new bytes, not total journal size
- [ ] Incremental events match a full read
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-1017): complete Step N — description`
- `test(SP-1017): description`

## Do NOT

- Rewire `reconcileBatch` or the supervisor tick (SP-1018)
- Rewrite `readJournalEvents` callers
- Push `journal.mjs` over 500 lines
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
