# Task: SP-916 — Planner ready-set chunking + waves.maxTasks

**Created:** 2026-12-05
**Size:** M
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Incorrect chunking could reorder dependents ahead of deps or silently change wave indices for every plan consumer.
**Score:** 4/8 — Blast radius: 2, Pattern novelty: 2, Security: 0, Reversibility: 0

## Mission

Partial #402 / Closes #403 — After topological wave construction, partition oversized ready-sets into ordered chunks using `waves.maxTasks` and `waves.mode` (`warn` | `split` | `fail`) without inventing dependency edges. Persist `sourceWaveIndex` / `chunkIndex` metadata on emitted plan waves. Default template uses `split` with `maxTasks: 4`. This is the epic foundation; plan UX (#404), automation (#405), weight packing (#406), and analyze/skill (#407) land in later packets.

## Dependencies

- **None**

## Context to Read First

- GitHub #403 — acceptance criteria and code pointers
- `src/planner/graph.mjs` — `topoWaves`
- `src/planner/waves.mjs` — `WAVE_SIZE_WARN_THRESHOLD`, `collectWaveSizeWarnings`, `planWaves`
- `src/planner/index.mjs` — `buildPlan`
- `src/batch/sequence-plan.mjs` — release `maxTasksPerWave: 4` fail-closed pattern (reference only; do not change release profile here)
- `src/config/spine-config-schema.mjs`, `templates/spine-config.json`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/planner/waves.mjs`
- `src/planner/index.mjs`
- `src/config/spine-config-schema.mjs`
- `src/config/defaults.mjs`
- `templates/spine-config.json`
- `tests/planner/ready-set-chunking.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/planner/ready-set-chunking.test.mjs tests/planner/wave-size-warn.test.mjs` |
| fileScopeMustChange | `src/planner/waves.mjs`, `tests/planner/ready-set-chunking.test.mjs` |
| fileScopeMustNotChange | `src/batch/sequence-plan.mjs`, `src/batch/diagnosis-task-done.mjs` |
| artifactsMustExist | `tests/planner/ready-set-chunking.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Read `topoWaves` → `buildPlan` → `planWaves` flow
- [ ] Confirm `waves.maxTasks` / `waves.mode` are absent (or stub-only) in schema/defaults/template
- [ ] Note existing `#143` warn-only behavior must remain available as `mode: warn`

### Step 1: Config schema + defaults

- [ ] Add `waves.maxTasks` (default **4**) and `waves.mode` (`warn` | `split` | `fail`) to schema validation and defaults
- [ ] Template `templates/spine-config.json` uses `split` + `maxTasks: 4`
- [ ] Invalid values fail closed with path-specific errors

### Step 2: Partition oversized ready-sets

- [ ] After `topoWaves`, when a ready-set exceeds `maxTasks`: `split` rewrites into ordered chunks; `warn` keeps current warn behavior; `fail` fail-closes like release sequence caps
- [ ] Never chunk across unsatisfied dependencies — only within one topo ready-set
- [ ] Attach `sourceWaveIndex` and `chunkIndex` (and chunk count if useful) on each emitted plan wave

### Step 3: Tests

- [ ] 12 independent pending tasks + `split` + `maxTasks: 4` → 3 waves of ≤4
- [ ] Dependent never appears before its deps
- [ ] Cover `warn` / `split` / `fail` modes

### Step 4: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 5: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None in this packet (adoption/orchestrate docs land in SP-918; skill/analyze in SP-920)

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — plan / wave sizing mentions

## Completion Criteria

- [ ] `waves.mode: split` + `maxTasks: 4` partitions mega ready-sets dep-safely
- [ ] Schema + template defaults land; `warn`/`fail` behaviors covered by tests
- [ ] Lint, typecheck, and Contract `testCommand` pass

## Git Commit Convention

- `feat(SP-916): complete Step N — description`
- `test(SP-916): description`

## Do NOT

- Change `formatPlanHuman` / `--wave` indexing UX (SP-917 / #404)
- Change automation sequence profile or orchestrate skill (SP-918 / #405)
- Add weight-aware packing (SP-919 / #406)
- Implement wave **failure** strategies (#124 / SP-921) — distinct from size chunking
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
