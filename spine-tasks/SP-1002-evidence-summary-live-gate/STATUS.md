# SP-1002: Evidence summary matches live gate and integrate state — Status

**Current Step:** Step 1: Rewrite summary after the gate record exists
**Status:** 🔄 In Progress
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `openIntegrateGate` and `describeGateStatus` (upstream); record callers and risk in STATUS
- [x] Confirm `collectCoreEvidenceBundle` runs before `saveGateRecord` in `openIntegrateGate`
- [x] `wc -l src/batch/gate.mjs` — 498 lines; do not grow it past 500

---

### Step 1: Rewrite summary after the gate record exists
**Status:** 🔄 In Progress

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
| GitNexus upstream impact (main index, 12 commits behind): `openIntegrateGate` LOW risk, 11 impacted; direct callers `openIntegrateGateAfterBatchComplete` and `openGateFromSalvageEvidence`, with `reopenIntegrateGateForCompletedBatch`, `finalizeBatchForIntegrate`, `resumeBatch`, and `integrateSalvageableLane` at depth 2. | Keep refresh inside the shared open path; verify salvage wording remains unchanged. | `src/batch/gate.mjs` |
| GitNexus upstream impact: `describeGateStatus` LOW risk, 7 impacted; direct caller `generateBatchPostMortem`, then core evidence/post-mortem writers. | Reuse live gate formatting rather than changing status semantics. | `src/batch/postmortem.mjs` |
| `collectCoreEvidenceBundle` writes `summary.md` before the first `saveGateRecord`; `describeIntegrateStatus` already prioritizes `orchMergedToBase` over branch-ahead pending text. | Refresh the same post-mortem after the gate record exists, using the original reconciliation. | `src/batch/gate.mjs`, `src/batch/gate-evidence-collect.mjs`, `src/batch/postmortem.mjs` |
| `src/batch/gate.mjs` starts at 498 lines. | Put refresh logic in the scoped leaf module; cap the open-path change at two added lines. | `src/batch/gate.mjs`, `src/batch/gate-summary-refresh.mjs` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight | LOW upstream risk for both symbols; confirmed evidence-before-gate ordering and 498-line baseline. |
