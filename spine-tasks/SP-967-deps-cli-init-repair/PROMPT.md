# Task: SP-967 — spine deps init and repair CLI

**Created:** 2026-12-18
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** New write path for `{tasksRoot}/dependencies.json`. Repair must preview by default and write only on explicit `--write`; init must never overwrite.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 2

## Mission

Closes #450 — Give users a working command when `dependencies.json` is missing or malformed. Add `spine deps init`, which writes `emptyDependenciesFile()` when the file is absent and refuses when it exists. Add `spine deps repair`, which prints a diff of `repairDependencies` changes (`--json` for machine output) and writes only with `--write`. Both use the pure module from SP-956. The existing `spine deps [scope] [--json]` report is unchanged.

## Dependencies

- **Task:** SP-956 (`src/tasks/packet/deps-file.mjs` module)

## Context to Read First

- `src/tasks/packet/deps-file.mjs` — `emptyDependenciesFile`, `detectDependenciesShape`, `repairDependencies`
- `src/cli/deps.mjs` — `buildDepsReport`, `depsToEdges`
- `bin/spine-deps.mjs` — CLI wrapper; `bin/spine.mjs` `case "deps"` and help text
- `src/tasks/packet/discover.mjs` — `discoverTasks`
- `src/config/preflight/discovery.mjs` — `checkDependenciesJson`
- `tests/cli/spine-deps.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/cli/deps.mjs`
- `bin/spine-deps.mjs`
- `bin/spine.mjs`
- `tests/cli/spine-deps.test.mjs`
- `docs/QUICK-REFERENCE.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/cli/spine-deps.test.mjs tests/spine-preflight.test.mjs` |
| fileScopeMustChange | `bin/spine-deps.mjs`, `tests/cli/spine-deps.test.mjs`, `docs/QUICK-REFERENCE.md` |
| fileScopeMustNotChange | `src/tasks/packet/deps-file.mjs`, `src/config/preflight/discovery.mjs`, `src/config/spine-init-constants.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `runSpineDeps` (upstream); record risk
- [ ] Confirm how `bin/spine.mjs` passes argv to `runSpineDeps` and that SP-956 landed

### Step 1: Subcommands

- [ ] `spine deps init` writes `emptyDependenciesFile()` + newline under the configured tasks root when absent; exits 1 with a clear message when present (no `--force`)
- [ ] `spine deps repair` loads the file (missing → suggest `spine deps init`), runs `repairDependencies` with discovered tasks, prints a human diff or `--json`; writes only with `--write`; exit 0 when nothing changes
- [ ] Existing report path unchanged; `bin/spine.mjs` help lists `deps init` and `deps repair [--write] [--json]`

### Step 2: Tests

- [ ] `tests/cli/spine-deps.test.mjs`: init creates file; init refuses existing; repair without `--write` leaves the file byte-identical; repair `--write` on an edges file produces a file that passes `checkDependenciesJson`; repair on a valid file reports no changes

### Step 3: Testing & Verification

- [ ] Run lint and typecheck
- [ ] Run Contract `testCommand` — exit 0

### Step 4: Documentation & Delivery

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
- [ ] Repair is preview-only unless `--write`
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-967): complete Step N — description`
- `test(SP-967): description`

## Do NOT

- Change `src/tasks/packet/deps-file.mjs` logic (log a Blocker if it is wrong)
- Change `checkDependenciesJson` or preflight suggestions — SP-959 owns that
- Touch init code (`src/config/spine-init-constants.mjs`, `src/init/**`)
- Edit `spine-tasks/dependencies.json` in this repo
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
