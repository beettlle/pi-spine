# Task: SP-963 — init next-steps output

**Created:** 2026-12-18
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** After init writes about 10 files, it prints only "Next: spine doctor". Preflight's git-clean check then fails until those files are committed, and nothing tells the user. Output-only change.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Closes #446 — End `spine init` with a numbered next-steps block that gets a new user to a green preflight:

1. Review `docs/constitution.md` and `.spine/spine-config.json` `testing.*`.
2. Commit the scaffold with `git add .spine <tasksRoot> docs/constitution.md .gitignore [scripts/...]` and `git commit -m "chore: spine init"`, listing only the paths init actually created or updated.
3. Run `spine doctor`.
4. Author the first task with the `create-spine-tasks` skill.
5. Run `spine preflight`.

When `.cursor/` exists, add `spine rules install`. Print any `result.hints` (unknown testing commands, not a git repo) as warnings before the steps. Dry-run prints the same block prefixed "would". Keep the logic in a pure formatter so it is testable.

## Dependencies

- **Task:** SP-955 (`formatInitResult` in `src/init/output.mjs`)
- **Task:** SP-957 (`spine rules install` exists to be suggested)

## Context to Read First

- `src/init/output.mjs` — `formatInitResult`, `cmdInit`
- `src/init/scaffold.mjs` — `runInit` result shape (`actions`, `tasksRoot`, `hints` if present)
- `tests/init/init-module-split.test.mjs` — existing output snapshot from SP-955

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/init/output.mjs`
- `tests/init/init-output.test.mjs`
- `tests/init/init-module-split.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/init/init-output.test.mjs tests/init/init-module-split.test.mjs tests/spine-init.test.mjs` |
| fileScopeMustChange | `src/init/output.mjs`, `tests/init/init-output.test.mjs` |
| fileScopeMustNotChange | `src/init/scaffold.mjs`, `src/init/detect-project.mjs` |
| artifactsMustExist | `tests/init/init-output.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Confirm `formatInitResult` exists and what `runInit` returns (`hints` may not exist yet if SP-962 has not landed; treat as optional)

### Step 1: Next-steps block

- [ ] `formatInitResult(result, { cursorDir })` appends hints and the numbered steps from the Mission
- [ ] The `git add` path list is derived from `create`/`update`/`overwrite` actions (deduped to top-level paths; `.spine/` collapsed)
- [ ] `cmdInit` passes `cursorDir = fs.existsSync('.cursor')`; no other behavior changes
- [ ] Skip-only re-runs (nothing created) print "nothing to commit" instead of a `git add` line

### Step 2: Tests

- [ ] `tests/init/init-output.test.mjs`: greenfield result lists commit + doctor + preflight in order; hints rendered; `.cursor` adds rules install; dry-run wording; skip-only result
- [ ] Update `tests/init/init-module-split.test.mjs` snapshot for the new trailing block

### Step 3: Testing & Verification

- [ ] Run lint and typecheck
- [ ] Run Contract `testCommand` — exit 0

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (SP-966 owns onboarding docs)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Init output tells users to commit before doctor/preflight
- [ ] Hints shown as warnings
- [ ] Scoped tests green

## Git Commit Convention

- `fix(SP-963): complete Step N — description`

## Do NOT

- Run git commands or commit on the user's behalf
- Change which files init writes
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
