# SP-986: Issue-state lookup and external-gate resolver — Status

**Current Step:** Step 0
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-24
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** M

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `defaultRunGh` (upstream); record risk in STATUS

---

### Step 1: Issue-state resolver
**Status:** ⬜ Not Started

- [ ] GitHub open/closed mapping, failure → `unknown`, unsupported provider → `unknown`, memoized per ref

---

### Step 2: Held-task resolver
**Status:** ⬜ Not Started

- [ ] Codes, blockers, transitive `held_by_dependency`, fail-closed `holdsError` and missing resolver as specified

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] `tests/integrations/issues/issue-state.test.mjs` with a stubbed `runGh`: OPEN, CLOSED, non-zero exit, bad JSON, `gitlab:` ref, memoization (one call for two lookups)
- [ ] `tests/planner/external-gates.test.mjs`: the #469 cases (SP-356 blocked by an open issue; its dependent held by dependency; a closed issue releases), manual hold, unreadable holds, missing resolver

---

### Step 4: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Run Contract `testCommand` — exit 0

---

### Step 5: Documentation & Delivery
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
