# SP-1018: Reconcile and supervisor use incremental journal — Status

**Current Step:** Step 1
**Status:** 🔄 In Progress
**Last Updated:** 2026-12-27
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `reconcileBatch` (upstream); record callers and risk in STATUS
- [x] Confirm SP-1017 incremental reader exists
- [x] `wc -l src/batch/journal.mjs src/batch/reconcile-batch.mjs` — 499 and 489; do not exceed 500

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
| GitNexus impact `reconcileBatch` upstream: **HIGH** risk, 37 impacted (16 direct callers), 13 processes, 5 modules. Direct callers include `runSupervisorMonitorLoop`, `runReconciliationCheck`, `completeBatch`, `dismissBatch`, `collectEvidenceBundle`, `openIntegrateGate`, `resumeBatch`. | Behavior-preserving wiring only: preload branch is additive (default path unchanged); re-reads default to full `readJournalEvents` unless caller passes a reader. | GitNexus impact, Step 0 |
| SP-1017 reader confirmed: `src/batch/journal-incremental.mjs` (264 lines) exports `readJournalEventsIncremental`, `getIncrementalJournalState`, `clearIncrementalJournalCache`; parity asserted across appends/truncation/rotation in its tests. | Use as-is; no changes needed. | Step 0 |
| Post-drift-heal re-read (`readJournalEvents` after `healed.reconciled`) and the verbose stale-engine-pid refresh in `applyStaleEnginePidDiagnoseSignals` are the two re-read sites; both must honor the caller-supplied reader or the supervisor tick optimization is nullified (verbose refresh runs every tick). | Thread `ctx.readJournalEvents` (defaults to full reader) through both sites. | Step 1 design |
| Supervisor must not feed batch A's preloaded journal events into batch B's reconcile (active-state swap race) — heal could write foreign-journal-derived state. Guard preload on active batch state's `batchId` matching the supervisor's batch. | Guard added in `runSupervisorMonitorLoop` via `loadBatchStateFile` before preloading. | Step 1 design |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
