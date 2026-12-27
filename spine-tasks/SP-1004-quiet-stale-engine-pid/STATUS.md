# SP-1004: Quiet stale_engine_pid on healthy diagnose — Status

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

- [ ] GitNexus impact on `latestStaleEnginePidRefusal` (upstream); record callers and risk in STATUS
- [ ] Read `tests/batch/batch-state-stale-writer.test.mjs` and record which cases must stay refusals

---

### Step 1: Suppress stale refusals on healthy diagnose
**Status:** ⬜ Not Started

- [ ] Healthy running or completed batch with a recovered PID does not print the stale_engine_pid summary
- [ ] A still-current ownership conflict still prints the refusal

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Test: historical refusal + later successful writes → diagnose has no stale_engine_pid summary
- [ ] Test: live stale writer still reports the refusal
- [ ] Run Contract `testCommand` — exit 0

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
