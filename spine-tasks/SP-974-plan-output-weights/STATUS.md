# SP-974: Richer plan output (weights, profile, split reason) — Status

**Current Step:** Not Started
**Status:** 🔵 Ready for Execution
**Last Updated:** 2026-12-19
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `buildPlan` and `formatPlanHuman` (upstream); record JSON consumers in STATUS
- [ ] `rg` for consumers of `plan.tasks[...]` / `plan.waves[...]` fields to confirm additive-only

---

### Step 1: JSON fields
**Status:** ⬜ Not Started

- [ ] Task entries gain `size`, `reviewLevel`, `profile`, `weight`; wave entries gain `weight`, `reviewLevel2Count`, `profileCounts`; existing fields unchanged

---

### Step 2: Human output and tests
**Status:** ⬜ Not Started

- [ ] `formatPlanHuman` prints per-task weight and the per-wave summary line described in the Mission
- [ ] `tests/planner/plan-output-weights.test.mjs`: fixture with S/M, L2, two profiles and a `split` ready-set → assert JSON fields, wave sums, and `chunkReason`; assert human lines for split and unsplit waves
- [ ] Update `tests/planner/format-plan.test.mjs` expectations only for the new lines

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Run Contract `testCommand` — exit 0

---

### Step 4: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-19 | Task staged | PROMPT.md and STATUS.md created (v2.43.0, #436 core) |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
