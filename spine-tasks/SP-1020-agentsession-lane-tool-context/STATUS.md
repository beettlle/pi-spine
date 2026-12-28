# SP-1020: Per-lane tool context for agentSession workers — Status

**Current Step:** Complete
**Status:** ✅ All Steps Complete
**Last Updated:** 2026-12-28
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `startAgentSessionWorker` (upstream); record callers and risk
- [x] Confirm whether `createAgentSession` supports per-session tool registration; record the choice in STATUS
- [x] `wc -l src/batch/worker-spawn.mjs` — leaf context module if growth would exceed 500

---

### Step 1: Lane context and isolation
**Status:** ✅ Complete

- [x] Tools resolve lane identity from per-session context
- [x] Engine no longer writes lane identity to `process.env`
- [x] After isolation tests pass, multi-lane `agentSession` is no longer rejected by the SP-1008 guard

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Two-lane stub test: each `spine_report_progress` call journals to the correct lane
- [x] `spine_review_step` works in `agentSession` stub mode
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
| GitNexus impact `startAgentSessionWorker` upstream: risk LOW, 7 impacted nodes. Direct caller `spawnWorkerHandle` (worker-spawn.mjs); depth 2 `runWorker` (worker-host.mjs); depth 3 lane runners: `runNonMatrixTaskOnLane`, `runMatrixSubLane`, `runResumedTaskOnLane`, `runReviewPollLoop`, `resumeBatch`. 6 processes affected. | Recorded | GitNexus impact, Step 0 |
| `createAgentSession` DOES support per-session tool registration: `customTools?: ToolDefinition[]` (pi-coding-agent 1.12.0, dist/core/sdk.d.ts:56, agent-session.d.ts:127). customTools merge AFTER extension-registered tools into a name-keyed registry, so same-name customTools override extension copies. Choice: per-session `customTools` (lane-bound executes) as primary mechanism + `AsyncLocalStorage` lane context for the stub path, shared runners, and as correctness backstop for extension-loaded tools. The `.ts` import is gated on `process.features.typescript` because engines is `>=22.19` and strip-types is default only from Node 23.6; on older runtimes ALS alone still guarantees attribution (extension-loaded tools run inside the wrapped `prompt()` chain). | Implemented | `src/batch/agent-session-worker.mjs`, `src/batch/agent-session-lane-context.mjs` |
| `wc -l src/batch/worker-spawn.mjs` = 481 (would exceed 500 with lane-context code) → leaf module `src/batch/agent-session-lane-context.mjs` created; typed for TS consumers via `.d.mts` (precedent: `bin/spine-review-step.d.mts`). | Done | `src/batch/agent-session-lane-context.mjs`, `.d.mts` |
| Engine still applies `extraEnv` (`SPINE_MATRIX_*`, quota identity) to shared `process.env` with restore-on-settle — that is SP-1019 parity its tests assert. Only `SPINE_TASK_FOLDER` (the write feeding tool handlers) is removed. Because matrix extraEnv remains shared-process-env, the SP-1008 matrix-extraEnv guard stays; only the multi-lane (`maxParallel > 1`) guard is lifted. | Kept matrix guard, lifted multi-lane guard | `src/config/worker-backend.mjs` |
| `PI_SPINE_ROOT` engine write kept: batch-level (identical across lanes), not lane identity. | Kept | `src/batch/agent-session-worker.mjs` |
| `docs/adoption/operator-runbook.md` line ~629 describes agentSession as "Single-lane trials" — stale after the guard lift; minimal wording update applied (PROMPT "Check If Affected"). Line ~2246 ("agentSession worker backend which ignores child env") is stale from SP-1019 but owned by the quota-fallback docs (SP-1012) — not touched. | Updated line 629 only; noted 2246 for SP-1012 | `docs/adoption/operator-runbook.md` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-28 | Step 0 preflight: impact + `customTools` confirmation + wc -l | Done (see Discoveries) |
| 2026-12-28 | Step 1: lane context module + engine wiring + runner/tool env-free resolution + guard lift | Committed `feat(SP-1020): complete Step 1` |
| 2026-12-28 | Step 2: new `tests/batch/agent-session-lane-context.test.mjs` (6 tests); updated guard + SP-1019 + abort tests | Contract `testCommand` exit 0 (lint + typecheck + 15 tests) |
| 2026-12-28 | Extra affected suites: agent-session-env-timeouts, worker-backend, review-step-tool, worker-tools-registration, doctor/*, extensions/* | All green |
| 2026-12-28 | tests/batch/* full-dir run inside worker env | Engine-integration files fail on `nested_batch_spawn_blocked` (`SPINE_IS_WORKER=1`, SP-482 guard) — environmental; verified passing with `env -u SPINE_IS_WORKER`; full suite runs at post-integrate release:check |
| 2026-12-28 | Step 3: `.DONE` created after completion criteria verified | Task complete |
