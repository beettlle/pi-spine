# SP-986: External-gate held-task resolver — Status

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

- [ ] Confirm SP-984's `blockedUntilClosed` ref shape; record it in STATUS

---

### Step 1: Held-task resolver
**Status:** ⬜ Not Started

- [ ] Codes, blockers, code precedence, transitive `held_by_dependency`, fail-closed `holdsError` and missing resolver as specified

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `tests/planner/external-gates.test.mjs` with a stub `resolveIssueState`: the #469 cases (SP-356 blocked by an open issue; its dependent held by dependency; a closed issue releases), `unknown` state stays held, manual hold, unreadable holds, missing resolver, a task with both a hold and an open issue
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
