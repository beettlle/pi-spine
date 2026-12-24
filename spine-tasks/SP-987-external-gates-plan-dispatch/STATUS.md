# SP-987: Honor external gates and holds in plan and batch start — Status

**Current Step:** Step 0
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-24
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** M

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `buildPlan`, `startBatch`, `buildSequencePlan`, `formatPlanHuman` (upstream); record risk in STATUS and stop to amend if any is CRITICAL
- [ ] `rg -l 'buildPlan\(' tests/ src/ bin/` — list callers; each caller that should honor gates uses the helper; record the list in STATUS

---

### Step 1: buildPlan and helper
**Status:** ⬜ Not Started

- [ ] `externalGates` removes held tasks and emits `plan.held`; fail-closed `no_resolver`; plans without refs/holds unchanged
- [ ] `loadExternalGates` used by `bin/spine-plan.mjs`, `startBatch`, and `buildSequencePlan`

---

### Step 2: Output and dispatch
**Status:** ⬜ Not Started

- [ ] Human "Held (external gate)" section as specified
- [ ] `batch start` skips held tasks and prints them; all held → exit 1 `all_tasks_held`

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] `tests/planner/external-gates-plan.test.mjs`: open issue held, dependent held, closed issue planned, manual hold, no-gates baseline deep-equal, human section text
- [ ] `tests/batch/start-external-gates.test.mjs` (stub worker): held task not dispatched; all-held start fails `all_tasks_held`; uses an injected resolver or a stubbed `gh` on `PATH`

---

### Step 4: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/engine.mjs` stays ≤ 500 lines (`wc -l`)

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
