# SP-982: Soft edges as planner tie-breakers — Status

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

- [ ] GitNexus impact on `compareTaskPriority`, `assignLanesToWaves`, `buildPlan` (upstream); record risk in STATUS
- [ ] Confirm the critical-path test file name (`rg -l 'computeTaskPriority' tests/`); amend `testCommand` in Amendments if it differs

---

### Step 1: Normalize soft edges
**Status:** ⬜ Not Started

- [ ] `normalizeSoftEdges` drops not-selected, self, hard-conflict, and cycle-closing edges deterministically, with reasons

---

### Step 2: Ordering
**Status:** ⬜ Not Started

- [ ] Soft-edge rank breaks `compareTaskPriority` ties; same-lane order honors soft edges; no `prefer` → identical plans

---

### Step 3: Reporting and tests
**Status:** ⬜ Not Started

- [ ] `plan.softEdges` and the human "Unhonored soft edges" section list dropped and violated edges with reasons
- [ ] `tests/planner/soft-edges.test.mjs`: the two #470 consumer cases (SP-358 after SP-341/348/350 in one ready-set; SP-345 after SP-338 in one lane), a soft cycle dropped with a warning (no throw), a hard-edge conflict, and the no-`prefer` baseline deep-equal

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
