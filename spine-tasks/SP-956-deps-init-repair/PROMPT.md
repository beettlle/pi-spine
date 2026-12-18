# Task: SP-956 — spine deps init and repair

**Created:** 2026-12-18
**Size:** M
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** New write path for `{tasksRoot}/dependencies.json`. A bad repair could silently drop real dependency edges, so repair must preview by default and never invent edges.
**Score:** 4/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 2

## Mission

Give users a working command when `dependencies.json` is missing or malformed. Add `spine deps init` (write `{ "version": 1, "tasks": {} }` when the file is absent) and `spine deps repair` (normalize an existing file to v1). Repair converts the legacy `{ "edges": [{ "from", "to" }] }` shape (`from` depends on `to`), wraps a bare top-level map in `{ version, tasks }`, adds every discovered task folder missing a key with its PROMPT `## Dependencies` (or `[]`), and drops keys with no task folder. Repair prints a diff and writes only with `--write`.

## Dependencies

- **None**

## Context to Read First

- `src/cli/deps.mjs` — `buildDepsReport`, `depsToEdges`
- `bin/spine-deps.mjs` — CLI wrapper; `bin/spine.mjs` `case "deps"` and help text
- `src/tasks/packet/merge-deps.mjs` — `loadDependenciesJson`, `mergeDeps`, PROMPT dependency parsing
- `src/tasks/packet/discover.mjs` — `discoverTasks`, `TASK_ID_RE`, `compareTaskIds`
- `src/config/preflight/discovery.mjs` — `checkDependenciesJson` (repaired output must pass it)
- `tests/cli/spine-deps.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/tasks/packet/deps-file.mjs`
- `src/cli/deps.mjs`
- `bin/spine-deps.mjs`
- `bin/spine.mjs`
- `tests/cli/spine-deps.test.mjs`
- `tests/tasks/deps-file.test.mjs`
- `docs/QUICK-REFERENCE.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/cli/spine-deps.test.mjs tests/tasks/deps-file.test.mjs tests/spine-preflight.test.mjs` |
| fileScopeMustChange | `src/tasks/packet/deps-file.mjs`, `bin/spine-deps.mjs`, `tests/tasks/deps-file.test.mjs`, `docs/QUICK-REFERENCE.md` |
| fileScopeMustNotChange | `src/config/preflight/discovery.mjs`, `src/config/spine-init-constants.mjs` |
| artifactsMustExist | `src/tasks/packet/deps-file.mjs`, `tests/tasks/deps-file.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `loadDependenciesJson` and `runSpineDeps` (upstream); record risk
- [ ] Confirm `spine deps` today only reads (no subcommands) and how `bin/spine.mjs` passes argv

### Step 1: Pure deps-file module

- [ ] `src/tasks/packet/deps-file.mjs` exports `DEPENDENCIES_SCHEMA_VERSION = 1`, `emptyDependenciesFile()`, `detectDependenciesShape(raw)` (`v1` | `edges` | `bare-map` | `invalid`), and `repairDependencies({ raw, discoveredTasks })` returning `{ next, changes[] }`
- [ ] Edges conversion: `{ from: A, to: B }` → `tasks[A]` includes `B`; dedupe and sort with `compareTaskIds`
- [ ] Missing keys filled from PROMPT `## Dependencies` via existing parsing helpers; unknown IDs dropped and reported in `changes`
- [ ] Never adds an edge absent from the input file or the PROMPT

### Step 2: CLI subcommands

- [ ] `spine deps init` writes the empty v1 file when absent; exits 1 with a clear message when present (no `--force` overwrite)
- [ ] `spine deps repair` prints a human diff of `changes` (or `--json`); writes only with `--write`; exit 0 when nothing to change
- [ ] Existing `spine deps [scope] [--json]` report behavior unchanged; help text in `bin/spine.mjs` lists the subcommands

### Step 3: Tests

- [ ] `tests/tasks/deps-file.test.mjs`: edges → v1, bare map → v1, v1 no-op, unknown ID dropped, missing task filled from PROMPT, invalid JSON shape reported
- [ ] `tests/cli/spine-deps.test.mjs`: init creates the file; init refuses an existing file; repair without `--write` leaves the file untouched; repaired file passes `checkDependenciesJson`

### Step 4: Testing & Verification

- [ ] Run lint and typecheck
- [ ] Run Contract `testCommand` — exit 0

### Step 5: Documentation & Delivery

- [ ] `docs/QUICK-REFERENCE.md` lists `spine deps init` and `spine deps repair [--write]`
- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/QUICK-REFERENCE.md`

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — SP-966 owns onboarding docs; note gaps in Discoveries

## Completion Criteria

- [ ] `spine deps init` and `spine deps repair` exist and are covered by tests
- [ ] Repaired output always passes `checkDependenciesJson`
- [ ] Repair is preview-only unless `--write`

## Git Commit Convention

- `feat(SP-956): complete Step N — description`
- `test(SP-956): description`

## Do NOT

- Change `checkDependenciesJson` or preflight suggestions — SP-959 owns that
- Touch init code (`src/config/spine-init-constants.mjs`, `src/init/**`)
- Add dependency edges that are not in the input file or PROMPT `## Dependencies`
- Edit `spine-tasks/dependencies.json` in this repo
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
