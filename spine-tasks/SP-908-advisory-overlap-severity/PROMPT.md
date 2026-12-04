# Task: SP-908 — Advisory overlap severity in the analyzer

**Created:** 2026-12-04
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Downgrading overlap findings in strict mode would hide real parallel File Scope collisions. Only `advisory` changes.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 1

## Mission

Partial #399 — In `lanes.fileScopeMode: "advisory"`, `analyzeTasksScope` reports `parallel_file_scope_overlap` as `warning` instead of `blocking`. The code and message stay the same. Overlap packing in `src/planner/waves.mjs` and `src/batch/engine-lanes/vl-slot-dispatch.mjs` is unchanged, so overlapping File Scope hints still serialize when `maxParallel > 1`. Strict mode output must not change.

## Dependencies

- **Task:** SP-906 (`resolveFileScopeMode` must exist)

## Context to Read First

- GitHub #399 — advisory overlap acceptance criteria
- `src/config/file-scope-mode.mjs` (SP-906)
- `src/tasks/analyze/index.mjs` — `collectParallelFileScopeOverlapFindings` (around L75) and `analyzeTasksScope({ projectRoot, scope })` (around L339)
- `bin/spine-tasks.mjs` — the single caller of `analyzeTasksScope` (around L347). Do not edit it; the mode loads from `projectRoot` inside the analyzer

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/tasks/analyze/index.mjs`
- `tests/tasks/file-scope-advisory-overlap.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/tasks/file-scope-advisory-overlap.test.mjs tests/tasks/analyze-cli.test.mjs` |
| fileScopeMustChange | `src/tasks/analyze/index.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/batch/**` |
| artifactsMustExist | `tests/tasks/file-scope-advisory-overlap.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Read `collectParallelFileScopeOverlapFindings` and `analyzeTasksScope`
- [ ] Read how other `src/tasks` modules load config from `projectRoot`; reuse that loader
- [ ] `rg -l 'parallel_file_scope_overlap' tests/` and list the hits

### Step 1: Mode-aware severity

- [ ] `collectParallelFileScopeOverlapFindings(waves, tasksById, { fileScopeMode })` with default `strict`
- [ ] `analyzeTasksScope` resolves the mode with `resolveFileScopeMode` from the loaded config and passes it through
- [ ] In `advisory`, the finding uses `severity: 'warning'`; `code`, `message`, `taskIds`, and `paths` stay the same
- [ ] In `strict`, output is identical to today

### Step 2: Tests

- [ ] Create `tests/tasks/file-scope-advisory-overlap.test.mjs`: strict overlap → `blocking`; advisory overlap → `warning` with the same code and paths; advisory with no overlap → no finding
- [ ] `tests/tasks/analyze-cli.test.mjs` stays green

### Step 3: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (docs land in SP-914)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Advisory overlap is a warning; strict is unchanged; tests prove both
- [ ] Planner and dispatch code unchanged
- [ ] Lint and Contract `testCommand` pass

## Git Commit Convention

- `feat(SP-908): complete Step N — description`
- `test(SP-908): description`

## Do NOT

- Change `src/planner/**`, `src/batch/**`, or `vl-slot-dispatch.mjs`
- Change strict-mode output
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
