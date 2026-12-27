# SP-1018: Reconcile and supervisor use incremental journal — Status

**Current Step:** Not Started
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-27
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `reconcileBatch` (upstream); record callers and risk in STATUS
- [ ] Confirm SP-1017 incremental reader exists
- [ ] `wc -l src/batch/journal.mjs src/batch/reconcile-batch.mjs` — 499 and 489; do not exceed 500

---

### Step 1: Preloaded reconcile and supervisor tick
**Status:** ⬜ Not Started

- [ ] `reconcileBatch` uses preloaded `journalEvents` when the caller already read the journal
- [ ] Supervisor tick uses the incremental reader
- [ ] Reconcile diagnosis is unchanged versus a full read

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Existing journal and supervisor tests stay green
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
