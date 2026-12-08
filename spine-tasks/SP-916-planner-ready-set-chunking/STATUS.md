# SP-916: Planner ready-set chunking + waves.maxTasks — Status

**Current Step:** Step 4: Testing & Verification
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

### Step 1: Config schema + defaults
**Status:** ✅ Complete

- [x] Schema + defaults for waves.maxTasks / waves.mode
- [x] Template split + maxTasks 4
- [x] Invalid values fail closed with path-specific load-validation errors

---

### Step 2: Partition oversized ready-sets
**Status:** ✅ Complete

- [x] split / warn / fail modes
- [x] Dep-safe partitioning + chunk metadata
- [x] Existing planner and warn-only regression tests pass

---

### Step 3: Tests
**Status:** ✅ Complete

- [x] 12-task split fixture
- [x] Dep order + mode coverage
- [x] Metadata and exact-maxTasks boundary covered; 14 targeted tests pass

---

### Step 4: Testing & Verification
**Status:** 🟡 In Progress

- [ ] Contract `testCommand` passing
- [ ] All failures fixed

---

### Step 5: Documentation & Delivery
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
| `buildPlan` passes raw `topoWaves` output to `planWaves`; #143 warnings are collected from raw waves. | Preserve warning source for `warn` mode. | `src/planner/index.mjs` |
| `waves.maxTasks` / `waves.mode` are absent from schema, defaults, and template. | Add defaults while preserving legacy `warn` when omitted; template opts into `split`. | Config files |
| GitNexus reports LOW risk for `planWaves` / `buildPlan`; defaults impact is UNKNOWN due to unresolved references. | Batch, sequence, and preflight consumers identified; text search confirmed `merge-defaults.mjs` and defaults tests consume the defaults. | STATUS.md |
| Advisory file-scope mode is enabled; load-time validation requires `src/config/spine-config-load.mjs`, which was not in the initial scope map. | Added only the validator import/call needed by the Mission; no forbidden paths touched. | `src/config/spine-config-load.mjs` |
| Step 1 `detect_changes` reports CRITICAL due to the broadly shared `validateSpineConfig` flow (pre-edit impact was LOW). | Change is one additive validator call; valid-template and invalid-value tests pass. Flagged for engine review rather than waived. | STATUS.md |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-05 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-09 | Step 0 | Confirmed raw topo-wave flow, absent config, and legacy warn behavior; completed impact analysis. |
| 2026-12-09 | Step 1 | Added schema/load validation, warn-compatible defaults, split template, and config tests; targeted tests pass. |
| 2026-12-09 | Step 2 | Added ready-set partitioning, fail-closed caps, and emitted-wave metadata; existing planner and warning tests pass. |
| 2026-12-09 | Step 3 | Added 12-task split, cross-chunk dependency, metadata, warn, fail, and boundary fixtures; 14 targeted tests pass. |

---

## Blockers

*None*

---

## Notes

Release v2.38.0 — Partial #402 / Closes #403.
