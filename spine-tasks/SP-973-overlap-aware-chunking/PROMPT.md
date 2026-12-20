# Task: SP-973 — Overlap-aware ready-set chunking

**Created:** 2026-12-19
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Changes how `split` mode chunks a ready-set, which changes the waves `startBatch` and `buildSequencePlan` run. Dependency safety is unchanged because chunks never cross source waves. Only `split` mode with a known `maxParallel` changes; `warn`/`fail` modes and callers omitting `maxParallel` keep today's output.
**Score:** 4/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Refs #436 — In `split` mode, pack each oversized ready-set by overlap components instead of by task order. That way a wave never puts one long serial lane next to idle lanes. `partitionReadySets` accepts an optional `maxParallel`. When it is given and the ready-set is oversized in `split` mode:

1. Build components with `buildOverlapComponents` (SP-972), ordering tasks inside a component by `compareTaskPriority` when `priorityByTask` is present (SP-971).
2. When `maxWeight` is set, cut any component heavier than `laneCap = max(1, floor(maxWeight / maxParallel))` into consecutive segments of weight ≤ `laneCap`. Keep task order; a single overweight task is its own segment. Consecutive chunks run one after another, so a cut component stays serialized.
3. Fill chunks one at a time. Take the remaining segments heaviest first, and add a segment while the chunk has fewer than `maxParallel` segments and stays within `maxTasks` and `maxWeight`. Close the chunk when nothing else fits.
4. Record `chunkReason` on each chunk's `waveMetadata` entry as the cap that closed it: `count`, `weight`, or `overlap` (all `maxParallel` lane slots used). The last chunk of a ready-set, and any unsplit wave, gets `chunkReason: null`.

When `maxParallel` is omitted, behavior is unchanged, apart from `chunkReason` now appearing in metadata. `buildPlan` passes `maxParallel` from `lanes.maxParallel`.

## Dependencies

- **Task:** SP-970 (lane merge in `waves.mjs`)
- **Task:** SP-971 (priority ordering in `waves.mjs` / `index.mjs`)
- **Task:** SP-972 (`buildOverlapComponents`)

## Context to Read First

- `src/planner/waves.mjs` — `partitionReadySets`, `packWeightedReadySet`, `resolveTaskWeight`, `assignLanesToWaves`
- `src/planner/overlap-components.mjs` — `buildOverlapComponents`
- `src/planner/graph.mjs` — `compareTaskPriority`
- `src/planner/index.mjs` — `buildPlan` (`maxParallel` read around L107, `partitionReadySets` call around L112)
- `tests/planner/ready-set-chunking.test.mjs`, `tests/planner/ready-set-weight-packing.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/planner/waves.mjs`
- `src/planner/index.mjs`
- `src/planner/overlap-components.mjs`
- `tests/planner/ready-set-overlap-packing.test.mjs`
- `tests/planner/ready-set-chunking.test.mjs`
- `tests/planner/ready-set-weight-packing.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/planner/ready-set-overlap-packing.test.mjs tests/planner/ready-set-chunking.test.mjs tests/planner/ready-set-weight-packing.test.mjs tests/planner/overlap-components.test.mjs tests/planner/lanes-multi-overlap.test.mjs tests/planner/integration.test.mjs tests/planner/wave-scope.test.mjs` |
| fileScopeMustChange | `src/planner/waves.mjs`, `src/planner/index.mjs`, `tests/planner/ready-set-overlap-packing.test.mjs` |
| fileScopeMustNotChange | `src/batch/engine.mjs`, `src/batch/sequence-plan.mjs`, `src/planner/file-scope.mjs` |
| artifactsMustExist | `tests/planner/ready-set-overlap-packing.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `partitionReadySets` and `buildPlan` (upstream); record callers in STATUS
- [ ] Re-read SP-970/SP-971/SP-972 code as landed on `main`

### Step 1: Component packing

- [ ] Add `maxParallel` (optional) to `partitionReadySets` and implement the segment/fill algorithm from the Mission, with `chunkReason` on every `waveMetadata` entry
- [ ] Keep count-only and sorted-order paths when `maxParallel` is omitted
- [ ] `buildPlan` passes `maxParallel`

### Step 2: Acceptance replay fixture

- [ ] `tests/planner/ready-set-overlap-packing.test.mjs`: ~19 independent tasks shaped like the #436 batch, with overlapping `App/**`, `Features/**`, `Core/Playback/**`, `Core/State/**` globs plus disjoint singles, an S/M mix, and some Review Level 2. Use `maxParallel: 3`, `split`, `maxWeight: 9`. Run `partitionReadySets` then `assignLanesToWaves`, and assert that no wave has an idle lane while another lane carries more than 1.5× the wave's average lane weight, unless that lane is a single segment of one component
- [ ] Assert no two lanes in one tick overlap (reuse `fileScopesOverlap`), every task appears exactly once, and `chunkReason` values are in `count | weight | overlap | null`
- [ ] Determinism: shuffled input yields identical waves

### Step 3: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0
- [ ] If an existing chunking or weight-packing expectation changes, change it only where `maxParallel` is now passed, and log each change with its reason in STATUS Discoveries

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (SP-974 surfaces `chunkReason` in output)

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — note only if it describes `split` packing order

## Completion Criteria

- [ ] Replay fixture satisfies the #436 lane-balance acceptance criterion
- [ ] Unsplit and `maxParallel`-less behavior unchanged
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-973): complete Step N — description`
- `test(SP-973): description`

## Do NOT

- Move tasks across topological source waves
- Add policy caps (`waves.maxReviewLevel2`, `lanes.maxConcurrentByProfile`) — deferred to #453
- Change plan JSON task entries or human output (SP-974)
- Edit engine or sequence code
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)

- 2026-12-20 (batch 20261220T231425-30d6, contract_failed): `src/planner/overlap-components.mjs` moved from `fileScopeMustNotChange` into File Scope for JSDoc/type-annotation fixes only (needed for `npm run typecheck`). Do not change `buildOverlapComponents` behavior.
