# SP-1008: Fail fast when agentSession cannot isolate lanes — Status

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

- [ ] GitNexus impact on `startAgentSessionWorker` and `buildWorkerBackendDoctorCheck` (upstream); record callers and risk
- [ ] Confirm doctor currently warns but does not fail multi-lane `agentSession`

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

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
