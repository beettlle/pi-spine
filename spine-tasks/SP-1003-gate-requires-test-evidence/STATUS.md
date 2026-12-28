# SP-1003: Gate stays closed when required test evidence is missing — Status

**Current Step:** Complete
**Status:** ✅ Complete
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
**Status:** ✅ Complete

- [x] Required `evidence/test-output.txt` missing → gate is not left pending
- [x] Journal and operator output name why the file is absent

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Test: collectTestEvidence true + missing test-output → gate not pending
- [x] Test: successful collection still opens the gate with `evidence/test-output.txt` listed
- [x] Run Contract `testCommand` — exit 0
- [x] `src/batch/gate.mjs` stays ≤ 500 lines (`wc -l`: 500)

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus upstream impact for `openIntegrateGate`: HIGH risk, 53 direct callers, 175 impacted symbols at depth 3; direct production callers include `openIntegrateGateAfterBatchComplete` and `openGateFromSalvageEvidence`. | Keep the change fail-closed and scoped; run the Contract gate/evidence suites. | Step 0 preflight |
| Current behavior: empty `testing.test` skips `test-output.txt` and leaves the gate pending; a failed test command normally writes captured output and leaves the gate pending; a collector/write exception journals `gate.evidence_failed` but also leaves the gate pending without the required file. | Require evidence only when collection is enabled and a test command resolves; preserve captured failed-command output as evidence. | `src/batch/gate.mjs`, `src/batch/gate-evidence-collect.mjs` |
| `src/batch/gate.mjs` starts at 499 LOC, one line below the cap. | Put the missing-evidence decision/journal helper in `gate-test-evidence.mjs`; keep facade edits within the cap. | Step 0 preflight |
| Fail-closed behavior is a system rejection (`decidedBy: system`) with `rejectionReason`; no evidence `.complete` marker is written. `gate.test_evidence_missing` journals the path/reason, returned `extendedError` and gate status/reopen output expose it to operators. | Implemented and covered for missing evidence, successful evidence, and empty `testing.test`. | `src/batch/gate-test-evidence.mjs`, `src/batch/gate.mjs` |
| `docs/adoption/operator-runbook.md` needs no task-specific update; PROMPT assigns operator docs to SP-1011. | No documentation edit. | Step 3 documentation check |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight | HIGH upstream impact recorded; current missing/failed evidence behavior confirmed from the collection path; baseline `gate.mjs` is 499 LOC. |
| 2026-12-27 | Step 1 implementation | Required missing test evidence now rejects the gate and journals/surfaces the reason; successful and empty-command behavior preserved. |
| 2026-12-27 | Step 2 verification | Contract `testCommand` exited 0; `evidence-gate-resilience.test.mjs` also exited 0; `gate.mjs` is exactly 500 LOC. |
| 2026-12-27 | Step 3 delivery | Discoveries and documentation disposition recorded; scoped artifact and deny-list checks passed. |
