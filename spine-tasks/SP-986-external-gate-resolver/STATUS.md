# SP-986: External-gate held-task resolver — Status

**Current Step:** Complete
**Status:** ✅ All Steps Complete
**Last Updated:** 2026-12-26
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
**Status:** ✅ Complete

- [x] Codes, blockers, code precedence, transitive `held_by_dependency`, fail-closed `holdsError` and missing resolver as specified

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] `tests/planner/external-gates.test.mjs` with a stub `resolveIssueState`: the #469 cases (SP-356 blocked by an open issue; its dependent held by dependency; a closed issue releases), `unknown` state stays held, manual hold, unreadable holds, missing resolver, a task with both a hold and an open issue
- [x] Run Contract `testCommand` — exit 0

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| SP-984 ref shape confirmed: `parseBlockedUntilClosed` returns `Array<{ provider: string \| null, number: number, raw: string }>` (bare `#N` → `provider: null`; provider lowercase kebab-case; positive integer `N`; duplicates collapsed). Resolver treats refs as `{ provider, number }` and tolerates the extra `raw`. | Recorded | `src/tasks/packet/parse-prompt.mjs` L162–L237 |
| `depsByTask` shape confirmed: `Record<string, string[]>` where `depsByTask[taskId] = [dependencyTaskId, ...]` (hard dependencies). | Recorded | `src/planner/graph.mjs` L7–L19 |
| GitNexus impact on `resolveHeldTasks` (upstream): UNKNOWN — symbol not yet indexed (new file, no callers). Required text-search confirmation run: `grep -rn "external-gates\|resolveHeldTasks" src/ bin/ tests/` → zero matches. Blast radius 0 matches PROMPT score; wiring lands in SP-987 / SP-996. | Recorded | this STATUS entry |
| `holdsError` is treated uniformly with the "keep every blocker" rule: issue refs are still evaluated while the holds file is unreadable, but precedence keeps every task at `manual_hold` with the error blocker. A `closed` ref still releases (adds no issue blocker). | Implemented | `src/planner/external-gates.mjs` |
| Resolver results are normalized fail-closed: anything but explicit `open`/`closed` is `unknown`, and a throwing resolver is downgraded to `unknown` with the error text (never released). | Implemented | `src/planner/external-gates.mjs` |
| Two test fixtures initially stubbed resolver state without attaching `blockedUntilClosed` to the gate task, so nothing was held — fixture bug, implementation was correct (every downstream task of a held task is held, including 4-level chains). Fixtures corrected; assertion updated to expect SP-400 held. | Fixed | `tests/planner/external-gates.test.mjs` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-26 | Step 0 preflight | Ref shape + `depsByTask` confirmed; impact UNKNOWN verified by text search (0 matches) |
| 2026-12-26 | Step 1 module | `src/planner/external-gates.mjs` written; eslint clean |
| 2026-12-26 | Step 2 tests + contract | 12 tests; fixture fixes (2); Contract `testCommand` exit 0 (lint + typecheck + dot reporter, 12/12); full `tests/planner/` dir exit 0 |
| 2026-12-26 | Step 3 delivery | STATUS current; `.DONE` created |
