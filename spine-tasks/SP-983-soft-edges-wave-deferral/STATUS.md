# SP-983: Soft-edge wave deferral and `waves.honorSoftEdges` — Status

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

- [ ] GitNexus impact on `buildPlan` (upstream); record risk in STATUS

---

### Step 1: Config
**Status:** ⬜ Not Started

- [ ] `waves.honorSoftEdges` validates (`tiebreak` | `strict` | `off`); default `tiebreak`; `off` ignores `prefer` entirely

---

### Step 2: Deferral
**Status:** ⬜ Not Started

- [ ] `tiebreak` defers only when free; `strict` always defers and may add waves; the hard-order invariant holds in both

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] `tests/planner/soft-edges-deferral.test.mjs`: free deferral; blocked deferral → `would_add_wave`; strict adds a wave and shifts a dependent; `off` equals the no-`prefer` plan; invariant check over each fixture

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
