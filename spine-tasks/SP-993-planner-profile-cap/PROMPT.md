# Task: SP-993 — Planner per-profile concurrency cap

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Changes how ready-sets split when the cap is set. Default-off: with no cap configured, every existing plan must stay byte-identical.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 2

## Mission

Closes #453 — Add `lanes.maxConcurrentByProfile`, the per-profile cap, on top of the policy-split mechanism SP-980 added.

1. **Config** (validated in `src/config/spine-config-schema.mjs`, unset by default): `lanes.maxConcurrentByProfile` is an object mapping a profile name (`PROMPT_PROFILE_NAME_RE` from `src/tasks/packet/parse-prompt.mjs`) to a positive integer — at most N tasks with that `**Profile:**` per emitted wave. Tasks without a profile are never capped. Invalid names or values fail validation with a `suggestedCommand`.
2. **Enforcement:** add the cap as one more policy predicate in `partitionReadySets` (`src/planner/waves.mjs`), next to SP-980's L2 caps. Same rules: splits in every `waves.mode`, never crosses source waves, keeps critical-path order.
3. **Reason:** `ChunkReason` gains `policy:profile:<name>`; `formatPlanHuman` prints it readably.
4. **Plumbing:** `buildPlan` (`src/planner/index.mjs`) passes the cap from config.

## Dependencies

- **Task:** SP-980 (policy predicate list and `policy:*` reasons in `waves.mjs`)

## Context to Read First

- `src/planner/waves.mjs` — `partitionReadySets` and SP-980's policy predicates
- `src/planner/index.mjs` — `tasksById` (`profile`) and the `partitionReadySets` call
- `src/config/spine-config-schema.mjs` — lanes validation
- `src/tasks/packet/parse-prompt.mjs` — `PROMPT_PROFILE_NAME_RE`
- `tests/planner/policy-caps.test.mjs` — from SP-980

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/planner/waves.mjs`
- `src/planner/index.mjs`
- `src/planner/format-plan.mjs`
- `src/config/spine-config-schema.mjs`
- `tests/planner/policy-caps-profile.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/planner/policy-caps-profile.test.mjs tests/planner/policy-caps.test.mjs tests/planner/ready-set-chunking.test.mjs tests/planner/ready-set-overlap-packing.test.mjs tests/planner/plan-output-weights.test.mjs tests/planner/integration.test.mjs` |
| fileScopeMustChange | `src/planner/waves.mjs`, `src/config/spine-config-schema.mjs`, `tests/planner/policy-caps-profile.test.mjs` |
| fileScopeMustNotChange | `src/batch/engine.mjs`, `src/batch/sequence-plan.mjs` |
| artifactsMustExist | `tests/planner/policy-caps-profile.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `partitionReadySets` (upstream); record risk in STATUS
- [ ] Confirm SP-980's policy predicate shape in `waves.mjs`; record how the profile cap plugs in

### Step 1: Config and enforcement

- [ ] `lanes.maxConcurrentByProfile` validates as specified; unset is valid
- [ ] Cap splits violating ready-sets with `policy:profile:<name>`; unprofiled tasks uncapped

### Step 2: Testing & Verification

- [ ] `tests/planner/policy-caps-profile.test.mjs`: `{ budget: 2 }` with three budget tasks → split with `policy:profile:budget`; unprofiled tasks uncapped; combined with `maxReviewLevel2`; no cap → baseline deep-equal; schema rejections (bad name, zero, non-integer); human output prints the reason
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

- [ ] Per-profile cap configurable, default off, validated
- [ ] Plan output names the profile cap for each split it causes
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-993): complete Step N — description`
- `test(SP-993): description`

## Do NOT

- Change behavior when no cap is configured
- Cap tasks that have no `**Profile:**`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
