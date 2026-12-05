# Task: SP-921 — Parallel wave failure strategies

**Created:** 2026-12-05
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Wrong default would change every wave from all-or-nothing semantics; strategies must be opt-in with `all-or-nothing` remaining the default.
**Score:** 4/8 — Blast radius: 2, Pattern novelty: 2, Security: 0, Reversibility: 0

## Mission

Closes #124 — Add named strategies for dependency-wave **failure** semantics (distinct from epic #402 ready-set **size** chunking): `all-or-nothing` (current default), `best-effort`, `first-success`, and `quorum` (configurable threshold, default 50%). Configure globally and/or per wave via spine config (e.g. `waveStrategy` / equivalent schema). Opt-in only — existing behavior unchanged unless configured. Reference: Babysitter `parallelStrategies.ts` (~127 lines).

## Dependencies

- **None** (semantically independent of #402 chunking; avoid shared `src/config/*` / template File Scope so this can parallel SP-915)

## Context to Read First

- GitHub #124 — strategy table and config sketch
- GitHub #124 comment + #402 body — **do not merge** with ready-set chunking
- Current wave completion / mixed-outcome merge paths (`src/batch/engine.mjs`, `src/batch/sequence-waves.mjs`, related lane result aggregation)
- Babysitter parallelStrategies reference if available locally; otherwise implement from issue table

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/wave-strategies.mjs`
- `src/batch/engine.mjs`
- `src/batch/sequence-waves.mjs`
- `tests/batch/wave-strategies.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/wave-strategies.test.mjs` |
| fileScopeMustChange | `src/batch/wave-strategies.mjs`, `tests/batch/wave-strategies.test.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/config/**`, `templates/**`, `src/tasks/analyze/**` |
| artifactsMustExist | `src/batch/wave-strategies.mjs`, `tests/batch/wave-strategies.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Map where a wave’s succeed/fail decision is made today (all-or-nothing / mixed-outcome)
- [ ] Confirm no existing `waveStrategy` config key; plan schema + default `all-or-nothing`

### Step 1: Strategy module + config resolver

- [ ] Implement `src/batch/wave-strategies.mjs` with `all-or-nothing`, `best-effort`, `first-success`, `quorum` (default threshold 50%)
- [ ] Export `resolveWaveStrategy(config)` (read `waveStrategy` / nested equivalent from loaded config); invalid values fail closed; default `all-or-nothing`
- [ ] Do **not** edit `src/config/**` or `templates/**` in this packet (keeps File Scope disjoint from SP-916/SP-919); document the config key shape in STATUS Discoveries for a follow-up schema packet if doctor must enumerate it

### Step 2: Wire wave completion

- [ ] Apply configured strategy when aggregating wave task outcomes (do not change planner chunking)
- [ ] Log/journal non-successful tasks under `best-effort` / `quorum` for later attention
- [ ] Unit tests for each strategy including quorum boundary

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
- None required in this packet (operator docs optional under Check If Affected)

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — wave failure / mixed-outcome section if strategy names should appear

## Completion Criteria

- [ ] Four strategies implemented; default `all-or-nothing` preserves current behavior
- [ ] Config opt-in with fail-closed validation
- [ ] Tests cover each strategy including quorum threshold
- [ ] Lint, typecheck, and Contract `testCommand` pass

## Git Commit Convention

- `feat(SP-921): complete Step N — description`
- `test(SP-921): description`

## Do NOT

- Implement ready-set chunking, plan UX, automation caps, weight packing, or analyze guidance (#402 children — SP-916–SP-920)
- Change default wave failure semantics without explicit config
- Soften FR-BATCH-10 / succeed-subset mid-wave integrate as a substitute for these strategies unless the issue table requires it (prefer the four named strategies only)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
