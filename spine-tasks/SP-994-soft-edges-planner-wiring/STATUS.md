# SP-994: Soft edges as planner tie-breakers — Status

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

- [ ] GitNexus impact on `compareTaskPriority`, `assignLanesToWaves`, `buildPlan` (upstream); record risk in STATUS

---

### Step 1: Ordering
**Status:** ⬜ Not Started

- [ ] Soft-edge rank breaks `compareTaskPriority` ties; same-lane order honors soft edges; no `prefer` → identical plans

---

### Step 2: Plan field and output
**Status:** ⬜ Not Started

- [ ] `plan.softEdges` from `reportSoftEdges`; human "Unhonored soft edges" section, omitted when empty

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `tests/planner/soft-edges-plan.test.mjs` (fixture tasks root): SP-358 ordered after SP-341/348/350 in one ready-set; SP-345 after SP-338 in one lane; a soft cycle reported as unhonored (no throw); no-`prefer` baseline deep-equal; human section text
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
