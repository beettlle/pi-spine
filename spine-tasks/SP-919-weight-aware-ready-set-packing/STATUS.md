# SP-919: Weight-aware ready-set packing — Status

**Current Step:** Complete
**Status:** 🟢 Ready for Review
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
**Status:** ✅ Complete

- [x] Dual-cap packing
- [x] Four L tasks not co-chunked

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] Contract `testCommand` passing
- [x] All failures fixed

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged
- [x] `.DONE` created

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| 2026-12-09 preflight | `buildPlan` → `partitionReadySets`; ready-sets are task-id sorted. Size is on `prompt.size`; review level is parsed by `validatePrompt`; testCommand is on `validation.contract`. `tasksById` initially drops all three signals. #406 acceptance criteria match PROMPT.md. | `src/planner/index.mjs`, `src/planner/waves.mjs` |
| 2026-12-09 weight model | Advisory-scope `src/planner/index.mjs` now forwards size/review/testCommand signals. Legacy defaults use `maxWeight: null`; the new-config template uses budget 6. Focused tests confirm count-only behavior remains unchanged. | `src/planner/index.mjs`, `src/config/*`, `templates/spine-config.json`, `src/doctor/batch-size-guidance.mjs` |
| 2026-12-09 packing | Deterministic next-fit honors both caps; overweight tasks become singletons. Integration testing corrected two metadata paths: review level is now exposed additively by `validatePrompt`, and testCommand comes from `packet.validation.contract`. Advisory-scope validator change is required for plan-time review weights. | `src/planner/waves.mjs`, `src/tasks/packet/validate-prompt.mjs`, `tests/planner/ready-set-weight-packing.test.mjs` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-05 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-09 | Verification | `npm run lint` and `npm run typecheck` passed. Exact Contract testCommand exited 0 with 20 passing focused tests. Additional prompt/review/doctor/wave regression files passed (22 tests). Full suite deferred to post-integrate `release:check` as directed. |

---

## Blockers

*None*

---

## Notes

Release v2.38.0 — Partial #402 / Closes #406.

2026-12-08 — Contract amend: `fileScopeMustChange` → `tests/planner/ready-set-weight-packing.test.mjs` only (waves.mjs prelanded by SP-916).
