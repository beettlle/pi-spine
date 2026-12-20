# Task: SP-964 — spine init --repair

**Created:** 2026-12-18
**Size:** M
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Today a partially set-up or older project has two choices. It can stay stuck ("already initialized") or run `--force`, which overwrites the config, agent stubs, `CONTEXT.md`, and the constitution, destroying user edits. Repair must never overwrite.
**Score:** 4/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 2

## Mission

Closes #447 — Add `spine init --repair`, an idempotent upgrade path for existing projects.

- **Missing files:** Create any missing scaffold file: agent stubs, rules profile, `{tasksRoot}/CONTEXT.md`, `docs/constitution.md`, and `{tasksRoot}/dependencies.json`. Add missing `.gitignore` entries.
- **Missing config keys:** Add keys missing from `.spine/spine-config.json` using the template plus `applyConfigDefaults`, keeping every existing value. Write the result only if it still passes `validateSpineConfig`.
- **Existing files:** Never overwrite an existing file.
- **Report:** Print each added config key path and each created file. `--repair --dry-run` writes nothing.
- **Fresh projects:** With no existing config, `--repair` behaves like plain init.
- **Already initialized:** That error now suggests `spine init --repair` first and `--force` second.
- **Help text:** States that `--force` overwrites existing files.

## Dependencies

- **Task:** SP-958 (dependencies.json scaffold)
- **Task:** SP-962 (detected testing commands used for new keys)
- **Task:** SP-969 (detected `baseBranch`, conditional Flutter hook, greenfield prefix rules)
- **Task:** SP-963 (output formatter extended here)

## Context to Read First

- `src/init/args.mjs`, `src/init/scaffold.mjs`, `src/init/output.mjs`
- `src/config/merge-defaults.mjs` — `applyConfigDefaults`
- `src/config/spine-config-load.mjs` — `validateSpineConfig`
- `bin/spine.mjs` — Init options help block
- `tests/spine-init.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/init/repair.mjs`
- `src/init/args.mjs`
- `src/init/scaffold.mjs`
- `src/init/output.mjs`
- `bin/spine.mjs`
- `tests/init/init-repair.test.mjs`
- `tests/init/init-output.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/init/init-repair.test.mjs tests/init/init-output.test.mjs tests/spine-init.test.mjs tests/spine-init-preset.test.mjs tests/cli/spine-init-rules.test.mjs` |
| fileScopeMustChange | `src/init/repair.mjs`, `src/init/args.mjs`, `bin/spine.mjs`, `tests/init/init-repair.test.mjs` |
| fileScopeMustNotChange | `src/config/merge-defaults.mjs`, `src/config/spine-config-load.mjs`, `.spine/spine-config.json` |
| artifactsMustExist | `src/init/repair.mjs`, `tests/init/init-repair.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `runInit` and `parseInitArgs` (upstream); record risk
- [ ] Confirm `applyConfigDefaults` mutates in place and which keys it fills

### Step 1: Repair core

- [ ] `src/init/repair.mjs` exports `planConfigRepair(existingConfig, templateConfig)` → `{ next, addedKeys[] }` (deep add-only merge; arrays and existing scalars untouched; `_examples` stripped)
- [ ] `runInitRepair(projectRoot, { dryRun })` creates missing files via existing scaffold helpers with `force: false`, applies the config plan, validates before writing, returns actions + `addedKeys`
- [ ] Invalid existing config (fails `validateSpineConfig` before repair) → error with the validation message; nothing written

### Step 2: Wire flags and output

- [ ] `parseInitArgs` accepts `--repair`; `--repair --force` is rejected with a clear message
- [ ] `runInit` routes to repair; "already initialized" error suggests `spine init --repair`
- [ ] `formatInitResult` prints added config keys and created files for repair results; "already up to date" when nothing changed
- [ ] `bin/spine.mjs` help: `--repair` line; `--force` line says it overwrites existing files

### Step 3: Tests

- [ ] Repair on a v2.30-era config (missing `waves`, `contract.enforceFileScope` stays absent, missing `lanes` keys) adds keys and keeps custom values
- [ ] User-edited `CONTEXT.md`, constitution, agent stub, and `dependencies.json` are byte-identical after repair
- [ ] Missing files recreated; second repair run reports no changes; `--dry-run` writes nothing; `--repair --force` rejected

### Step 4: Testing & Verification

- [ ] Run lint and typecheck
- [ ] Run Contract `testCommand` — exit 0

### Step 5: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md (SP-966 documents `--repair`)
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (SP-966 owns onboarding docs; CLI help updated in `bin/spine.mjs`)

**Check If Affected:**
- `docs/QUICK-REFERENCE.md` — SP-966 owns; note in Discoveries

## Completion Criteria

- [ ] `spine init --repair` is idempotent and never overwrites files or existing config values
- [ ] Already-initialized error points to `--repair`
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-964): complete Step N — description`
- `test(SP-964): description`

## Do NOT

- Change `--force` behavior (only its help text)
- Change `applyConfigDefaults` or config validation
- Remove or rewrite existing config keys, even deprecated ones
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
