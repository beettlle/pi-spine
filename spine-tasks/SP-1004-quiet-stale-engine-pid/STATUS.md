# SP-1004: Quiet stale_engine_pid on healthy diagnose — Status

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

- [x] GitNexus impact on `latestStaleEnginePidRefusal` (upstream); record callers and risk in STATUS
- [x] Read `tests/batch/batch-state-stale-writer.test.mjs` and record which cases must stay refusals

---

### Step 1: Suppress stale refusals on healthy diagnose
**Status:** ✅ Complete

- [x] Healthy running or completed batch with a recovered PID does not print the stale_engine_pid summary
- [x] A still-current ownership conflict still prints the refusal

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Test: historical refusal + later successful writes → diagnose has no stale_engine_pid summary
- [x] Test: live stale writer still reports the refusal
- [x] Run Contract `testCommand` — exit 0

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus upstream impact (main index) is LOW: direct caller `applyStaleEnginePidDiagnoseSignals`, then `reconcileBatch`; current lane is not separately indexed and has no `.gitnexus/run.cjs`. | Keep the public signature stable and confine diagnose filtering to the diagnose helper. | `src/batch/reconcile-stale-engine-pid.mjs` |
| Existing refusal coverage that must remain loud: non-owner live engine writes to a running batch; live-owner running-batch retry. Archived-resurrection and paused-operator-write cases cover separate guard behavior. | Do not modify `state-guards.mjs`; rerun the full stale-writer test file. | `tests/batch/batch-state-stale-writer.test.mjs` |
| `docs/adoption/operator-runbook.md` already directs operators to follow a currently reported `stale_engine_pid`; that advice remains valid for live conflicts. | Checked; no edit needed, consistent with operator docs landing in SP-1011. | `docs/adoption/operator-runbook.md` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight | LOW-risk upstream impact recorded; refusal cases identified. |
| 2026-12-27 | Step 1 implementation | Recovery requires a newer persisted `updatedAt`, or diagnosis by the authoritative engine process in a running/completed batch. Foreign live-owner refusal regression and new diagnose tests passed (12 tests). |
| 2026-12-27 | Step 2 verification | Contract `testCommand` exited 0: ESLint, both TypeScript checks, and 12 scoped tests passed. |
| 2026-12-27 | Step 3 delivery | Documentation impact checked; discoveries and verification evidence recorded; ready for `.DONE`. |
