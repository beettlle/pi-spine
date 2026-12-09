# Task: SP-919 — Weight-aware ready-set packing

**Created:** 2026-12-05
**Size:** M
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Bad packing could serialize too aggressively or pack four L tasks into one landable chunk and recreate stall pain.
**Score:** 4/8 — Blast radius: 2, Pattern novelty: 2, Security: 0, Reversibility: 1

## Mission

Partial #402 / Closes #406 — When splitting ready-sets, pack chunks by task weight (size / review / verify cost) so several heavy L or high-review / expensive-`testCommand` tasks do not share one landable chunk under a count-only cap. Add `waves.maxWeight` alongside `waves.maxTasks`. Deterministic packing order for stable tests. Count-only split must still work when weight packing is disabled/unset.

## Dependencies

- **Task:** SP-916 (count-based ready-set chunking must exist)

## Context to Read First

- GitHub #406 — acceptance criteria
- `src/planner/waves.mjs` — chunking from SP-916
- Size parsing helpers (`src/batch/task-stall-budget.mjs` / folder Size metadata)
- `src/doctor/batch-size-guidance.mjs` — if present; else document knobs near schema/template
- `templates/spine-config.json`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/planner/waves.mjs`
- `src/config/spine-config-schema.mjs`
- `src/config/defaults.mjs`
- `templates/spine-config.json`
- `src/doctor/batch-size-guidance.mjs`
- `tests/planner/ready-set-weight-packing.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/planner/ready-set-weight-packing.test.mjs tests/planner/ready-set-chunking.test.mjs` |
| fileScopeMustChange | `tests/planner/ready-set-weight-packing.test.mjs` |
| fileScopeMustNotChange | `src/batch/sequence-plan.mjs`, `src/batch/diagnosis-task-done.mjs` |
| artifactsMustExist | `tests/planner/ready-set-weight-packing.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Read SP-916 chunking entry points in `waves.mjs`
- [ ] Inventory how task Size / review level / testCommand weight signals are available at plan time

### Step 1: Weight model + config

- [ ] Baseline weights S=1, M=2, L=3; optional bumps for high review / heavy verify signals
- [ ] Add `waves.maxWeight` to schema/defaults/template comments or doctor guidance
- [ ] When `maxWeight` unset/disabled, preserve count-only split behavior

### Step 2: Deterministic packing

- [ ] Pack ready-set chunks under both `maxTasks` and `maxWeight` (first-fit / next-fit under both caps)
- [ ] Deterministic order (e.g. sort by task id within the ready-set) for stable unit tests
- [ ] Four L tasks do not land in one chunk under the default weight budget

### Step 3: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None required beyond schema/template/doctor guidance in File Scope

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — wave sizing / maxTasks mentions

## Completion Criteria

- [ ] Four L tasks do not share one chunk under default weight budget
- [ ] Packing deterministic; count-only path still works when weight disabled
- [ ] Config knobs documented (schema + template and/or doctor)
- [ ] Lint, typecheck, and Contract `testCommand` pass

## Git Commit Convention

- `feat(SP-919): complete Step N — description`
- `test(SP-919): description`

## Do NOT

- Invent fake preference-order deps for capacity
- Change sequence/automation profiles (SP-918) or wave failure strategies (SP-921)
- Break SP-916 count-only split when weight packing is off
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- 2026-12-08 — Prelanded File Scope (#105 / SP-373): `src/planner/waves.mjs` already changed on `main` by SP-916 (count-based chunking). Keep it in File Scope for weight-packing edits; redirect `fileScopeMustChange` to the new delivery artifact `tests/planner/ready-set-weight-packing.test.mjs` so contract verify does not rely on a pre-landed path alone.
