# Task: SP-956 — deps-file module

**Created:** 2026-12-18
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Pure logic that later writes `{tasksRoot}/dependencies.json` (via SP-967 CLI and SP-958 init). A wrong repair could silently drop real dependency edges, so it must never invent or lose valid edges.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Closes #439 — Add a pure, side-effect-free module for the `dependencies.json` file format. It provides an empty v1 file, shape detection, and a repair function. Repair converts the legacy `{ "edges": [{ "from", "to" }] }` shape (`from` depends on `to`) and wraps a bare top-level map in `{ version, tasks }`. It adds every discovered task missing a key, using its PROMPT `## Dependencies` (or `[]`), and drops keys with no task folder. This task adds no CLI and writes no files. SP-967 wires the commands and SP-958 uses the empty file in init.

## Dependencies

- **None**

## Context to Read First

- `src/tasks/packet/merge-deps.mjs` — `loadDependenciesJson`, `mergeDeps`, PROMPT dependency parsing
- `src/tasks/packet/discover.mjs` — `discoverTasks`, `TASK_ID_RE`, `compareTaskIds`
- `src/config/preflight/discovery.mjs` — `checkDependenciesJson` (repaired output must pass it)
- `spine-tasks/dependencies.json` — real v1 example

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/tasks/packet/deps-file.mjs`
- `tests/tasks/deps-file.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/tasks/deps-file.test.mjs` |
| fileScopeMustChange | `src/tasks/packet/deps-file.mjs`, `tests/tasks/deps-file.test.mjs` |
| fileScopeMustNotChange | `src/config/preflight/discovery.mjs`, `src/tasks/packet/merge-deps.mjs`, `src/cli/deps.mjs` |
| artifactsMustExist | `src/tasks/packet/deps-file.mjs`, `tests/tasks/deps-file.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `loadDependenciesJson` (upstream); record callers (module only reads it, but repair must stay compatible)
- [ ] Confirm which PROMPT dependency parser to reuse (`parsePromptDependencies` or equivalent) and its exports

### Step 1: Module

- [ ] `src/tasks/packet/deps-file.mjs` exports `DEPENDENCIES_SCHEMA_VERSION = 1`, `emptyDependenciesFile()`, `detectDependenciesShape(raw)` (`v1` | `edges` | `bare-map` | `invalid`), and `repairDependencies({ raw, discoveredTasks })` returning `{ next, changes[] }`
- [ ] Edges conversion: `{ from: A, to: B }` → `tasks[A]` includes `B`; dedupe and sort with `compareTaskIds`
- [ ] Missing keys filled from PROMPT `## Dependencies`; unknown IDs dropped and reported in `changes`
- [ ] Never adds an edge absent from the input file or the PROMPT; no filesystem writes; no `@ts-nocheck`

### Step 2: Tests

- [ ] `tests/tasks/deps-file.test.mjs`: edges → v1, bare map → v1, v1 no-op (`changes` empty), unknown ID dropped, missing task filled from PROMPT, invalid shape reported
- [ ] Every repaired `next` passes the same rules as `checkDependenciesJson` (version 1, `tasks` object, IDs match `TASK_ID_RE`)

### Step 3: Testing & Verification

- [ ] Run lint and typecheck
- [ ] Run Contract `testCommand` — exit 0

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (SP-967 documents the CLI)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Pure module exports the four functions/constants with JSDoc types
- [ ] Repair never invents edges and always yields a valid v1 file
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-956): complete Step N — description`
- `test(SP-956): description`

## Do NOT

- Add CLI commands or edit `src/cli/deps.mjs`, `bin/**` — SP-967 owns them
- Change `checkDependenciesJson`, `loadDependenciesJson`, or init code
- Write to disk from this module
- Edit `spine-tasks/dependencies.json` in this repo
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
