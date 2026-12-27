# SP-1008: Fail fast when agentSession cannot isolate lanes — Status

**Current Step:** Step 1
**Status:** 🔄 In Progress
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `startAgentSessionWorker` and `buildWorkerBackendDoctorCheck` (upstream); record callers and risk
- [x] Confirm doctor currently warns but does not fail multi-lane `agentSession`

---

### Step 1: Fail closed on unsafe agentSession
**Status:** ⬜ Not Started

- [ ] `agentSession` + `maxParallel > 1` → doctor/preflight `ok: false` with a clear message
- [ ] Single-lane `agentSession` and default subprocess still pass the backend check
- [ ] Matrix `extraEnv` required → same fail-closed message

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Test: multi-lane agentSession config fails the guard
- [ ] Test: single-lane agentSession still allowed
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
| Impact (LOW): `buildWorkerBackendDoctorCheck` upstream → `runDoctorChecks` (d1), `checkDoctor` (d2), `runBatchPreflight` (d3); `startAgentSessionWorker` upstream → `spawnWorkerHandle` (d1), engine lane runners (d3). Guard added inside the check builder reaches doctor + preflight with no caller changes. | applied | Step 0 |
| Peer detection bug: `require.resolve("@earendil-works/pi-coding-agent")` throws `ERR_PACKAGE_PATH_NOT_EXPORTED` even when installed (v1.12.0 exports map has only `import` condition, no `require`). The `ok: true, warning: true` branch is dead code — doctor always fails agentSession with "not installed". Fixed with `import.meta.resolve` (require.resolve kept as fallback) so single-lane agentSession can stay allowed per PROMPT Step 1. | fixed | `src/config/worker-backend.mjs` |
| Engine default `lanes.maxParallel` is 1 (`engine-lanes.mjs` uses `?? 1`), so the guard treats unset maxParallel as single-lane; this repo sets `maxParallel: 2` so the guard fires here. Doctor line ~458 `?? 3` is the advisory CPU-suggestion default, unrelated. | applied | Step 1 |
| Matrix LLM rows always inject `SPINE_MATRIX_*` extraEnv (`buildMatrixRowEnv`); `runMatrixSubLane` passes it to the worker and agentSession drops it (#317). Doctor detects "extraEnv required" by scanning task packets for a `## Matrix` table (reuses `discoverTasks` + `parseMatrixTable`). | applied | `src/doctor/run-doctor-checks.mjs` |
| Doctor currently has NO multi-lane guard: the agentSession branch returns `ok: true, warning: true` regardless of `maxParallel` or matrix usage (peer resolvable). Confirmed empirically. | confirmed | Step 0 |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
