# Task: SP-917 — Plan output + --wave indexing for chunked ready-sets

**Created:** 2026-12-05
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Unstable or opaque wave indices would force operators back to hand-picked task ID lists and break orchestrate `--wave` consumers.
**Score:** 3/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Partial #402 / Closes #404 — Expose planner-chunked ready-sets as normal sequential wave indices (0..N-1) in human and JSON plan output. Print clear “chunked from ready-set W” lines when a wave was produced by splitting. Ensure `filterPlanToWave` / `resolveWaveTaskIds` / `spine batch start --wave` / `--through-wave` operate on post-chunk indices so automation needs no manual ID lists for mega ready-set capacity.

## Dependencies

- **Task:** SP-916 (planner ready-set chunking + wave metadata must exist)

## Context to Read First

- GitHub #404 — acceptance criteria
- `src/planner/format-plan.mjs` — `formatPlanHuman`
- `src/planner/wave-scope.mjs` — `filterPlanToWave`, `resolveWaveTaskIds`
- `tests/planner/format-plan.test.mjs`, `tests/planner/wave-scope.test.mjs`, `tests/batch/batch-start-wave.test.mjs`
- SP-916 PROMPT — chunk metadata fields to surface

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/planner/format-plan.mjs`
- `src/planner/wave-scope.mjs`
- `bin/spine-batch.mjs`
- `tests/planner/format-plan.test.mjs`
- `tests/planner/wave-scope.test.mjs`
- `tests/batch/batch-start-wave.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/planner/format-plan.test.mjs tests/planner/wave-scope.test.mjs tests/batch/batch-start-wave.test.mjs` |
| fileScopeMustChange | `src/planner/format-plan.mjs`, `src/planner/wave-scope.mjs` |
| fileScopeMustNotChange | `src/batch/sequence-plan.mjs`, `skills/**` |
| artifactsMustExist | `src/planner/format-plan.mjs` |

## Steps

### Step 0: Preflight

- [ ] Confirm SP-916 chunk metadata shape on plan waves
- [ ] Read current human/JSON plan formatting and `--wave` filter paths

### Step 1: Plan UX for chunks

- [ ] Human plan and `--json` list chunked waves as sequential indices 0..N-1
- [ ] Print “chunked from ready-set W” (or equivalent) when a wave came from a split
- [ ] Keep `waveSizeWarnings` when `waves.mode` is `warn`

### Step 2: Wave scope + batch start

- [ ] `filterPlanToWave` / `resolveWaveTaskIds` / batch start `--wave` / `--through-wave` use post-chunk indices
- [ ] Tests cover format-plan + wave-scope against a split plan fixture; batch start selects only that chunk’s task IDs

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
- None (orchestrate/adoption narrative is SP-918)

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — `--wave` examples if wording assumes pre-chunk indices

## Completion Criteria

- [ ] Chunked waves addressable via existing `--wave N` with stable indices + chunk metadata
- [ ] Tests cover format-plan, wave-scope, and batch-start-wave against a split fixture
- [ ] Lint, typecheck, and Contract `testCommand` pass

## Git Commit Convention

- `feat(SP-917): complete Step N — description`
- `test(SP-917): description`

## Do NOT

- Re-implement chunking algorithms (owned by SP-916)
- Change automation sequence profile or orchestrate skill prose (SP-918)
- Implement weight packing (SP-919) or wave failure strategies (SP-921)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
