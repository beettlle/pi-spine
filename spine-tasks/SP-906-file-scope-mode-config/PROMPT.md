# Task: SP-906 — Config: `lanes.fileScopeMode` (strict | advisory)

**Created:** 2026-12-04
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** A wrong default or silent fallback would change File Scope enforcement for every repo. `strict` must stay the default.
**Score:** 3/8 — Blast radius: 2, Pattern novelty: 0, Security: 0, Reversibility: 1

## Mission

Partial #399 — Add `lanes.fileScopeMode` with values `"strict"` (default, current behavior) and `"advisory"`. This packet adds the config key, its validation, and one shared resolver only. No engine, parser, or prompt behavior changes. SP-907, SP-908, and SP-909 read the resolver.

## Dependencies

- **None**

## Context to Read First

- GitHub #399 — acceptance criteria: default `strict`; invalid values fail closed
- `src/config/defaults.mjs` — `LANES_DEFAULTS`
- `src/config/spine-config-schema.mjs` — existing `lanes.*` validation; follow the pattern used for `laneCommitKeepPaths` and `outOfScopeMergeAllowList`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/config/file-scope-mode.mjs`
- `src/config/defaults.mjs`
- `src/config/spine-config-schema.mjs`
- `tests/config/file-scope-mode.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/config/file-scope-mode.test.mjs` |
| fileScopeMustChange | `src/config/file-scope-mode.mjs`, `tests/config/file-scope-mode.test.mjs` |
| artifactsMustExist | `src/config/file-scope-mode.mjs`, `tests/config/file-scope-mode.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Read `LANES_DEFAULTS` in `src/config/defaults.mjs`
- [ ] Read the `lanes` validation in `src/config/spine-config-schema.mjs`
- [ ] Confirm `fileScopeMode` does not already exist under `src/`

### Step 1: Shared resolver and default

- [ ] Create `src/config/file-scope-mode.mjs` exporting `FILE_SCOPE_MODES = ["strict", "advisory"]` and `resolveFileScopeMode(config)`
- [ ] `resolveFileScopeMode` returns `"strict"` when `lanes.fileScopeMode` is absent and throws on any other value
- [ ] Add `fileScopeMode: "strict"` to `LANES_DEFAULTS` in `src/config/defaults.mjs`

### Step 2: Schema validation and tests

- [ ] Validate `lanes.fileScopeMode` in `src/config/spine-config-schema.mjs`; reject unknown values with a path-specific error
- [ ] Create `tests/config/file-scope-mode.test.mjs`: absent → `strict`; `"advisory"` accepted; `"Advisory"`, `""`, and `123` rejected

### Step 3: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None for this packet (config docs land in SP-909)

**Check If Affected:**
- None

## Completion Criteria

- [ ] `resolveFileScopeMode` exported and covered by tests
- [ ] `lanes.fileScopeMode` defaults to `strict`; invalid values fail closed
- [ ] Lint, typecheck, and Contract `testCommand` pass

## Git Commit Convention

- `feat(SP-906): complete Step N — description`
- `test(SP-906): description`

## Do NOT

- Change strict-mode behavior anywhere
- Read `fileScopeMode` in parser, analyzer, engine, or prompt code (later packets do that)
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
