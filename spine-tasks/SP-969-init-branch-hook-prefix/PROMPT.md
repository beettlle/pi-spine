# Task: SP-969 — init baseBranch, Flutter hook, and TP- prefix

**Created:** 2026-12-18
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** `spine init` hardcodes `baseBranch: "main"`, always copies `scripts/spine-worktree-setup-flutter.sh`, and adds the Taskplane-only `contract.legacyTaskIdPrefixes: ["TP-"]` to greenfield configs. Repos on `master`/`develop`, non-Flutter repos, and new spine projects all get wrong defaults.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Closes #452 — Fix three greenfield init defaults and warn outside git.

- **`baseBranch`:** Detect it from `git symbolic-ref --short refs/remotes/origin/HEAD` (strip `origin/`), then the current branch, then `main`.
- **Flutter hook:** Copy the hook only when `pubspec.yaml` exists.
- **`TP-` prefix:** Drop `legacyTaskIdPrefixes: ["TP-"]` from greenfield config, but keep it when `--tasks-root taskplane-tasks` or `--preset taskplane-compat` is used.
- **Not a git repo:** Add a hint to `result.hints`; init still succeeds. Create the array if absent, or append if SP-962 already added it.

Testing-command detection is SP-962.

## Dependencies

- **Task:** SP-958 (serial on `src/init/scaffold.mjs` and `tests/spine-init.test.mjs`)

## Context to Read First

- `src/init/scaffold.mjs` — `buildSpineConfig`, Flutter hook copy call, `runInit` result
- `src/config/worktree-setup-hook.mjs` — `copyFlutterWorktreeSetupHookTemplate`
- `src/config/defaults.mjs` — `CONTRACT_DEFAULTS` (check whether `applyConfigDefaults` re-adds `legacyTaskIdPrefixes`)
- `templates/spine-config.json`
- `tests/spine-init.test.mjs`, `tests/spine-init-preset.test.mjs`, `tests/init/worktree-setup-hook-template.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/init/detect-git.mjs`
- `src/init/scaffold.mjs`
- `templates/spine-config.json`
- `tests/init/detect-git.test.mjs`
- `tests/spine-init.test.mjs`
- `tests/spine-init-preset.test.mjs`
- `tests/init/worktree-setup-hook-template.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/init/detect-git.test.mjs tests/spine-init.test.mjs tests/spine-init-preset.test.mjs tests/init/worktree-setup-hook-template.test.mjs tests/cli/spine-init-rules.test.mjs tests/config/spine-init-gitignore.test.mjs` |
| fileScopeMustChange | `src/init/detect-git.mjs`, `src/init/scaffold.mjs`, `tests/init/detect-git.test.mjs` |
| fileScopeMustNotChange | `src/init/output.mjs`, `src/init/detect-project.mjs`, `src/config/defaults.mjs`, `.spine/spine-config.json` |
| artifactsMustExist | `src/init/detect-git.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `buildSpineConfig` and `copyFlutterWorktreeSetupHookTemplate` (upstream); record risk
- [ ] Record where `legacyTaskIdPrefixes: ["TP-"]` comes from (template, `CONTRACT_DEFAULTS`, or both). If removing it requires changing `CONTRACT_DEFAULTS`, stop and add a Blocker (out of scope)

### Step 1: Git detection module

- [ ] `src/init/detect-git.mjs` exports `detectBaseBranch(projectRoot)` → `{ branch, source, isGitRepo }`
- [ ] Git calls use `execFileSync` with argv arrays, a timeout, and stdio ignored; failures fall back without throwing

### Step 2: Wire into init

- [ ] `buildSpineConfig` sets `baseBranch` from `detectBaseBranch`
- [ ] Flutter hook copied only when `pubspec.yaml` exists
- [ ] Greenfield config has no `TP-` legacy prefix; Taskplane tasks root/preset keeps `["TP-"]`
- [ ] Not-a-git-repo hint added to `result.hints`

### Step 3: Tests

- [ ] `tests/init/detect-git.test.mjs`: origin HEAD, current branch, fallback, non-git dir
- [ ] Update init/preset/hook tests that assumed `main`, an always-copied hook, or `TP-` prefixes

### Step 4: Testing & Verification

- [ ] Run lint and typecheck
- [ ] Run Contract `testCommand` — exit 0
- [ ] `rg -l 'spine-worktree-setup-flutter|legacyTaskIdPrefixes|baseBranch' tests/` — every hit in the Contract command or noted for post-integrate `release:check`

### Step 5: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md (SP-966 documents the behavior)
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (SP-966 owns onboarding docs)

**Check If Affected:**
- `docs/adoption/flutter-worktree-guide.md` — note in Discoveries if it says init always copies the hook

## Completion Criteria

- [ ] `baseBranch` detected from git with safe fallback
- [ ] Flutter hook only for Flutter repos; no `TP-` prefix for greenfield
- [ ] Scoped tests green

## Git Commit Convention

- `fix(SP-969): complete Step N — description`
- `test(SP-969): description`

## Do NOT

- Change testing-command detection (`src/init/detect-project.mjs`, SP-962)
- Change init console output (`src/init/output.mjs`, SP-963)
- Change `CONTRACT_DEFAULTS` or `spine migrate-from-taskplane` behavior
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
