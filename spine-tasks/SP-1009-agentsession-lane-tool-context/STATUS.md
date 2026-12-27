# SP-1009: Per-lane tool context for agentSession workers — Status

**Current Step:** Not Started
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-27
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** M

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `startAgentSessionWorker` (upstream); record callers and risk
- [ ] Confirm whether `createAgentSession` supports per-session tool registration; record the choice in STATUS
- [ ] `wc -l src/batch/worker-spawn.mjs` — 476 lines; leaf context module if growth would exceed 500

---

### Step 1: Lane context and pass-through env
**Status:** ⬜ Not Started

- [ ] `agentSession` spawn receives `extraEnv`, `timeoutMs`, and `piTimeoutMs`
- [ ] Tools resolve lane identity from per-session context
- [ ] Engine no longer writes lane identity to `process.env`
- [ ] After isolation tests pass, multi-lane `agentSession` is no longer rejected by the SP-1008 guard

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Two-lane stub test: each `spine_report_progress` call journals to the correct lane
- [ ] `spine_review_step` works in `agentSession` stub mode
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

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
