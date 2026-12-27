# SP-996: Honor external gates and holds in `batch start` — Status

**Current Step:** Step 1
**Status:** 🔄 In Progress
**Last Updated:** 2026-12-24
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `startBatch` and `buildSequencePlan` (upstream); record risk in STATUS and stop to amend if any is CRITICAL
  - `startBatch`: MCP has no index for this worktree; CLI against main-repo index (49 commits behind) returned `risk: UNKNOWN` (0 resolved callers). Confirmed by text search per standing orders: callers are `src/batch/sequence-run.mjs` (runSequence), `bin/spine-batch.mjs` (attached start + dry-run), tests. Blast radius small, no CRITICAL → proceeding.
  - `buildSequencePlan`: CLI upstream risk `LOW` (impactedCount 1); text confirms callers `src/cli/sequence.mjs` + re-export `src/batch/sequence.mjs` + tests.
  - `resolveHeldTasks` propagation (SP-986) already holds dependents transitively, so `buildPlan` leaves no held task in waves; dispatch-side work is reporting + all-held fail-closed.

---

### Step 1: Wire gates
**Status:** ⬜ Not Started

- [ ] `startBatch` and `buildSequencePlan` pass `loadExternalGates` to `buildPlan`

---

### Step 2: Dispatch behavior
**Status:** ⬜ Not Started

- [ ] `batch start` skips held tasks and prints them; all held → exit 1 `all_tasks_held`; held tasks reported as held in scope checks

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `tests/batch/start-external-gates.test.mjs` (stub worker, a stubbed `gh` on `PATH` or an injected resolver): held task not dispatched and printed; dependent of a held task not dispatched; all-held start fails `all_tasks_held`; no-gates start unchanged
- [ ] Run Contract `testCommand` — exit 0 (inside a worker session prefix `env -u SPINE_IS_WORKER` so spawn-based `startBatch` tests do not hit the SP-482 nested-batch guard)
- [ ] `src/batch/engine.mjs` and `src/batch/engine-scope.mjs` stay ≤ 500 lines (`wc -l`)

---

### Step 4: Documentation & Delivery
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
