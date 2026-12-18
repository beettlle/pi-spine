# Task: SP-962 — init project-aware defaults

**Created:** 2026-12-18
**Size:** M
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** `spine init` writes the same npm-only config into every repo. It sets `npm run typecheck` / `npm test` / `npm run coverage:check` even for Flutter, Python, Go, Swift, Rust, or npm repos without those scripts. It hardcodes `baseBranch: "main"`, always copies a Flutter worktree hook, and adds the Taskplane-only `contract.legacyTaskIdPrefixes: ["TP-"]`. Each wrong default surfaces later as a confusing gate or preflight failure.
**Score:** 4/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Make greenfield `spine init` detect the project and write matching defaults.

- **Testing commands:** For `package.json`, use only scripts that exist (`typecheck` or `build` → `testing.build`, `test` → `testing.test`, `coverage:check` or `test:coverage` → `testing.testWithCoverage`). For `pubspec.yaml`, use `flutter analyze` and `flutter test`. For `pyproject.toml`, use `pytest`. For `go.mod`, use `go vet ./...` and `go test ./...`. For `Cargo.toml`, use `cargo check` and `cargo test`. For `Package.swift`, use `swift build` and `swift test`. When the project is unknown or a script is missing, leave the field empty and print a hint naming `spine settings set testing.test "<cmd>"`.
- **`baseBranch`:** Read it from `git symbolic-ref --short refs/remotes/origin/HEAD` (strip `origin/`), then the current branch, then `main`.
- **Flutter hook:** Copy `scripts/spine-worktree-setup-flutter.sh` only when `pubspec.yaml` exists.
- **Legacy prefixes:** Drop `legacyTaskIdPrefixes: ["TP-"]` from greenfield config. Keep it when `--tasks-root taskplane-tasks` or `--preset taskplane-compat` is used.
- **No git repo:** Add a warning action when the project is not inside a git repo; init still succeeds.

Every detected command must pass the gate-evidence executor validation (`parseEvidenceCommandChain`).

## Dependencies

- **Task:** SP-958 (serial on `src/init/scaffold.mjs` and `tests/spine-init.test.mjs`)

## Context to Read First

- `src/init/scaffold.mjs` — `buildSpineConfig`, `applySpineInitDefaults`, Flutter hook copy call
- `src/config/worktree-setup-hook.mjs` — `copyFlutterWorktreeSetupHookTemplate`
- `src/config/defaults.mjs` — `CONTRACT_DEFAULTS` (check whether `legacyTaskIdPrefixes` is re-added by `applyConfigDefaults`)
- `src/config/spine-config-load.mjs` — whether empty `testing.*` values validate
- `src/batch/evidence-command.mjs` — `parseEvidenceCommandChain` allowlist
- `templates/spine-config.json`
- `tests/spine-init.test.mjs`, `tests/spine-init-preset.test.mjs`, `tests/init/worktree-setup-hook-template.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/init/detect-project.mjs`
- `src/init/scaffold.mjs`
- `templates/spine-config.json`
- `tests/init/detect-project.test.mjs`
- `tests/spine-init.test.mjs`
- `tests/spine-init-preset.test.mjs`
- `tests/init/worktree-setup-hook-template.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/init/detect-project.test.mjs tests/spine-init.test.mjs tests/spine-init-preset.test.mjs tests/init/worktree-setup-hook-template.test.mjs tests/cli/spine-init-rules.test.mjs tests/config/spine-init-gitignore.test.mjs` |
| fileScopeMustChange | `src/init/detect-project.mjs`, `src/init/scaffold.mjs`, `tests/init/detect-project.test.mjs` |
| fileScopeMustNotChange | `src/init/output.mjs`, `src/batch/evidence-command.mjs`, `.spine/spine-config.json` |
| artifactsMustExist | `src/init/detect-project.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `buildSpineConfig` and `applySpineInitDefaults` (upstream); record risk (migrate-from-taskplane may share them)
- [ ] Confirm whether empty `testing.build/test/testWithCoverage` pass `validateSpineConfig` and how gates behave when empty; record in STATUS. If empty is rejected, stop and add a Blocker instead of inventing a placeholder command

### Step 1: Detection module

- [ ] `src/init/detect-project.mjs` exports `detectProject(projectRoot)` → `{ kind, testing: { build, test, testWithCoverage }, hints[] }` and `detectBaseBranch(projectRoot)` → `{ branch, source, isGitRepo }`
- [ ] Git calls use `execFileSync` with argv arrays and a timeout; failures fall back without throwing
- [ ] Every returned command passes `parseEvidenceCommandChain`

### Step 2: Wire into init

- [ ] `buildSpineConfig` uses detection for `testing.*` and `baseBranch` instead of the fixed constants; keep exported `SPINE_INIT_*` constants for compat
- [ ] Flutter hook copied only when `pubspec.yaml` exists
- [ ] Greenfield config has no `legacyTaskIdPrefixes` containing `TP-` (template and/or defaults); Taskplane tasks root/preset keeps `["TP-"]`
- [ ] Not-a-git-repo and unknown-project hints are returned in the init result (`result.hints`) for SP-963 to print

### Step 3: Tests

- [ ] `tests/init/detect-project.test.mjs`: one temp fixture per ecosystem; npm with partial scripts; unknown project; baseBranch from origin HEAD, from current branch, and fallback; non-git dir
- [ ] Update init tests that assumed fixed npm commands, an always-copied hook, or `TP-` prefixes

### Step 4: Testing & Verification

- [ ] Run lint and typecheck
- [ ] Run Contract `testCommand` — exit 0
- [ ] `rg -l 'SPINE_INIT_BUILD_COMMAND|spine-worktree-setup-flutter|legacyTaskIdPrefixes' tests/` — every hit in the Contract command or noted for post-integrate `release:check`

### Step 5: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md (SP-966 documents the behavior)
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (SP-966 owns onboarding docs)

**Check If Affected:**
- `docs/adoption/flutter-worktree-guide.md` — note in Discoveries if it says init always copies the hook

## Completion Criteria

- [ ] Init writes ecosystem-appropriate testing commands or leaves them empty with a hint
- [ ] `baseBranch` detected from git
- [ ] Flutter hook only for Flutter repos; no `TP-` prefix for greenfield
- [ ] Scoped tests green

## Git Commit Convention

- `fix(SP-962): complete Step N — description`
- `test(SP-962): description`

## Do NOT

- Change init console output (`src/init/output.mjs`, SP-963)
- Change the evidence-command allowlist
- Change `spine migrate-from-taskplane` behavior
- Edit this repo's `.spine/spine-config.json`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
