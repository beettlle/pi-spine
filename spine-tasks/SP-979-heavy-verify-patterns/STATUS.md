# SP-979: Non-JS full-suite commands in packing weight — Status

**Current Step:** Complete
**Status:** ✅ All Steps Complete
**Last Updated:** 2026-12-24
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `resolveTaskWeight` and `buildPlan` (upstream); record risk in STATUS

---

### Step 1: Default pattern
**Status:** ✅ Complete

- [x] Each listed ecosystem command matches; `-only-testing:` and single-package `go test` stay light; every existing JS match still matches

---

### Step 2: Config override
**Status:** ✅ Complete

- [x] `waves.heavyVerifyPatterns` validated in the config schema (array of non-empty, compilable strings) with a `suggestedCommand` on error
- [x] `buildPlan` precomputes `heavyVerify` per task; `resolveTaskWeight` honors it and falls back to the default regex

---

### Step 3: Tests
**Status:** ✅ Complete

- [x] `tests/planner/heavy-verify-patterns.test.mjs`: positive case per ecosystem, the negative cases above, a custom pattern via `buildPlan` config raising weight, and schema rejection of a non-array, an empty string, and an invalid regex

---

### Step 4: Testing & Verification
**Status:** ✅ Complete

- [x] Run Contract `testCommand` — exit 0

---

### Step 5: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus impact `resolveTaskWeight` upstream: **MEDIUM** risk, 11 impacted (direct callers: `buildPlan`, `buildOverlapComponents`, `cutComponentIntoSegments`, `packWeightedReadySet`, `partitionReadySets`; depth-2: `startBatch`, `buildSequencePlan`, `runPreflightPlanCheck`, `packOverlapAwareReadySet`; processes: `runSpineSequence`, `startBatchDetached`, `runPreflightPlanCheck`). | Mitigated: call signature unchanged; `task.heavyVerify` is an optional boolean override with regex fallback, so direct-callers with plain task objects keep current weights. | Step 0 |
| GitNexus impact `buildPlan` upstream: **LOW** risk, 7 impacted (callers: `startBatch`, `buildSequencePlan`, `runPreflightPlanCheck`; processes: `startBatchDetached`, `runSpineSequence`, `runSequence`). | Adding a `heavyVerify` field to `tasksById` entries is additive; no caller reads unknown fields. | Step 0 |
| Note: GitNexus index lives on the main checkout (this worktree is not separately indexed); impact ran against `/Users/cdelgado/Documents/github/pi-spine` (index 2 commits behind main HEAD — same planner files as this lane, verified by reading local sources). | Accepted for preflight. | Step 0 |
| `waves.heavyVerifyPatterns` also registered in `src/config/settings-fields.mjs` (type `stringList`, precedent `lanes.laneCommitKeepPaths`) and its EXPECTED_PATHS list updated in `tests/config/settings-fields.test.mjs`. Out-of-scope-but-required: the schema error's `suggestedCommand` (`spine settings set waves.heavyVerifyPatterns …`) must reference a registered editable path, else the repair hint fails with "Unknown setting path". Contract test includes `tests/config/settings-fields.test.mjs`, so it must stay green with the new path. | Advisory file-scope expansion, documented here per FR-WORK-06. | Step 2 |
| Contract `testCommand` first run exited 2: TypeScript ts2339 — `buildPlan`'s JSDoc `config.waves` type lacked `heavyVerifyPatterns`. Fixed by extending the JSDoc type in `src/planner/index.mjs`. Second run: lint ✓, typecheck ✓, 76 tests pass, exit 0. | Fixed. | Step 4 |
| Pre-commit `detect-changes --scope all` against the main-repo index returned PARTIAL (`No symbols mapped for changed source files: src/planner/index.mjs`); this lane worktree is not a registered GitNexus repo, so the CLI cannot map its diff. Not treated as clean. Disposition: Step 0 impact already enumerated the caller sets of both changed symbols (`resolveTaskWeight` MEDIUM, `buildPlan` LOW), and the diff touches only the in-scope planner/config files plus the advisory settings registration recorded above. | Recorded, accepted with rationale. | Step 5 |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-24 | Step 0 preflight | Impact `resolveTaskWeight` (MEDIUM, 11 impacted) and `buildPlan` (LOW, 7) recorded; signature preserved by design |
| 2026-12-24 | Step 1 defaults | `DEFAULT_HEAVY_VERIFY_PATTERN_SOURCES` + `buildHeavyVerifyMatcher` in `waves.mjs`; sanity probe: all ecosystems heavy, targeted runs light |
| 2026-12-24 | Step 2 config override | Schema validation with `suggestedCommand`; settings registration; `buildPlan` precomputes `heavyVerify`; e2e probe OK |
| 2026-12-24 | Step 3 tests | `tests/planner/heavy-verify-patterns.test.mjs` — 9 tests pass |
| 2026-12-24 | Step 4 verification | Contract `testCommand` exit 0 (lint + typecheck + 76 tests); JSDoc type fix applied |
