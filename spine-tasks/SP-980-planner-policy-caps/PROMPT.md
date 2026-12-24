# Task: SP-980 — Planner Review Level 2 caps

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Changes how ready-sets split when the new caps are set. Default-off: with no cap configured, every existing plan must stay byte-identical (waves, lanes, `chunkReason`).
**Score:** 4/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 2

## Mission

Partial #453 — Add two opt-in, default-off packer caps for Review Level 2 tasks and name them in plan output. The per-profile cap is SP-993, which reuses the policy-split mechanism built here.

1. **Config** (validated in `src/config/spine-config-schema.mjs`, unset by default):
   - `waves.maxReviewLevel2`: positive integer — at most N tasks with Review Level ≥ 2 per emitted wave.
   - `waves.reviewLevel2MaxPartners`: non-negative integer — a wave holding any L2 task has at most N other tasks.
2. **Enforcement** in `partitionReadySets` (`src/planner/waves.mjs`): when either cap is set, a ready-set that violates it is split into more chunks **regardless of `waves.mode`** (the caps are explicit opt-in policy). Chunking never moves a task across source waves, keeps critical-path order (`priorityByTask`), and composes with the existing count/weight/overlap packing. Structure the check as a small list of policy predicates (for example `policyCaps: Array<{ reason, fits(chunk, taskId) }>`) so SP-993 adds the profile cap as one more entry. Because `spine plan` and `spine batch start --wave` both call `buildPlan`, enforcement is identical in both.
3. **Reason:** extend `ChunkReason` with `policy:reviewLevel2` and `policy:reviewLevel2Partners`. `formatPlanHuman` (`src/planner/format-plan.mjs`) already prints `split: <reason>`; make sure the policy reasons print readably.
4. **Plumbing:** `buildPlan` (`src/planner/index.mjs`) passes the caps from config into `partitionReadySets`.

## Dependencies

- **None**

## Context to Read First

- `src/planner/waves.mjs` — `partitionReadySets`, `packWeightedReadySet`, `packOverlapAwareReadySet`, `ChunkReason`
- `src/planner/index.mjs` — `partitionReadySets` call (L111–L124)
- `src/planner/format-plan.mjs` — per-wave summary line (`split:`)
- `src/config/spine-config-schema.mjs` — waves validation
- `tests/planner/ready-set-chunking.test.mjs`, `tests/planner/plan-output-weights.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/planner/waves.mjs`
- `src/planner/index.mjs`
- `src/planner/format-plan.mjs`
- `src/config/spine-config-schema.mjs`
- `tests/planner/policy-caps.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/planner/policy-caps.test.mjs tests/planner/ready-set-chunking.test.mjs tests/planner/ready-set-weight-packing.test.mjs tests/planner/ready-set-overlap-packing.test.mjs tests/planner/plan-output-weights.test.mjs tests/planner/format-plan.test.mjs tests/planner/integration.test.mjs` |
| fileScopeMustChange | `src/planner/waves.mjs`, `src/planner/index.mjs`, `src/config/spine-config-schema.mjs`, `tests/planner/policy-caps.test.mjs` |
| fileScopeMustNotChange | `src/batch/engine.mjs`, `src/batch/sequence-plan.mjs` |
| artifactsMustExist | `tests/planner/policy-caps.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `partitionReadySets` and `buildPlan` (upstream); record callers and risk in STATUS
- [ ] `rg -l 'chunkReason' tests/ src/` — list consumers; new reason strings must not break them

### Step 1: Config and enforcement

- [ ] The two keys validate as specified, with a `suggestedCommand` on each error; unset is valid
- [ ] Caps split violating ready-sets in every `waves.mode`; no task crosses source waves; critical-path order kept; each policy chunk records its `policy:*` `chunkReason`

### Step 2: Testing & Verification

- [ ] `tests/planner/policy-caps.test.mjs`: (a) three L2 tasks + `maxReviewLevel2: 1` → three waves with `policy:reviewLevel2`; (b) `reviewLevel2MaxPartners: 1`; (c) no caps → plan deep-equals the uncapped baseline; (d) schema rejections; (e) human output prints the policy reason
- [ ] Run Contract `testCommand` — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (operator docs land in SP-988)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Both L2 caps configurable, default off, validated in the config schema
- [ ] Enforced identically in `spine plan` and `batch start --wave` (shared `buildPlan`)
- [ ] Plan output names the policy cap for each policy-caused split
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-980): complete Step N — description`
- `test(SP-980): description`

## Do NOT

- Change behavior when no cap is configured
- Add `lanes.maxConcurrentByProfile` (SP-993)
- Add saved plans or active-batch exclusion (#454 / #455)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
