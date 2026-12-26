# SP-986: External-gate held-task resolver — Status

**Current Step:** Step 1
**Status:** 🔄 In Progress (Step 1)
**Last Updated:** 2026-12-24
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Confirm SP-984's `blockedUntilClosed` ref shape; record it in STATUS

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
| SP-984 ref shape confirmed: `parseBlockedUntilClosed` returns `Array<{ provider: string \| null, number: number, raw: string }>` (bare `#N` → `provider: null`; provider lowercase kebab-case; positive integer `N`; duplicates collapsed). Resolver treats refs as `{ provider, number }` and tolerates the extra `raw`. | Recorded | `src/tasks/packet/parse-prompt.mjs` L162–L237 |
| `depsByTask` shape confirmed: `Record<string, string[]>` where `depsByTask[taskId] = [dependencyTaskId, ...]` (hard dependencies). | Recorded | `src/planner/graph.mjs` L7–L19 |
| GitNexus impact on `resolveHeldTasks` (upstream): UNKNOWN — symbol not yet indexed (new file, no callers). Required text-search confirmation run: `grep -rn "external-gates\|resolveHeldTasks" src/ bin/ tests/` → zero matches. Blast radius 0 matches PROMPT score; wiring lands in SP-987 / SP-996. | Recorded | this STATUS entry |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
