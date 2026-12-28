# SP-1019: Pass agentSession env and timeouts — Status

**Current Step:** Step 1
**Status:** 🔄 In Progress (Step 1)
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `spawnWorkerHandle` (upstream); record callers and risk in STATUS
- [x] `wc -l src/batch/worker-spawn.mjs` — 476 lines; leaf module if growth would exceed 500

---

### Step 1: Pass-through env and timeouts
**Status:** ⬜ Not Started

- [ ] `agentSession` spawn receives `extraEnv`, `timeoutMs`, and `piTimeoutMs`
- [ ] Multi-lane `agentSession` remains rejected by the SP-1008 guard

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Test proves `extraEnv` and timeouts reach the `agentSession` runner
- [ ] Existing single-lane abort coverage stays green
- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/worker-spawn.mjs` stays ≤ 500 lines

---

### Step 3: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Impact: `spawnWorkerHandle` upstream — risk LOW (exact epistemic); direct caller `runWorker` (src/batch/worker-host.mjs), 12 impacted nodes at depth ≤3, 9 affected processes (lane runners + review phases, all downstream of runWorker) | Recorded | GitNexus impact, Step 0 |
| `src/batch/worker-spawn.mjs` = 476 lines; pass-through adds ~6 lines → stays ≤ 500 leaf cap | Verified | Step 0 wc -l |
| `task-agent-profile.mjs:134` still skips profile `extraEnv` under agentSession ("drops extraEnv #317") — out of File Scope; conservative skip remains until a follow-up lifts it | Logged, no change | src/batch/engine-lanes/task-agent-profile.mjs |
| `quota-fallback-run.mjs:81` refuses agentSession for quota fallback (SP-807) — untouched, guard intact | Logged, no change | src/batch/engine-lanes/quota-fallback-run.mjs |
| In-process parity design: `startAgentSessionWorker` mirrors `buildWorkerChildEnv` semantics (piTimeout → `SPINE_WORKER_PI_TIMEOUT_MS` env with parent-override-wins; extraEnv applied last so extras win) but snapshots prior values and restores them when the worker settles, since it shares the host `process.env` | Implemented | src/batch/agent-session-worker.mjs |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight: gitnexus impact + wc -l | LOW risk; 476 lines; proceed |
