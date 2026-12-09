# SP-917: Plan output + --wave indexing for chunked ready-sets — Status

**Current Step:** Step 4: Documentation & Delivery
**Status:** 🟡 In Progress
**Last Updated:** 2026-12-09
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Required files and paths exist
- [x] Dependencies satisfied

---

### Step 1: Plan UX for chunks
**Status:** ✅ Complete

- [x] Sequential indices + chunked-from lines
- [x] warn-mode warnings preserved

---

### Step 2: Wave scope + batch start
**Status:** ✅ Complete

- [x] Post-chunk --wave filtering
- [x] Split-fixture tests

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] Contract `testCommand` passing
- [x] All failures fixed

---

### Step 4: Documentation & Delivery
**Status:** 🟡 In Progress

- [x] Discoveries logged
- [ ] `.DONE` created

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| SP-916 emits sequential post-chunk `index` values plus `sourceWaveIndex`, `chunkIndex`, and `chunkCount`; plan JSON serializes them unchanged. | Surface chunk metadata in human output; preserve JSON shape. | `src/planner/index.mjs`, `bin/spine-plan.mjs` |
| `formatPlanHuman` already appends `waveSizeWarnings`; warn-mode behavior needs regression coverage, not restructuring. | Preserve existing warning path. | `src/planner/format-plan.mjs` |
| Runbook `--wave N` examples are generic and do not assume pre-chunk indices. | No documentation update needed. | `docs/adoption/operator-runbook.md` |
| `bin/spine-batch.mjs` already parses both `--wave` and `--through-wave` into the same `waveFilter` and forwards it through attached, detached, and dry-run starts. | No CLI production change needed; covered both flags with split-plan dry-run tests. | `bin/spine-batch.mjs`, `tests/batch/batch-start-wave.test.mjs` |
| Direct local `startBatch` tests inherit `SPINE_IS_WORKER=1` inside a worker and fail the nested-batch guard before planning; the Contract runner strips this variable. | Verification used the Contract-equivalent scrubbed environment without weakening the guard. | `src/batch/batch-guards.mjs`, `src/batch/contract-exec.mjs` |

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

Release v2.38.0 — Partial #402 / Closes #404.
