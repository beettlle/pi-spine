# SP-980: Planner Review Level 2 caps — Status

**Current Step:** .DONE
**Status:** ✅ All steps complete
**Last Updated:** 2026-12-26
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `partitionReadySets` and `buildPlan` (upstream); record callers and risk in STATUS
- [x] `rg -l 'chunkReason' tests/ src/` — list consumers; new reason strings must not break them

---

### Step 1: Config and enforcement
**Status:** ✅ Complete

- [x] The two keys validate as specified, with a `suggestedCommand` on each error; unset is valid
- [x] Caps split violating ready-sets in every `waves.mode`; no task crosses source waves; critical-path order kept; each policy chunk records its `policy:*` `chunkReason`

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] `tests/planner/policy-caps.test.mjs`: (a) three L2 tasks + `maxReviewLevel2: 1` → three waves with `policy:reviewLevel2`; (b) `reviewLevel2MaxPartners: 1`; (c) no caps → plan deep-equals the uncapped baseline; (d) schema rejections; (e) human output prints the policy reason
- [x] Run Contract `testCommand` — exit 0

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus impact `partitionReadySets` upstream (depth 3): risk LOW, epistemic exact. Depth1: `buildPlan` (src/planner/index.mjs); depth2: `startBatch` (src/batch/engine.mjs), `buildSequencePlan` (src/batch/sequence-plan.mjs), `runPreflightPlanCheck` (src/config/preflight/integrate-plan.mjs); depth3: `runSpineSequence` (src/cli/sequence.mjs), `runBatchPreflight` (src/config/spine-preflight-lib.mjs). All consumption flows through `buildPlan`, so shared enforcement in `buildPlan` covers `spine plan` and `batch start --wave`. | recorded | GitNexus CLI vs indexed main repo (this worktree not indexed; index 49 commits behind main — planner symbol layout matches this lane) |
| GitNexus impact `buildPlan` upstream: risk LOW, epistemic exact. Same caller set plus depth3 `runDetachedStartPreflight`/`runSequence`. `engine.mjs`/`sequence-plan.mjs` are consume-only → no edits needed (consistent with deny-list). | recorded | GitNexus CLI |
| `chunkReason` consumers (6 files): tests/planner/critical-path-priority.test.mjs, plan-output-weights.test.mjs, format-plan.test.mjs, ready-set-overlap-packing.test.mjs, src/planner/format-plan.mjs, src/planner/waves.mjs. All assert exact legacy strings (`count`/`weight`/`overlap`/null) or print the string verbatim; new `policy:*` reasons only appear when caps are configured → no consumer breaks. | recorded | rg |
| `formatPlanHuman` already prints `split: <chunkReason>` verbatim → `policy:*` reasons print readably with no format-plan.mjs change needed. | recorded | src/planner/format-plan.mjs L85 |
| `spine settings set` validates paths against `SETTINGS_FIELDS` (src/config/settings-fields.mjs); unknown paths fail with "Unknown setting path". Schema `suggestedCommand`s reference `spine settings set waves.maxReviewLevel2/…`, so both fields must be registered there or the repair hints are broken. Advisory-scope edit (not deny-listed). | accepted, advisory scope | src/config/settings-fields.mjs, src/cli/settings-set.mjs |
| Policy design: policy caps split as a pre-pass into order-preserving, policy-conformant groups; each group then packs through the existing count/weight/overlap machinery (mode as configured), so policy composes with existing packing without bypassing it. Without caps (or when the ready-set already satisfies them) the existing code path stays byte-identical. | recorded | src/planner/waves.mjs |
| Implementation notes: `buildReviewLevel2PolicyCaps` (exported for SP-993 reuse) builds `policyCaps: Array<{ reason, fits(chunkTaskIds, taskId, tasksById) }>`; `splitIntoPolicyGroups` pre-splits; `packOrderedSlice` is the shared packer factored out of the old inline branch (same code, so plain paths stay byte-identical — verified by the 48 pre-existing planner tests passing unchanged). A group's final chunk inherits the group's `policy:*` closure reason; the last group records `null`. Smoke-verified: warn/split/fail all split 3 L2 tasks under `maxReviewLevel2: 1`; `reviewLevel2MaxPartners: 1` yields `[p,a]|[b,c]`; policy+count compose (`['count','policy:reviewLevel2Partners',null]`); `fail` mode does not throw for policy-only violations (no count/weight oversize). | recorded | src/planner/waves.mjs, src/planner/index.mjs |
| `waves.maxReviewLevel2`/`waves.reviewLevel2MaxPartners` validate in `validateWavesConfig` (positive / non-negative integer, unset + null valid, `spine settings set …` hints). Fields registered in `src/config/settings-fields.mjs` (min 1 / min 0) so the hints execute — advisory-scope edit, not deny-listed. | recorded | src/config/spine-config-schema.mjs, src/config/settings-fields.mjs |
| `buildPlan` passes `maxReviewLevel2`/`reviewLevel2MaxPartners` from `config.waves ?? null`; deny-listed consumers (`engine.mjs`, `sequence-plan.mjs`) need no changes. | recorded | src/planner/index.mjs |
| REVISE (final-20261226T211814): the advisory `settings-fields.mjs` registration broke `tests/config/settings-fields.test.mjs` `EXPECTED_PATHS` deep-equal, failing `npm run coverage:check`. Fixed by adding both paths to `EXPECTED_PATHS` (alphabetical) plus per-field validation tests (min 1 / min 0, max 64, string coercion, integer/float/negative/over-max rejections). 28/28 in that file; Contract testCommand exit 0 re-run. | resolved | tests/config/settings-fields.test.mjs |
| Coverage-suite failures inside a worker session are environmental: `detectNestedWorkerContext` (src/batch/batch-guards.mjs) blocks every `startBatch`-based test while `SPINE_IS_WORKER=1` (60 failures, e.g. `nested_batch_spawn_blocked` vs expected outcomes). Re-ran `env -u SPINE_IS_WORKER npm run coverage:check` in the foreground: exit 0, 3990/3990 pass, line coverage 92.09% ≥ 77%. | resolved | scripts/run-coverage.mjs, src/batch/batch-guards.mjs |
| Contract `testCommand` run in foreground: lint ✓, typecheck ✓, scoped tests 55/55 pass, exit 0 (`npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot …policy-caps …ready-set-chunking …ready-set-weight-packing …ready-set-overlap-packing …plan-output-weights …format-plan …integration`). One lint fix during the run (unused destructured `generatedAt` renamed to `_generatedAt`). | verified | tests/planner/policy-caps.test.mjs (16 tests) |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-26 | Step 0 preflight: GitNexus impact (`partitionReadySets`, `buildPlan`) + `rg chunkReason` consumer audit | risk LOW both; recorded in Discoveries |
| 2026-12-26 | Step 1: schema validation, `policyCaps` enforcement in `partitionReadySets`, `buildPlan` plumbing, settings fields | smoke-verified; committed 64a9e153 |
| 2026-12-26 | Step 2: `tests/planner/policy-caps.test.mjs` (16 tests) + Contract `testCommand` | lint ✓ typecheck ✓ 55/55 pass exit 0 |
| 2026-12-26 | Step 3: `.DONE` created; all completion criteria met | delivered |
| 2026-12-26 | REVISE round: engine final review flagged settings-fields regression; fixed `tests/config/settings-fields.test.mjs` (EXPECTED_PATHS + 2 validation tests), re-ran Contract testCommand (exit 0) and `env -u SPINE_IS_WORKER npm run coverage:check` (exit 0, 3990/3990, 92.09% ≥ 77%); re-created `.DONE` | resolved |
