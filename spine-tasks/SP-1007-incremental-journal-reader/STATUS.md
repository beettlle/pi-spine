# SP-1007: Incremental journal reader for reconcile ticks — Status

**Current Step:** Not Started
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-27
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** M

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `readJournalEvents` (upstream); record **HIGH** risk, 32 direct callers, 116 impacted, and lower-bound epistemic in STATUS
- [ ] `wc -l src/batch/journal.mjs src/batch/reconcile-batch.mjs` — 499 and 489; leaf module required

---

### Step 1: Incremental reader and preloaded reconcile
**Status:** ⬜ Not Started

- [ ] Incremental reader parses only new bytes; full re-read on shrink or inode change
- [ ] `reconcileBatch` uses preloaded `journalEvents` when the caller already read the journal
- [ ] Supervisor tick uses the incremental reader

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Parity test: incremental and full read return identical events across appends, truncation, and rotation
- [ ] Existing journal tests stay green
- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/journal.mjs` and `src/batch/reconcile-batch.mjs` stay ≤ 500 lines

---

### Step 3: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
