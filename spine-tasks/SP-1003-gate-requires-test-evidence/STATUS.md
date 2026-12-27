# SP-1003: Gate stays closed when required test evidence is missing — Status

**Current Step:** Step 1
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `openIntegrateGate` (upstream); record callers and risk in STATUS
- [x] Record current behavior when `collectTestEvidence` is true and `testing.test` is empty or the test command fails
- [x] `wc -l src/batch/gate.mjs` — 499 lines at preflight (PROMPT estimated 498); do not grow it past 500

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
| GitNexus upstream impact for `openIntegrateGate`: HIGH risk, 53 direct callers, 175 impacted symbols at depth 3; direct production callers include `openIntegrateGateAfterBatchComplete` and `openGateFromSalvageEvidence`. | Keep the change fail-closed and scoped; run the Contract gate/evidence suites. | Step 0 preflight |
| Current behavior: empty `testing.test` skips `test-output.txt` and leaves the gate pending; a failed test command normally writes captured output and leaves the gate pending; a collector/write exception journals `gate.evidence_failed` but also leaves the gate pending without the required file. | Require evidence only when collection is enabled and a test command resolves; preserve captured failed-command output as evidence. | `src/batch/gate.mjs`, `src/batch/gate-evidence-collect.mjs` |
| `src/batch/gate.mjs` starts at 499 LOC, one line below the cap. | Put the missing-evidence decision/journal helper in `gate-test-evidence.mjs`; keep facade edits within the cap. | Step 0 preflight |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight | HIGH upstream impact recorded; current missing/failed evidence behavior confirmed from the collection path; baseline `gate.mjs` is 499 LOC. |
