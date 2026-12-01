# Task: SP-900 — Stub-worker early-dispatch + overlap serialize tests

**Created:** 2026-11-30
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Without a regression, tick barriers can return unnoticed and idle-slot waste (#358 dogfood) recurs.
**Score:** 2/8 — Blast radius: 0, Pattern novelty: 1, Security: 0, Reversibility: 0

## Mission

Partial #358 — Add stub-worker regression coverage proving: with `maxParallel: 2` and ≥3 disjoint-scope same-wave VLs, when the short VL finishes, the third VL starts on the freed slot **before** the long peer completes (no tick-barrier wait). Also assert overlapping-scope tasks still serialize on one VL/worktree and never run two overlapping VLs concurrently.

## Dependencies

- **Task:** SP-903
- **Task:** SP-898
- **Task:** SP-899

## Context to Read First

- GitHub #358 acceptance criteria (early-dispatch + overlap)
- `tests/batch/engine-lane-execution.test.mjs` — existing lane fixtures
- `tests/planner/lanes-parallel.test.mjs` — disjoint scope patterns
- `Parent split: SP-897–SP-899 / SP-903 — runtime; this packet = regression proof`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `tests/batch/engine-lane-execution.test.mjs`
- `tests/batch/vl-slot-pool-early-dispatch.test.mjs`
- `tests/planner/lanes-parallel.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/vl-slot-pool-early-dispatch.test.mjs tests/batch/engine-lane-execution.test.mjs` |
| reviewCommand | `bash scripts/spine-stet-contract-run.sh default SP-900` |
| fileScopeMustChange | `tests/batch/vl-slot-pool-early-dispatch.test.mjs` |
| fileScopeMustNotChange | `src/planner/**` |

## Steps

### Step 0: Preflight

- [ ] Inventory stub helpers that can simulate uneven VL durations
- [ ] Confirm SP-903 / SP-898 / SP-899 behaviors to assert (start timestamps / journal order)

### Step 1: Author early-dispatch + overlap tests

- [ ] New focused test file (preferred) or extend engine-lane-execution with clear describe block
- [ ] Case A: maxParallel 2, ≥3 disjoint VLs, short VL frees slot → third starts before long completes
- [ ] Case B: overlapping scopes stay serial; never two overlapping VLs concurrent
- [ ] Prefer deterministic stub timing over real sleeps where possible

### Step 2: Testing & Verification

- [ ] Run Contract `testCommand`
- [ ] Confirm both cases fail on pre-#358 tick-barrier semantics if temporarily reverted (mental check / comment in test)

### Step 3: Documentation & Delivery

- [ ] Discoveries in STATUS
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- None

## Completion Criteria

- [ ] Stub regression covers early-dispatch AC
- [ ] Overlap serialize AC covered
- [ ] Contract green; `.DONE` present

## Git Commit Convention

- `test(SP-900): VL slot-pool early-dispatch regression (#358)`

## Do NOT

- Change production scheduler beyond fixing test harness hooks already present
- Add flaky wall-clock sleeps without a hard upper bound and deterministic alternative
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/`

## Amendments

- None
