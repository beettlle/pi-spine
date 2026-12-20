# Task: SP-974 — Richer plan output (weights, profile, split reason)

**Created:** 2026-12-19
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Additive fields on `spine plan --json` and extra human-output lines. External tools parse the JSON, so existing fields must keep their names and shapes.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 1

## Mission

Refs #436 — Make `spine plan` show why waves look the way they do, so external tools no longer need to re-parse `PROMPT.md`.

- **Task entries:** In `buildPlan` (`src/planner/index.mjs`), keep `profile: prompt.profile ?? null` on `tasksById`. Add `size`, `reviewLevel`, `profile`, and `weight` (`resolveTaskWeight`) to each `plan.tasks` entry.
- **Wave entries:** Add `weight` (the sum of task weights), `reviewLevel2Count`, and `profileCounts` (a `{ [profile]: n }` map that omits null profiles). Keep the `chunkReason` that SP-973 added to metadata.
- **Human output:** In `formatPlanHuman` (`src/planner/format-plan.mjs`), show each task's weight next to its ID. Under each wave header, add one summary line: `weight W · L2 n · profiles a=2,b=1 · split: <reason>`. Omit the `split:` part when `chunkReason` is null, and omit `profiles` when the map is empty.

## Dependencies

- **Task:** SP-973 (`chunkReason` in `waveMetadata`, `index.mjs` edits)

## Context to Read First

- `src/planner/index.mjs` — `tasksById` build (around L62–72), returned `tasks` map (around L142–151), `emittedWaves`
- `src/planner/format-plan.mjs` — `formatPlanHuman`
- `src/planner/waves.mjs` — `resolveTaskWeight`
- `tests/planner/format-plan.test.mjs`, `tests/planner/integration.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/planner/index.mjs`
- `src/planner/format-plan.mjs`
- `tests/planner/plan-output-weights.test.mjs`
- `tests/planner/format-plan.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/planner/plan-output-weights.test.mjs tests/planner/format-plan.test.mjs tests/planner/integration.test.mjs tests/planner/wave-scope.test.mjs tests/planner/plan-matrix.test.mjs` |
| fileScopeMustChange | `src/planner/index.mjs`, `src/planner/format-plan.mjs`, `tests/planner/plan-output-weights.test.mjs` |
| fileScopeMustNotChange | `src/planner/waves.mjs`, `src/batch/engine.mjs`, `src/batch/sequence-plan.mjs` |
| artifactsMustExist | `tests/planner/plan-output-weights.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `buildPlan` and `formatPlanHuman` (upstream); record JSON consumers in STATUS
- [ ] `rg` for consumers of `plan.tasks[...]` / `plan.waves[...]` fields to confirm additive-only

### Step 1: JSON fields

- [ ] Task entries gain `size`, `reviewLevel`, `profile`, `weight`; wave entries gain `weight`, `reviewLevel2Count`, `profileCounts`; existing fields unchanged

### Step 2: Human output and tests

- [ ] `formatPlanHuman` prints per-task weight and the per-wave summary line described in the Mission
- [ ] `tests/planner/plan-output-weights.test.mjs`: fixture with S/M, L2, two profiles and a `split` ready-set → assert JSON fields, wave sums, and `chunkReason`; assert human lines for split and unsplit waves
- [ ] Update `tests/planner/format-plan.test.mjs` expectations only for the new lines

### Step 3: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- `docs/QUICK-REFERENCE.md` — only if it documents `spine plan --json` fields

## Completion Criteria

- [ ] `spine plan --json` exposes size, review level, profile and weight per task, and the split reason per wave
- [ ] Human output shows weights and split reasons
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-974): complete Step N — description`
- `test(SP-974): description`

## Do NOT

- Rename or remove existing JSON fields
- Change packing or lane logic in `waves.mjs`
- Add `plan --save` or active-batch exclusion (deferred to #454 / #455)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
