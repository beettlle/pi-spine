# SP-1002: Evidence summary matches live gate and integrate state — Status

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

- [x] GitNexus impact on `openIntegrateGate` and `describeGateStatus` (upstream); record callers and risk in STATUS
- [x] Confirm `collectCoreEvidenceBundle` runs before `saveGateRecord` in `openIntegrateGate`
- [x] `wc -l src/batch/gate.mjs` — 498 lines; do not grow it past 500

---

### Step 1: Rewrite summary after the gate record exists
**Status:** ✅ Complete

- [x] After `saveGateRecord`, `evidence/summary.md` Gate line matches the live gate, not `not opened`
- [x] When orch is already merged to base, summary does not claim integrate is pending

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] New test: open integrate gate → summary Gate line is pending (or equivalent live status), not `not opened`
- [x] New test: orch already merged → summary integrate line is not `integrate pending`
- [x] Run Contract `testCommand` — exit 0
- [x] `src/batch/gate.mjs` stays ≤ 500 lines (`wc -l`)

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus upstream impact (main index, 12 commits behind): `openIntegrateGate` LOW risk, 11 impacted; direct callers `openIntegrateGateAfterBatchComplete` and `openGateFromSalvageEvidence`, with `reopenIntegrateGateForCompletedBatch`, `finalizeBatchForIntegrate`, `resumeBatch`, and `integrateSalvageableLane` at depth 2. | Keep refresh inside the shared open path; verify salvage wording remains unchanged. | `src/batch/gate.mjs` |
| GitNexus upstream impact: `describeGateStatus` LOW risk, 7 impacted; direct caller `generateBatchPostMortem`, then core evidence/post-mortem writers. | Reuse live gate formatting rather than changing status semantics. | `src/batch/postmortem.mjs` |
| `collectCoreEvidenceBundle` writes `summary.md` before the first `saveGateRecord`; `describeIntegrateStatus` already prioritizes `orchMergedToBase` over branch-ahead pending text. | Refresh the same post-mortem after the gate record exists, using the original reconciliation. | `src/batch/gate.mjs`, `src/batch/gate-evidence-collect.mjs`, `src/batch/postmortem.mjs` |
| `src/batch/gate.mjs` starts at 498 lines. | Put refresh logic in the scoped leaf module; cap the open-path change at two added lines. Final size: 500 lines. | `src/batch/gate.mjs`, `src/batch/gate-summary-refresh.mjs` |
| A full post-mortem regeneration could alter unrelated wording if journal timing changes. | Refresh only the Gate and Integrate rows, using the same live formatters and the original reconciliation; all other summary bytes remain unchanged. | `src/batch/gate-summary-refresh.mjs` |
| Change analysis flagged the shared `openIntegrateGate` edit high-risk because six salvage execution flows cross it. | Kept the shared call site to two lines and preserved all non-status summary text; Contract gate tests passed. | `src/batch/gate.mjs`, `src/batch/gate-summary-refresh.mjs` |
| `docs/adoption/operator-runbook.md` documents integrate command Gate output, not `evidence/summary.md`. | No documentation update; SP-1011 owns operator docs. | `docs/adoption/operator-runbook.md` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight | LOW upstream risk for both symbols; confirmed evidence-before-gate ordering and 498-line baseline. |
| 2026-12-27 | Step 1 live-status refresh | Added post-save Gate/Integrate row refresh; syntax checks passed and `gate.mjs` is exactly 500 lines. |
| 2026-12-27 | Step 2 focused regression tests | Two new tests passed: pending Gate row matches live status; already-merged orch is not integrate pending. |
| 2026-12-27 | Contract verification | `npm run lint`, both typecheck projects, and all three scoped test files exited 0; final `wc -l` is 500. |
| 2026-12-27 | Step 3 documentation and delivery | Confirmed no evidence-summary runbook section is affected; discoveries current; ready for `.DONE`. |
