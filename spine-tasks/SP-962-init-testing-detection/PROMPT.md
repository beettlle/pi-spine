# Task: SP-962 — init testing-command detection

**Created:** 2026-12-18
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** `spine init` writes `npm run typecheck` / `npm test` / `npm run coverage:check` into every repo, including Flutter, Python, Go, Swift, Rust, and npm repos without those scripts. Gate evidence then fails with confusing errors.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Closes #445 — Make greenfield `spine init` pick testing commands that match the project:

- **npm:** For `package.json`, use only scripts that exist (`typecheck` or `build` → `testing.build`, `test` → `testing.test`, `coverage:check` or `test:coverage` → `testing.testWithCoverage`).
- **Flutter:** `pubspec.yaml` → `flutter analyze` / `flutter test`.
- **Python:** `pyproject.toml` → `pytest`.
- **Go:** `go.mod` → `go vet ./...` / `go test ./...`.
- **Rust:** `Cargo.toml` → `cargo check` / `cargo test`.
- **Swift:** `Package.swift` → `swift build` / `swift test`.
- **Unknown project or missing script:** Leave the field empty and add a hint to `result.hints` naming `spine settings set testing.test "<cmd>"`.

Every detected command must pass `parseEvidenceCommandChain`. The `baseBranch`, Flutter-hook, and `TP-` prefix fixes are SP-969.

## Dependencies

- **Task:** SP-958 (serial on `src/init/scaffold.mjs` and `tests/spine-init.test.mjs`)

## Context to Read First

- `src/init/scaffold.mjs` — `buildSpineConfig`, `applySpineInitDefaults`, `runInit` result
- `src/config/spine-config-load.mjs` — whether empty `testing.*` values validate
- `src/batch/evidence-command.mjs` — `parseEvidenceCommandChain` allowlist
- `tests/spine-init.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/init/detect-project.mjs`
- `src/init/scaffold.mjs`
- `tests/init/detect-project.test.mjs`
- `tests/spine-init.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/init/detect-project.test.mjs tests/spine-init.test.mjs tests/spine-init-preset.test.mjs tests/cli/spine-init-rules.test.mjs` |
| fileScopeMustChange | `src/init/detect-project.mjs`, `src/init/scaffold.mjs`, `tests/init/detect-project.test.mjs` |
| fileScopeMustNotChange | `src/init/output.mjs`, `src/batch/evidence-command.mjs`, `templates/spine-config.json`, `.spine/spine-config.json` |
| artifactsMustExist | `src/init/detect-project.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `buildSpineConfig` and `applySpineInitDefaults` (upstream); record risk (migrate-from-taskplane may share them)
- [ ] Confirm whether empty `testing.build/test/testWithCoverage` pass `validateSpineConfig` and how gates behave when empty; record in STATUS. If empty is rejected, stop and add a Blocker instead of inventing a placeholder command

### Step 1: Detection module

- [ ] `src/init/detect-project.mjs` exports `detectProject(projectRoot)` → `{ kind, testing: { build, test, testWithCoverage }, hints[] }`
- [ ] Reads marker files only (no command execution); `package.json` parse errors fall back to unknown with a hint
- [ ] Every returned command passes `parseEvidenceCommandChain`

### Step 2: Wire into init

- [ ] `buildSpineConfig` uses `detectProject` for `testing.*` instead of fixed constants; keep exported `SPINE_INIT_*` constants for compat
- [ ] `runInit` result exposes `hints` (create the array if absent; append if SP-969 already added it)
- [ ] Update init tests that assumed fixed npm commands; `tests/init/detect-project.test.mjs` covers each ecosystem, npm with partial scripts, and unknown project

### Step 3: Testing & Verification

- [ ] Run lint and typecheck
- [ ] Run Contract `testCommand` — exit 0
- [ ] `rg -l 'SPINE_INIT_BUILD_COMMAND|SPINE_INIT_TEST_COMMAND' tests/` — every hit in the Contract command or noted for post-integrate `release:check`

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md (SP-966 documents the behavior)
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (SP-966 owns onboarding docs)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Init writes ecosystem-appropriate testing commands or leaves them empty with a hint
- [ ] Scoped tests green

## Git Commit Convention

- `fix(SP-962): complete Step N — description`
- `test(SP-962): description`

## Do NOT

- Change `baseBranch`, the Flutter hook copy, or `legacyTaskIdPrefixes` — SP-969 owns them
- Change init console output (`src/init/output.mjs`, SP-963)
- Change the evidence-command allowlist or `spine migrate-from-taskplane`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
