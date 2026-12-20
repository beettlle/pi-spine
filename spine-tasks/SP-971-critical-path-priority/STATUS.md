# SP-971: Critical-path ordering of ready tasks — Status

**Current Step:** 4
**Status:** 🟡 In Progress (Steps 0–3 done)
**Last Updated:** 2026-12-19
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `partitionReadySets` and `buildGraph` (upstream); record in STATUS
- [x] Confirm existing chunking tests call `partitionReadySets` without priority (they must stay green unchanged)

---

### Step 1: Priority
**Status:** ✅ Complete

- [x] `computeTaskPriority(graph)` in `graph.mjs` (memoized DFS over `dependentsByTask`; graph is acyclic by the time `buildPlan` calls it) and `compareTaskPriority(priorityByTask)`, with JSDoc types
- [x] `partitionReadySets({ ..., priorityByTask })`: when provided, order each ready-set by `compareTaskPriority` before count slicing or `packWeightedReadySet`; when omitted, behavior is byte-identical to today
- [x] `buildPlan` passes `computeTaskPriority(graph)`

---

### Step 2: Tests
**Status:** ✅ Complete

- [x] `tests/planner/critical-path-priority.test.mjs`: dependents/chain values on a small DAG; comparator tiebreak by task ID; a ready-set where the highest-ID task has 3 dependents lands in chunk 0 under `split` with `maxTasks: 1`
- [x] Omitted `priorityByTask` gives the same output as before (assert against the sorted-ID result)

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] Run Contract `testCommand` — exit 0. If an integration expectation changes only because of new ordering, update it and log the reason in STATUS Discoveries

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus impact `partitionReadySets` upstream: risk LOW, epistemic exact, 1 direct caller at depth 1 (`buildPlan`); depth-2/3 indirect (startBatch, buildSequencePlan, runPreflightPlanCheck, runSpineSequence). Matches PROMPT risk note. | Recorded | Step 0 |
| GitNexus impact `buildGraph` upstream: risk LOW, 3 direct callers (buildPlan, buildDepsReport, analyzeTasksScope). `buildGraph` itself is not modified — only new exports added to `graph.mjs`. | Recorded | Step 0 |
| `tests/planner/ready-set-chunking.test.mjs` calls `buildPlan` (never passes priority); `tests/planner/ready-set-weight-packing.test.mjs` calls `partitionReadySets` without priority. Optional param keeps both green unchanged. | Recorded | Step 0 |
| Contract `testCommand` exit 0: eslint clean, tsc clean (both tsconfigs), 52 dots across the 6 scoped test files. Extra full `tests/planner/` run: 146/146 pass — no integration expectation changed, so no test updates were needed for the new ordering. `computeTaskPriority` throws a clear error on cyclic graphs instead of looping (buildPlan already rejects cycles upstream). | Recorded | Step 3 |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-19 | Task staged | PROMPT.md and STATUS.md created (v2.43.0, #436 core) |
| 2026-12-20 | Step 0 complete | GitNexus impact LOW on `partitionReadySets` (1 direct caller: buildPlan) and `buildGraph`; existing tests confirmed priority-free |
| 2026-12-20 | Step 1 complete | `computeTaskPriority` + `compareTaskPriority` in graph.mjs; `partitionReadySets`/`packWeightedReadySet` accept optional `priorityByTask`; buildPlan passes `computeTaskPriority(graph)` |
| 2026-12-20 | Step 2 complete | 10 tests in critical-path-priority.test.mjs (diamond DAG, tiebreak, chunk-0 ordering, omitted-priority parity) |
| 2026-12-20 | Step 3 complete | Contract testCommand exit 0; extra planner run 146/146 pass |
| 2026-12-20 | Step 4 complete | STATUS current, .DONE created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
