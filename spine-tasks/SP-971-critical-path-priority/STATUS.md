# SP-971: Critical-path ordering of ready tasks — Status

**Current Step:** Not Started
**Status:** 🔵 Ready for Execution
**Last Updated:** 2026-12-19
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `partitionReadySets` and `buildGraph` (upstream); record in STATUS
- [ ] Confirm existing chunking tests call `partitionReadySets` without priority (they must stay green unchanged)

---

### Step 1: Priority
**Status:** ⬜ Not Started

- [ ] `computeTaskPriority(graph)` in `graph.mjs` (memoized DFS over `dependentsByTask`; graph is acyclic by the time `buildPlan` calls it) and `compareTaskPriority(priorityByTask)`, with JSDoc types
- [ ] `partitionReadySets({ ..., priorityByTask })`: when provided, order each ready-set by `compareTaskPriority` before count slicing or `packWeightedReadySet`; when omitted, behavior is byte-identical to today
- [ ] `buildPlan` passes `computeTaskPriority(graph)`

---

### Step 2: Tests
**Status:** ⬜ Not Started

- [ ] `tests/planner/critical-path-priority.test.mjs`: dependents/chain values on a small DAG; comparator tiebreak by task ID; a ready-set where the highest-ID task has 3 dependents lands in chunk 0 under `split` with `maxTasks: 1`
- [ ] Omitted `priorityByTask` gives the same output as before (assert against the sorted-ID result)

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Run Contract `testCommand` — exit 0. If an integration expectation changes only because of new ordering, update it and log the reason in STATUS Discoveries

---

### Step 4: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-19 | Task staged | PROMPT.md and STATUS.md created (v2.43.0, #436 core) |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
