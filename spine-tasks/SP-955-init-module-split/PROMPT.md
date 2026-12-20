# Task: SP-955 — init module split

**Created:** 2026-12-18
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** `src/config/spine-init-constants.mjs` (~450 LOC, `@ts-nocheck`) is imported by init, doctor, resume, migrate, and contract code. Five follow-up onboarding tasks edit init; without a split they serialize on one file and push it past the 500-LOC module cap.
**Score:** 3/8 — Blast radius: 2, Pattern novelty: 0, Security: 0, Reversibility: 1

## Mission

Closes #438 — Behavior-preserving refactor: move init logic out of `src/config/spine-init-constants.mjs` into a new `src/init/` folder with focused modules, typed without `@ts-nocheck`. Keep `src/config/spine-init-constants.mjs` as a thin re-export so every existing import keeps working. No output, file, or flag changes.

## Dependencies

- **None**

## Context to Read First

- `src/config/spine-init-constants.mjs` — the whole file
- `bin/spine-init.mjs` — re-export shim
- `tests/arch/ts-nocheck-guard.test.mjs` — new files must not use `@ts-nocheck`
- `tests/arch/import-cycles.test.mjs`
- Importers: `rg -l 'spine-init-constants' src bin tests`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/config/spine-init-constants.mjs`
- `src/init/args.mjs`
- `src/init/templates.mjs`
- `src/init/gitignore.mjs`
- `src/init/scaffold.mjs`
- `src/init/output.mjs`
- `tests/init/init-module-split.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/spine-init.test.mjs tests/spine-init-preset.test.mjs tests/cli/spine-init-rules.test.mjs tests/config/spine-init-gitignore.test.mjs tests/init/worktree-setup-hook-template.test.mjs tests/init/init-module-split.test.mjs tests/arch/ts-nocheck-guard.test.mjs tests/arch/import-cycles.test.mjs tests/doctor/agent-template-drift.test.mjs` |
| fileScopeMustChange | `src/config/spine-init-constants.mjs`, `src/init/scaffold.mjs`, `tests/init/init-module-split.test.mjs` |
| fileScopeMustNotChange | `templates/**`, `bin/spine.mjs` |
| artifactsMustExist | `src/init/args.mjs`, `src/init/templates.mjs`, `src/init/gitignore.mjs`, `src/init/scaffold.mjs`, `src/init/output.mjs` |

## Steps

### Step 0: Preflight

- [ ] Run GitNexus impact on `runInit`, `cmdInit`, `PACKAGE_ROOT`, `TEMPLATE_PATHS` (upstream); record callers and risk in STATUS
- [ ] List every named export of `spine-init-constants.mjs` and every importer

### Step 1: Extract modules

- [ ] `src/init/args.mjs` — `parseInitArgs`, `normalizeTasksRoot`, tasks-root/preset constants
- [ ] `src/init/templates.mjs` — `PACKAGE_ROOT`, `TEMPLATE_PATHS`, `getTemplatePaths`, template loaders, `buildContextMd`, `buildConstitutionMd`
- [ ] `src/init/gitignore.mjs` — `SPINE_GITIGNORE_ENTRIES`, `ensureGitignoreEntries`
- [ ] `src/init/scaffold.mjs` — `buildSpineConfig`, `applySpineInitDefaults`, `writeFileIfAllowed`, `runInitRulesDiscover`, `runInit`
- [ ] `src/init/output.mjs` — `cmdInit` console rendering (split into a pure `formatInitResult(result)` returning lines, plus `cmdInit` that prints and exits)
- [ ] New modules have no `@ts-nocheck`; JSDoc types satisfy `npm run typecheck`

### Step 2: Compat shim

- [ ] `src/config/spine-init-constants.mjs` re-exports every previous export name from `src/init/*` (no logic left)
- [ ] `PACKAGE_ROOT` still resolves to the package root from its new location
- [ ] `tests/init/init-module-split.test.mjs` asserts the shim's export names are a superset of the pre-split list and that `formatInitResult` output matches the previous console lines for a sample result

### Step 3: Testing & Verification

- [ ] Run lint and typecheck
- [ ] Run Contract `testCommand` — exit 0
- [ ] `rg -l 'spine-init-constants|runInit|cmdInit' tests/` — every hit is in the Contract command or noted for post-integrate `release:check`

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- `docs/design/` — only if a design doc names `spine-init-constants.mjs` as the init implementation

## Completion Criteria

- [ ] Init logic lives in `src/init/*.mjs`; shim re-exports all names
- [ ] No behavior change: existing init tests green unchanged
- [ ] No `@ts-nocheck` in new files; typecheck and import-cycle guard green

## Git Commit Convention

- `refactor(SP-955): complete Step N — description`

## Do NOT

- Change init behavior, console text, flags, or written files
- Edit `templates/**` or `bin/spine.mjs`
- Rename symbols with find-and-replace — keep names; only move code
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
