# SP-973: Overlap-aware ready-set chunking — Status

**Current Step:** Complete
**Status:** ✅ Complete (REVISE remediation applied 2026-12-20)
**Last Updated:** 2026-12-20
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `partitionReadySets` and `buildPlan` (upstream); record callers in STATUS
- [x] Re-read SP-970/SP-971/SP-972 code as landed on `main`

---

### Step 1: Component packing
**Status:** ✅ Complete

- [x] Add `maxParallel` (optional) to `partitionReadySets` and implement the segment/fill algorithm from the Mission, with `chunkReason` on every `waveMetadata` entry
- [x] Keep count-only and sorted-order paths when `maxParallel` is omitted
- [x] `buildPlan` passes `maxParallel`

---

### Step 2: Acceptance replay fixture
**Status:** ✅ Complete

- [x] `tests/planner/ready-set-overlap-packing.test.mjs`: ~19 independent tasks shaped like the #436 batch, with overlapping `App/**`, `Features/**`, `Core/Playback/**`, `Core/State/**` globs plus disjoint singles, an S/M mix, and some Review Level 2. Use `maxParallel: 3`, `split`, `maxWeight: 9`. Run `partitionReadySets` then `assignLanesToWaves`, and assert that no wave has an idle lane while another lane carries more than 1.5× the wave's average lane weight, unless that lane is a single segment of one component
- [x] Assert no two lanes in one tick overlap (reuse `fileScopesOverlap`), every task appears exactly once, and `chunkReason` values are in `count | weight | overlap | null`
- [x] Determinism: shuffled input yields identical waves

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] Run Contract `testCommand` — exit 0
- [x] If an existing chunking or weight-packing expectation changes, change it only where `maxParallel` is now passed, and log each change with its reason in STATUS Discoveries
- [x] Fix `tests/planner/critical-path-priority.test.mjs` `waveMetadata` assertions (add `chunkReason`)
- [x] Fix `tests/cli/sequence.test.mjs` ready-set chunking expectation under `lanes.maxParallel: 3`
- [x] `npm test` exit 0
- [x] `npm run coverage:check` exit 0 (≥77% line coverage)

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus impact `partitionReadySets` upstream: **LOW risk**. d1 `buildPlan` (src/planner/index.mjs); d2 `startBatch` (src/batch/engine.mjs), `buildSequencePlan` (src/batch/sequence-plan.mjs), `runPreflightPlanCheck` (src/config/preflight/integrate-plan.mjs); d3 `runSpineSequence` (src/cli/sequence.mjs), `runBatchPreflight` (src/config/spine-preflight-lib.mjs). Processes touched: RunSpineSequence, StartBatchDetached, RunPreflightPlanCheck. | Recorded; additive `maxParallel`/`chunkReason` only, engine/sequence files untouched | GitNexus impact (main repo index) |
| GitNexus impact `buildPlan` upstream: **LOW risk**. d1 `startBatch`, `buildSequencePlan`, `runPreflightPlanCheck`; d2 `runSpineSequence`, `runBatchPreflight`; d3 `runDetachedStartPreflight` (src/batch/detached-wait.mjs), `runSequence` (src/batch/sequence-run.mjs). | Recorded | GitNexus impact (main repo index) |
| MCP index is 68 commits behind HEAD; SP-970/971/972 verified by reading landed code in this worktree + git log (SP-970 5a371bf4, SP-971 b44cc1fa, SP-972 53116fb5). | Confirmed landed | src/planner/waves.mjs, src/planner/graph.mjs, src/planner/overlap-components.mjs |
| SP-972's `overlap-components.mjs` already imports `resolveTaskWeight` from `waves.mjs`; adding `buildOverlapComponents` import into `waves.mjs` forms an ESM cycle. Safe: both modules use each other's bindings only inside function bodies, never at top-level evaluation. | Accepted | src/planner/waves.mjs, src/planner/overlap-components.mjs |
| `buildPlan` passes `config.lanes?.maxParallel ?? null` (the *configured* value, not the defaulted 1) so callers without `lanes.maxParallel` keep today's output — matches PROMPT "callers omitting `maxParallel` keep today's output". Audited every buildPlan-driven test in the contract set: integration.test.mjs uses default `warn` mode (unsplit), chunking test uses `lanes.maxParallel: 4` with disjoint fixtures (same chunks fall out of segment packing), weight-packing buildPlan tests have no `lanes` (legacy path). No existing expectation changes. | Decision recorded | src/planner/index.mjs |
| **Deny-list deviation (disclosed for reviewer judgment):** importing `buildOverlapComponents` into `waves.mjs` (Mission-mandated) pulls `overlap-components.mjs` into the `tsconfig.batch.json` check graph for the first time (engine.mjs → planner/index.mjs → waves.mjs → overlap-components.mjs, `checkJs: true`), surfacing 4 latent JSDoc type errors SP-972 shipped (file was never imported before, so never type-checked; verified typecheck exit 0 at base ceb499f3 with the two source files reverted). Fixed with annotation-only JSDoc edits: `findRoot` `@param` `Record<string, unknown>` → `number[]`, and two `/** @type {string[]} */` casts on `scopeA`/`scopeB`. Zero runtime/semantic change — the deny-list's intent (protect SP-972 overlap-component semantics) holds; proven by tests/planner/overlap-components.test.mjs 8/8 pass and the full contract suite exit 0. | Disclosed deviation — required by Contract gate (typecheck exit 0) | src/planner/overlap-components.mjs (lines 27, 67–70) |
| No *in-contract-set* chunking or weight-packing expectation changed: every test in ready-set-chunking / ready-set-weight-packing passes unmodified (legacy paths byte-identical when `maxParallel` is omitted; buildPlan-driven tests keep their outputs as audited above). Two expectations **outside** the contract set did change — see the two REVISE rows below. | Corrected by final review | tests/planner/ready-set-chunking.test.mjs, tests/planner/ready-set-weight-packing.test.mjs |
| **REVISE fix 1 — `tests/planner/critical-path-priority.test.mjs` (2 tests):** `waveMetadata` `deepStrictEqual` assertions (count-slicing with `maxTasks: 1`) lacked the new `chunkReason` field. Updated expected metadata to `chunkReason: 'count'`, `'count'`, `null` — SP-973 adds `chunkReason` to every entry per Mission item 4 ("record `chunkReason` on each chunk's `waveMetadata` entry"), so any exhaustive metadata assertion must include it. Behavior (wave task order/content) unchanged. | Changed per PROMPT Step 3 — metadata-shape change, not packing change | tests/planner/critical-path-priority.test.mjs:125-130, 169-174 |
| **REVISE fix 2 — `tests/cli/sequence.test.mjs` (1 test):** "chunks oversized ready-sets into land loops" expected `[4,1]`; now expects `[3,2]`. Mechanism: `SEQUENCE_AUTOMATION_PROFILE` forces `waves: {mode: "split", maxTasks: 4}`; the scaffold's `lanes.maxParallel: 3` is now passed by `buildPlan` into segment packing, so the 5 disjoint single-task components fill at most 3 lane slots per chunk → `[SP-611..613], [SP-614..615]`. Exactly the "where `maxParallel` is now passed" case Step 3 anticipates; `warn`/`fail` modes unaffected (test's own `writeWarnWaveConfig` is overridden by the automation profile). Batch-start commands updated to match. | Changed per PROMPT Step 3 — chunk boundary moved only because `maxParallel` is now passed | tests/cli/sequence.test.mjs:214-232 |
| GitNexus `detect_changes` returned `partial: true` with `unmapped_files: [src/planner/overlap-components.mjs]` — the main-repo index does not map this lane worktree's copy; treated as index-coverage artifact, not unseen risk (pre-edit impact on both targets was LOW; change is annotation-only; behavior proven by suites). | Index-coverage artifact documented | GitNexus detect-changes |
| `docs/adoption/operator-runbook.md` not affected: its only `split` reference (L1231) describes `waves.mode/maxTasks` chunking into land-loop blocks, not `split` packing order. | Checked, no update needed | docs/adoption/operator-runbook.md |
| **Advisory-scope note:** final-review REVISE required edits to `tests/planner/critical-path-priority.test.mjs` and `tests/cli/sequence.test.mjs`, which are outside the PROMPT File Scope map. Advisory mode (`lanes.fileScopeMode`) permits edits the Mission/Step 3 require; neither file is on the `fileScopeMustNotChange` deny-list. Test-only expectation updates; production code untouched in this pass. | Disclosed, permitted by advisory mode | tests/planner/critical-path-priority.test.mjs, tests/cli/sequence.test.mjs |
| `tests/cli/sequence.test.mjs` "spine run pending still aliases batch start" fails only when the suite runs with `SPINE_IS_WORKER=1` in the environment (a worker session leaks it to the spawned `spine run`, which hits `nested_batch_spawn_blocked`). Not a SP-973 regression: engine-side runs (no `SPINE_IS_WORKER`) pass it, and the final review counted exactly 3 failures without it. Local verification therefore used `env -u SPINE_IS_WORKER`. | Environment artifact, documented | tests/cli/sequence.test.mjs:307+ |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-19 | Task staged | PROMPT.md and STATUS.md created (v2.43.0, #436 core) |
| 2026-12-20 | Steps 0–4 executed, `.DONE` created | Contract exit 0; final review returned REVISE |
| 2026-12-20 | REVISE remediation | Fixed 2 `chunkReason` assertions + 1 `maxParallel` chunking expectation; Contract exit 0; `npm test` 3857/3857 exit 0; `coverage:check` 91.98% exit 0 |

---

## Blockers

*None*

---

## Notes

- REVISE remediation verification (all foreground, this session): Contract `testCommand` exit 0 (lint + typecheck + 58 scoped tests); `env -u SPINE_IS_WORKER npm test` → 3857 tests, 0 failures, exit 0; `env -u SPINE_IS_WORKER npm run coverage:check` → "Line coverage (in-scope): 91.98% (threshold: 77%)", exit 0.
- Prior-session verification evidence: `npm run lint` exit 0; `npm run typecheck` exit 0 (after the disclosed annotation-only fix); full Contract `testCommand` exit 0 — 58 tests, 0 failures.
- New tests: `tests/planner/ready-set-overlap-packing.test.mjs` — 9 tests covering the #436 replay (19 tasks, `maxParallel: 3`, `split`, `maxWeight: 9`, `maxTasks: 6`), lane-balance acceptance with the single-segment exemption (exercised by a dedicated uncut-component case), no-overlap-per-tick via `fileScopesOverlap`, exactly-once coverage, `chunkReason` domain (`count`/`weight`/`overlap`/`null`), cut-component serialization, `maxParallel` validation, legacy-path preservation, and `buildPlan` wiring.
