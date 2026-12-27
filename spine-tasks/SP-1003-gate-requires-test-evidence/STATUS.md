# SP-1003: Gate stays closed when required test evidence is missing — Status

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

- [ ] GitNexus impact on `openIntegrateGate` (upstream); record callers and risk in STATUS
- [ ] Record current behavior when `collectTestEvidence` is true and `testing.test` is empty or the test command fails
- [ ] `wc -l src/batch/gate.mjs` — 498 lines; do not grow it past 500

---

### Step 1: Fail closed without required test evidence
**Status:** ⬜ Not Started

- [ ] Required `evidence/test-output.txt` missing → gate is not left pending
- [ ] Journal and operator output name why the file is absent

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Test: collectTestEvidence true + missing test-output → gate not pending
- [ ] Test: successful collection still opens the gate with `evidence/test-output.txt` listed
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
