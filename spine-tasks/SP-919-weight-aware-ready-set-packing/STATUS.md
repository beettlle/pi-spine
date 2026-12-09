# SP-919: Weight-aware ready-set packing — Status

**Current Step:** Step 2: Deterministic packing
**Status:** 🟡 In Progress
**Last Updated:** 2026-12-09
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** M

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Required files and paths exist
- [x] Dependencies satisfied

---

### Step 1: Weight model + config
**Status:** ✅ Complete

- [x] Weights + waves.maxWeight
- [x] Count-only path when disabled

---

### Step 2: Deterministic packing
**Status:** 🟡 In Progress

- [ ] Dual-cap packing
- [ ] Four L tasks not co-chunked

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Contract `testCommand` passing
- [ ] All failures fixed

---

### Step 4: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged
- [ ] `.DONE` created

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| 2026-12-09 preflight | `buildPlan` → `partitionReadySets`; ready-sets are task-id sorted. Packets expose `prompt.size`, `prompt.reviewLevel`, and `packet.contract.testCommand`, but `tasksById` drops them. #406 acceptance criteria match PROMPT.md. | `src/planner/index.mjs`, `src/planner/waves.mjs` |
| 2026-12-09 weight model | Advisory-scope `src/planner/index.mjs` now forwards size/review/testCommand signals. Legacy defaults use `maxWeight: null`; the new-config template uses budget 6. Focused tests confirm count-only behavior remains unchanged. | `src/planner/index.mjs`, `src/config/*`, `templates/spine-config.json`, `src/doctor/batch-size-guidance.mjs` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-05 | Task staged | PROMPT.md and STATUS.md created |

---

## Blockers

*None*

---

## Notes

Release v2.38.0 — Partial #402 / Closes #406.

2026-12-08 — Contract amend: `fileScopeMustChange` → `tests/planner/ready-set-weight-packing.test.mjs` only (waves.mjs prelanded by SP-916).
