# SP-1008: Fail fast when agentSession cannot isolate lanes — Status

**Current Step:** Complete
**Status:** ✅ Complete
**Last Updated:** 2026-12-27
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
**Status:** ✅ Complete

- [x] `agentSession` + `maxParallel > 1` → doctor/preflight `ok: false` with a clear message
- [x] Single-lane `agentSession` and default subprocess still pass the backend check
- [x] Matrix `extraEnv` required → same fail-closed message

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Test: multi-lane agentSession config fails the guard
- [x] Test: single-lane agentSession still allowed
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
| Impact (LOW): `buildWorkerBackendDoctorCheck` upstream → `runDoctorChecks` (d1), `checkDoctor` (d2), `runBatchPreflight` (d3); `startAgentSessionWorker` upstream → `spawnWorkerHandle` (d1), engine lane runners (d3). Guard added inside the check builder reaches doctor + preflight with no caller changes. | applied | Step 0 |
| Peer detection bug: `require.resolve("@earendil-works/pi-coding-agent")` throws `ERR_PACKAGE_PATH_NOT_EXPORTED` even when installed (v1.12.0 exports map has only `import` condition, no `require`). The `ok: true, warning: true` branch is dead code — doctor always fails agentSession with "not installed". Fixed with `import.meta.resolve` (require.resolve kept as fallback) so single-lane agentSession can stay allowed per PROMPT Step 1. | fixed | `src/config/worker-backend.mjs` |
| Engine default `lanes.maxParallel` is 1 (`engine-lanes.mjs` uses `?? 1`), so the guard treats unset maxParallel as single-lane; this repo sets `maxParallel: 2` so the guard fires here. Doctor line ~458 `?? 3` is the advisory CPU-suggestion default, unrelated. | applied | Step 1 |
| Matrix LLM rows always inject `SPINE_MATRIX_*` extraEnv (`buildMatrixRowEnv`); `runMatrixSubLane` passes it to the worker and agentSession drops it (#317). Doctor detects "extraEnv required" by scanning task packets for a `## Matrix` table (reuses `discoverTasks` + `parseMatrixTable`). | applied | `src/doctor/run-doctor-checks.mjs` |
| Doctor currently has NO multi-lane guard: the agentSession branch returns `ok: true, warning: true` regardless of `maxParallel` or matrix usage (peer resolvable). Confirmed empirically. | confirmed | Step 0 |
| Contract `testCommand` (`npm run lint && npm run typecheck && node --test --test-reporter=dot tests/doctor/agentsession-multilane-guard.test.mjs`) — exit 0: lint clean, both tsc projects clean, 8/8 guard tests pass. Scoped suites also green: tests/doctor/ + tests/batch/worker-backend.test.mjs + tests/batch/matrix-run.test.mjs, tests/config/ (preflight embeds doctor) — exit 0. | verified | Step 2 |
| First test run exposed a wrong assertion of mine (pure helper is backend-agnostic; subprocess filtering happens in the builder) — fixed in the test, not the implementation. | fixed | Step 2 |
| Peer-detection fix (import.meta.resolve) revived the `ok: true, warning: true` single-lane branch: `buildWorkerBackendDoctorCheck({ lanes: { workerBackend: "agentSession", maxParallel: 1 } })` now passes (previously always "not installed"). Existing env-agnostic test in tests/batch/worker-backend.test.mjs still passes in both branches. | verified | Step 2 |
| `docs/adoption/operator-runbook.md` checked: it already scopes agentSession to "Single-lane trials" and defers to doctor output — nothing becomes inaccurate; operator docs land in SP-1012 per PROMPT. Left untouched. | checked | Step 3 |
| Graph change analysis post-commit: `.gitnexus/run.cjs` not bootstrapped in this worktree (CLI unavailable) and MCP detect_changes has no lane registration; pre-edit MCP impact on both symbols returned LOW and all lane changes are confined to the 3 in-scope files (git status clean after commits). | noted | Step 3 |

## Completion Criteria

- [x] Multi-lane `agentSession` cannot start through doctor/preflight (`buildWorkerBackendDoctorCheck` returns `ok: false`; `runDoctorChecks` → `checkDoctor` → `runBatchPreflight` surfaces it)
- [x] Default subprocess is unchanged (subprocess branch untouched; guard options ignored)
- [x] Scoped tests green (8/8 new + existing doctor/batch/config suites)
## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0: GitNexus impact (upstream) on `buildWorkerBackendDoctorCheck` + `startAgentSessionWorker`; doctor behavior confirmed | LOW risk; guard route doctor → preflight confirmed; STATUS committed (bf7a1920) |
| 2026-12-27 | Step 1: Guard + peer-resolution fix in `worker-backend.mjs`; matrix scan wiring in `run-doctor-checks.mjs` | Fail-closed branches verified live; committed (c4407ad4) |
| 2026-12-27 | Step 2: 8 tests in `tests/doctor/agentsession-multilane-guard.test.mjs`; Contract testCommand | exit 0 (lint + typecheck + 8/8); scoped doctor/batch/config suites exit 0; committed (2d0d21cc) |
| 2026-12-27 | Step 3: STATUS finalized, `.DONE` created | all completion criteria met |
