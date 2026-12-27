# SP-1012: Document supervisor, agentSession, and test-hook changes — Status

**Current Step:** Not Started
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-27
**Review Level:** 0
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] Confirm SP-1018, SP-1020, SP-1024, and SP-1011 are `.DONE` on this lane's base
- [ ] `rg -n 'supervisor.observation|agentSession|SPINE_TEST_' docs/adoption/operator-runbook.md`

---

### Step 1: Operator runbook
**Status:** ⬜ Not Started

- [ ] Runbook matches shipped supervisor, journal, agentSession, and test-hook behavior

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `rg -l 'operator-runbook.md' tests/` and run only the hits; if none, record "no tests reference this doc"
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
