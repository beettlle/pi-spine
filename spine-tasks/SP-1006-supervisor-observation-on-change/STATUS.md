# SP-1006: Supervisor observations only on change plus heartbeat — Status

**Current Step:** Not Started
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `runSupervisorMonitorLoop` (upstream); record callers and risk
- [ ] `wc -l src/batch/journal.mjs src/batch/supervisor-spawn.mjs` — journal is 499 lines; keep any journal.mjs change to a one-line pass-through and do not grow it past 500

---

### Step 1: Observation on change
**Status:** ⬜ Not Started

- [ ] Unchanged idle ticks do not append duplicate observations
- [ ] Diagnosis/phase/count changes still append
- [ ] Heartbeat observation still appears on the configured interval
- [ ] Advisory observations are not fsync'd; structural events still are

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Update `tests/batch/supervisor-spawn.test.mjs`: unchanged state → no duplicate observations
- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/journal.mjs` stays ≤ 500 lines (`wc -l`)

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
