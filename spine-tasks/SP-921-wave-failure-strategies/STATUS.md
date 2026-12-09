# SP-921: Parallel wave failure strategies — Status

**Current Step:** Step 4: Documentation & Delivery
**Status:** ✅ Complete
**Last Updated:** 2026-12-08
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

### Step 1: Strategy module + config
**Status:** ✅ Complete

- [x] wave-strategies.mjs + schema defaults

---

### Step 2: Wire wave completion
**Status:** ✅ Complete

- [x] Engine/sequence aggregation uses strategies
- [x] Strategy unit tests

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
| `startBatch` calls `assessWaveMergeEligibility` after wave dispatch; any failed or pending/running task blocks lane merge with `mixed_outcome_merge_blocked`. `sequence-waves.mjs` collects outcomes and resolves later-wave dependencies after merge-blocked batches. | Preserve this as the default `all-or-nothing` path. | `src/batch/engine.mjs`; `src/batch/engine-scope.mjs`; `src/batch/sequence-waves.mjs` |
| No existing `waveStrategy` key exists outside this packet. Planned shape: top-level `waveStrategy` accepts a strategy string or `{ name, threshold }`; per-wave overrides use `waveStrategy.waves[waveIndex]`, with optional `default`. Quorum threshold is a fraction in `(0, 1]`, default `0.5`. Pending/running tasks block every strategy because their outcomes are not terminal. | Implement resolver validation in `wave-strategies.mjs`; a follow-up schema/doctor packet may enumerate the key without changing this packet's config File Scope. | `src/batch/wave-strategies.mjs` |
| GitNexus pre-edit impact: `startBatch` is HIGH risk (73 upstream impacts, including sequence execution and batch tests); `collectWaveTaskOutcomes` is LOW risk. The index reports five commits behind, but this packet forbids `.gitnexus/` edits. | Keep default behavior unchanged; use current source reads to confirm call sites rather than reindexing. | `src/batch/engine.mjs`; `src/batch/sequence-waves.mjs` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-08 | Focused strategy tests | PASS — 13 tests |
| 2026-12-08 | Existing engine/sequence regression tests | PASS |
| 2026-12-08 | Contract `testCommand` | PASS — lint, typecheck, and 13 focused tests |
| 2026-12-05 | Task staged | PROMPT.md and STATUS.md created |

---

## Blockers

*None*

---

## Notes

Release v2.38.0 — Closes #124 (disjoint from #402 ready-set chunking). Config validation lives in `wave-strategies.mjs` (no `src/config/**` File Scope) so this can parallel SP-915.
