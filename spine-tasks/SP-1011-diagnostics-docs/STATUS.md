# SP-1011: Document the diagnostics fixes — Status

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

- [ ] Confirm SP-1002, SP-1003, SP-1004, SP-1005, and SP-1013 are `.DONE` on this lane's base
- [ ] `rg -n 'stale_engine_pid|Pre-landed|collectTestEvidence|summary.md|preflight' docs/adoption/operator-runbook.md`

---

### Step 1: Operator runbook
**Status:** ⬜ Not Started

- [ ] Runbook describes the five shipped diagnostics behaviors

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
