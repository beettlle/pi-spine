# SP-1019: Pass agentSession env and timeouts — Status

**Current Step:** Complete
**Status:** ✅ All Steps Complete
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
**Status:** ✅ Complete

- [x] `agentSession` spawn receives `extraEnv`, `timeoutMs`, and `piTimeoutMs`
- [x] Multi-lane `agentSession` remains rejected by the SP-1008 guard

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Test proves `extraEnv` and timeouts reach the `agentSession` runner
- [x] Existing single-lane abort coverage stays green
- [x] Run Contract `testCommand` — exit 0
- [x] `src/batch/worker-spawn.mjs` stays ≤ 500 lines

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Impact: `spawnWorkerHandle` upstream — risk LOW (exact epistemic); direct caller `runWorker` (src/batch/worker-host.mjs), 12 impacted nodes at depth ≤3, 9 affected processes (lane runners + review phases, all downstream of runWorker) | Recorded | GitNexus impact, Step 0 |
| `src/batch/worker-spawn.mjs` = 476 lines; pass-through adds ~6 lines → stays ≤ 500 leaf cap | Verified | Step 0 wc -l |
| `task-agent-profile.mjs:134` still skips profile `extraEnv` under agentSession ("drops extraEnv #317") — out of File Scope; conservative skip remains until a follow-up lifts it | Logged, no change | src/batch/engine-lanes/task-agent-profile.mjs |
| `quota-fallback-run.mjs:81` refuses agentSession for quota fallback (SP-807) — untouched, guard intact | Logged, no change | src/batch/engine-lanes/quota-fallback-run.mjs |
| In-process parity design: `startAgentSessionWorker` mirrors `buildWorkerChildEnv` semantics (piTimeout → `SPINE_WORKER_PI_TIMEOUT_MS` env with parent-override-wins; extraEnv applied last so extras win) but snapshots prior values and restores them when the worker settles, since it shares the host `process.env` | Implemented | src/batch/agent-session-worker.mjs |
| Test env note: the engine sets `SPINE_WORKER_PI_TIMEOUT_MS=7200000` in worker environments, so the new test deletes the key first to pin the piTimeoutMs branch (snapshot-restored after) | Implemented | tests/batch/agent-session-env-timeouts.test.mjs |
| `docs/adoption/operator-runbook.md` checked per "Check If Affected" — agentSession notes (opt-in, single-lane, SP-807 quota refusal "ignores child env") stay accurate; no doc change needed (PROMPT: Must Update None, operator docs land in SP-1012) | Verified, no change | docs/adoption/operator-runbook.md:629-638,2246 |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight: gitnexus impact + wc -l | LOW risk; 476 lines; proceed |
| 2026-12-27 | Step 1: pass-through in worker-spawn.mjs + env apply/restore in agent-session-worker.mjs; typecheck clean; detect_changes reviewed | Committed 11f69da4 |
| 2026-12-27 | Step 2: new test file (3 tests) + abort regression; Contract testCommand exit 0; worker-spawn.mjs 481 lines | Committed 8cf7999f |
| 2026-12-27 | Step 3: discoveries logged, runbook checked (no change), .DONE created | Complete |

## Completion Criteria

- [x] `agentSession` spawn no longer drops `extraEnv`, `timeoutMs`, or `piTimeoutMs`
- [x] SP-1008 multi-lane guard still rejects unsafe `agentSession`
- [x] Scoped tests green (Contract `testCommand` exit 0)
