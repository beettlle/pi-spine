# SP-1019: Pass agentSession env and timeouts — Status

**Current Step:** Not Started
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `spawnWorkerHandle` (upstream); record callers and risk in STATUS
- [ ] `wc -l src/batch/worker-spawn.mjs` — 476 lines; leaf module if growth would exceed 500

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

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
