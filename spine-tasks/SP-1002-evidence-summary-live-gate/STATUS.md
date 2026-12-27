# SP-1002: Evidence summary matches live gate and integrate state — Status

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

- [ ] GitNexus impact on `openIntegrateGate` and `describeGateStatus` (upstream); record callers and risk in STATUS
- [ ] Confirm `collectCoreEvidenceBundle` runs before `saveGateRecord` in `openIntegrateGate`
- [ ] `wc -l src/batch/gate.mjs` — 498 lines; do not grow it past 500

---

### Step 1: Rewrite summary after the gate record exists
**Status:** ⬜ Not Started

- [ ] After `saveGateRecord`, `evidence/summary.md` Gate line matches the live gate, not `not opened`
- [ ] When orch is already merged to base, summary does not claim integrate is pending

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] New test: open integrate gate → summary Gate line is pending (or equivalent live status), not `not opened`
- [ ] New test: orch already merged → summary integrate line is not `integrate pending`
- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/gate.mjs` stays ≤ 500 lines (`wc -l`)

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
