# SP-987: Honor external gates and holds in `spine plan` — Status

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

- [ ] GitNexus impact on `buildPlan` and `formatPlanHuman` (upstream); record risk in STATUS and stop to amend if any is CRITICAL
- [ ] `rg -l 'buildPlan\(' tests/ src/ bin/` — list callers; record which get gates here (`bin/spine-plan.mjs`) and which in SP-996

---

### Step 1: buildPlan and helper
**Status:** ⬜ Not Started

- [ ] `externalGates` removes held tasks and emits `plan.held`; fail-closed `no_resolver`; plans without refs/holds unchanged
- [ ] `loadExternalGates` used by `bin/spine-plan.mjs`

---

### Step 2: Output
**Status:** ⬜ Not Started

- [ ] Human "Held (external gate)" section as specified

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `tests/planner/external-gates-plan.test.mjs` (injected resolver): open issue held, dependent held, closed issue planned, manual hold, refs without resolver held, no-gates baseline deep-equal, human section text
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
