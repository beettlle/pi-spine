# Task: SP-958 — init scaffolds dependencies.json

**Created:** 2026-12-18
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** `spine init` never creates `{tasksRoot}/dependencies.json`, yet preflight requires it and suggests `spine init` to fix it. Re-running init then fails with "already initialized". Fresh projects hit this dead end before their first batch.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 1

## Mission

Closes #441 — Make `spine init` write `{tasksRoot}/dependencies.json` containing `{ "version": 1, "tasks": {} }` when the file is absent. Never overwrite an existing file, even with `--force`, because it holds the user's dependency graph. The action appears in init output and in `--dry-run`.

## Dependencies

- **Task:** SP-955 (init logic moved to `src/init/scaffold.mjs`)
- **Task:** SP-956 (`emptyDependenciesFile()` in `src/tasks/packet/deps-file.mjs`)

## Context to Read First

- `src/init/scaffold.mjs` — `runInit` action list
- `src/config/preflight/discovery.mjs` — `checkDependenciesJson` (written file must pass for an empty tasks root once tasks exist)
- `tests/spine-init.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/init/scaffold.mjs`
- `tests/spine-init.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/spine-init.test.mjs tests/spine-init-preset.test.mjs tests/cli/spine-init-rules.test.mjs` |
| fileScopeMustChange | `src/init/scaffold.mjs`, `tests/spine-init.test.mjs` |
| fileScopeMustNotChange | `src/config/preflight/discovery.mjs`, `src/init/output.mjs` |

## Steps

### Step 0: Preflight

- [ ] Confirm `runInit` creates no `dependencies.json` on current `main`
- [ ] Confirm SP-955 and SP-956 landed (`src/init/scaffold.mjs` and `src/tasks/packet/deps-file.mjs` exist)

### Step 1: Scaffold the file

- [ ] `runInit` writes `${tasksRoot}/dependencies.json` = `{ "version": 1, "tasks": {} }` + trailing newline when absent; reports `create`
- [ ] Existing file → `skip` even with `--force`
- [ ] `--dry-run` lists the action without writing
- [ ] Content comes from `emptyDependenciesFile()` in `src/tasks/packet/deps-file.mjs` (no duplicated literal)

### Step 2: Tests

- [ ] Greenfield init creates the file with the exact v1 shape
- [ ] `--force` re-init keeps a user-edited `dependencies.json` byte-identical
- [ ] `--dry-run` creates nothing; `--tasks-root custom` writes under `custom/`

### Step 3: Testing & Verification

- [ ] Run lint and typecheck
- [ ] Run Contract `testCommand` — exit 0

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (SP-966 updates onboarding docs)

**Check If Affected:**
- `docs/adoption/bootstrap-checklist.md` — note in Discoveries for SP-966

## Completion Criteria

- [ ] Fresh `spine init` produces a valid v1 `dependencies.json`
- [ ] Existing file never overwritten
- [ ] Scoped tests green

## Git Commit Convention

- `fix(SP-958): complete Step N — description`

## Do NOT

- Change preflight checks (SP-959) or init console output (SP-963)
- Overwrite an existing `dependencies.json` under any flag
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
