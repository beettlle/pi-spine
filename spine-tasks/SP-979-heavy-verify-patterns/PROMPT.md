# Task: SP-979 — Non-JS full-suite commands in packing weight

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Changes plan-time weights, which can change how ready-sets split for existing packets. JS defaults must keep their current weights; user patterns come from config and must be validated so a bad regex fails at config load, not mid-plan.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Closes #471 — `HEAVY_VERIFY_COMMAND_RE` in `src/planner/waves.mjs` only recognizes JavaScript full-suite commands, so `xcodebuild test`, `swift test`, `gradle test`, and similar get no +1 packing weight.

1. **Wider defaults:** extend the default pattern with `xcodebuild (build-)?test`, `swift test`, `gradle test` / `gradlew test` / `connectedCheck`, `go test ./...`, `cargo test`, `pytest`, `flutter test`, `dotnet test`, `mvn test`. Targeted runs stay light: `xcodebuild … -only-testing:` and `go test` of a single package path (not `./...`) do not match.
2. **Config override:** `waves.heavyVerifyPatterns: string[]` — regex sources (case-insensitive), **appended** to the defaults. Validate in `src/config/spine-config-schema.mjs`: must be an array of non-empty strings that compile with `new RegExp(source, "i")`; otherwise a config error with a `suggestedCommand`. Default: unset (defaults only).
3. **Plumbing without a signature break:** `buildPlan` (`src/planner/index.mjs`) builds one matcher from config and stores `heavyVerify: boolean` on each `tasksById` entry. `resolveTaskWeight(task)` uses `task.heavyVerify` when it is a boolean, else falls back to the default regex on `task.testCommand` (keeps existing callers and tests working).

## Dependencies

- **None**

## Context to Read First

- `src/planner/waves.mjs` — `HEAVY_VERIFY_COMMAND_RE`, `resolveTaskWeight` (L16–L31)
- `src/planner/index.mjs` — `tasksById` build (L62–L74)
- `src/config/spine-config-schema.mjs` — waves validation (L80–L130)
- `tests/planner/ready-set-weight-packing.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/planner/waves.mjs`
- `src/planner/index.mjs`
- `src/config/spine-config-schema.mjs`
- `tests/planner/heavy-verify-patterns.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/planner/heavy-verify-patterns.test.mjs tests/planner/ready-set-weight-packing.test.mjs tests/planner/ready-set-overlap-packing.test.mjs tests/planner/overlap-components.test.mjs tests/planner/plan-output-weights.test.mjs tests/config/settings-fields.test.mjs` |
| fileScopeMustChange | `src/planner/waves.mjs`, `src/planner/index.mjs`, `src/config/spine-config-schema.mjs`, `tests/planner/heavy-verify-patterns.test.mjs` |
| fileScopeMustNotChange | `src/batch/engine.mjs`, `src/batch/sequence-plan.mjs` |
| artifactsMustExist | `tests/planner/heavy-verify-patterns.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `resolveTaskWeight` and `buildPlan` (upstream); record risk in STATUS

### Step 1: Default pattern

- [ ] Each listed ecosystem command matches; `-only-testing:` and single-package `go test` stay light; every existing JS match still matches

### Step 2: Config override

- [ ] `waves.heavyVerifyPatterns` validated in the config schema (array of non-empty, compilable strings) with a `suggestedCommand` on error
- [ ] `buildPlan` precomputes `heavyVerify` per task; `resolveTaskWeight` honors it and falls back to the default regex

### Step 3: Tests

- [ ] `tests/planner/heavy-verify-patterns.test.mjs`: positive case per ecosystem, the negative cases above, a custom pattern via `buildPlan` config raising weight, and schema rejection of a non-array, an empty string, and an invalid regex

### Step 4: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0

### Step 5: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (operator docs land in SP-988)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Non-JS full-suite commands add the +1 weight
- [ ] `waves.heavyVerifyPatterns` is validated and appended to the defaults
- [ ] Existing weight tests unchanged and green
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-979): complete Step N — description`
- `test(SP-979): description`

## Do NOT

- Change `TASK_SIZE_WEIGHTS` or the review-level bump
- Change the `resolveTaskWeight(task)` call signature
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
