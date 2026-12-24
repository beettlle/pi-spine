# SP-982: Soft-edge normalization and report module — Status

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

- [ ] Confirm SP-981's `prefer` shape in `loadDependenciesJson` and the `plan.waves` lane shape in `buildPlan`; record both in STATUS

---

### Step 1: Normalize and rank
**Status:** ⬜ Not Started

- [ ] `normalizeSoftEdges` drops not-selected, self, hard-conflict (direct and transitive), and cycle-closing edges deterministically, with reasons
- [ ] `softEdgeRank` ranks preferred predecessors lower

---

### Step 2: Report
**Status:** ⬜ Not Started

- [ ] `reportSoftEdges` classifies honored, dropped, `earlier_wave`, and `lane_order`

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `tests/planner/soft-edges.test.mjs`: the two #470 consumer cases (SP-358 after SP-341/348/350; SP-345 after SP-338), a soft cycle dropped deterministically (no throw), direct and transitive hard-edge conflicts, not-selected ends, rank order, and each report reason
- [ ] Run Contract `testCommand` — exit 0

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
