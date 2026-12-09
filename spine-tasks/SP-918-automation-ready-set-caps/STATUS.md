# SP-918: Automation sequence uses ready-set caps — Status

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

### Step 1: Automation profile + dry-run
**Status:** ✅ Complete

- [x] Automation profile wired to planner split
- [x] Dry-run one block per chunk
- [x] Release caps unchanged

---

### Step 2: Orchestrate + adoption docs
**Status:** ✅ Complete

- [x] Skill + adoption doc primary mitigation updated

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] `npm run lint` green
- [x] `npm run typecheck` green
- [x] Contract `testCommand` passing
- [x] `npm run coverage:check` green — 91.54% in-scope line coverage (77% threshold)
- [x] All failures fixed

---

### Step 4: Documentation & Delivery
**Status:** 🟡 In Progress

- [ ] Must Update docs modified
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
| SP-916/SP-917 are present: `buildPlan` emits `sourceWaveIndex`, `chunkIndex`, and `chunkCount`; `resolveSequenceWaves` consumes those chunked wave indices. | Reuse planner output; no planner changes needed | `src/planner/index.mjs`, `src/batch/sequence-plan.mjs` |
| `buildSequencePlan` loads config before `buildPlan`; `runSequence` resolves the release profile and applies release-only fail-closed cap validation. Pending currently inherits default `waves.mode: warn`. | Wire split config at sequence plan construction; keep release validator unchanged | `src/batch/sequence-plan.mjs`, `src/batch/sequence-run.mjs` |
| GitNexus was 20 commits behind; refreshed before impact analysis. | Completed | `npx gitnexus analyze --index-only` |
| Contract CLI tests inherit `SPINE_IS_WORKER=1` in a lane, which intentionally blocks the pre-existing real `spine run` alias test. | Run verification with `env -u SPINE_IS_WORKER` to emulate the host CLI; no nested batch spawned | `tests/cli/sequence.test.mjs` |
| The runbook's pending-sequence section was affected by the behavior change but was not in the initial File Scope map. | Updated one paragraph under advisory File Scope to distinguish automation chunking from release fail-closed caps | `docs/adoption/operator-runbook.md` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-05 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-09 | Contract verification | Lint, both typechecks, and 21 targeted tests passed with `env -u SPINE_IS_WORKER` to emulate host CLI subprocesses |
| 2026-12-09 | Coverage verification | 3626/3626 tests passed; in-scope line coverage 91.54% (threshold 77%). Initial worker-inherited run failed 60 nested-spawn tests before environment sanitization |

---

## Blockers

*None*

---

## Notes

Release v2.38.0 — Partial #402 / Closes #405.
