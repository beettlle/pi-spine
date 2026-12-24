# SP-995: Tracker issue-state lookup — Status

**Current Step:** Step 0
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-24
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `defaultRunGh` (upstream); record risk in STATUS

---

### Step 1: Resolver
**Status:** ⬜ Not Started

- [ ] GitHub open/closed mapping; every failure → `unknown` with error; unsupported provider and invalid ref short-circuit; memoized per ref

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `tests/integrations/issues/issue-state.test.mjs` with a stubbed `runGh`: OPEN, CLOSED, non-zero exit, timeout/spawn error, bad JSON, `gitlab` provider, invalid number, config default provider, memoization (one call for two lookups)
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
