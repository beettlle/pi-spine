# Task: SP-907 — Advisory File Scope: parse, size, rule match, salvage

**Created:** 2026-12-04
**Size:** M
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Relaxing parse or size checks in the wrong mode could let strict repos accept malformed packets. Strict behavior must stay byte-identical.
**Score:** 3/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 0

## Mission

Partial #399 — In `lanes.fileScopeMode: "advisory"`, accept coarse directory globs and an empty or omitted `## File Scope` without a parse failure or a missing-file-scope warning. Keep Cursor rule matching (`expandFileScopeProbes`) and git WIP salvage working when File Scope is coarse or empty. Strict mode must not change.

## Dependencies

- **Task:** SP-906 (`resolveFileScopeMode` must exist)

## Context to Read First

- GitHub #399 — advisory mode acceptance criteria
- `src/config/file-scope-mode.mjs` (SP-906)
- `src/tasks/packet/parse-prompt.mjs` — `parseBulletPaths(sections["File Scope"])` and the Contract placeholder check that reads File Scope
- `src/doctor/task-packet-size.mjs` — `MAX_FILE_SCOPE_ENTRIES` and the file-scope count checks

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/tasks/packet/parse-prompt.mjs`
- `src/doctor/task-packet-size.mjs`
- `src/config/cursor-rules/match-globs.mjs`
- `src/batch/salvage.mjs`
- `tests/tasks/file-scope-advisory-parse.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/tasks/file-scope-advisory-parse.test.mjs tests/doctor/task-packet-size.test.mjs tests/config/file-scope-path-hints.test.mjs` |
| fileScopeMustChange | `src/doctor/task-packet-size.mjs`, `tests/tasks/file-scope-advisory-parse.test.mjs` |
| fileScopeMustNotChange | `src/config/file-scope-mode.mjs`, `src/config/defaults.mjs` |
| artifactsMustExist | `tests/tasks/file-scope-advisory-parse.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Read File Scope handling in `parse-prompt.mjs` (around the `sections["File Scope"]` reads and the placeholder check)
- [ ] Read the file-scope count checks in `task-packet-size.mjs`
- [ ] Read how `salvage.mjs` and `match-globs.mjs` consume the File Scope list

### Step 1: Parse and size checks

- [ ] `parsePrompt` accepts an optional `{ fileScopeMode }` option; default `strict`. Callers without config keep current behavior
- [ ] In `advisory`, an empty or omitted `## File Scope` parses without error
- [ ] In `task-packet-size.mjs`, skip the missing-file-scope warning in `advisory`; keep the max-entries check in both modes

### Step 2: Rule matching and salvage

- [ ] Confirm coarse directory globs still feed `expandFileScopeProbes` in `match-globs.mjs`; no change needed unless a test fails
- [ ] `salvage.mjs`: in `advisory`, WIP files outside File Scope are not rejected on that basis alone

### Step 3: Tests

- [ ] Create `tests/tasks/file-scope-advisory-parse.test.mjs`: empty scope in advisory parses; empty scope in strict still errors as today; coarse glob (`src/batch/*`) matches rule probes
- [ ] Existing `tests/doctor/task-packet-size.test.mjs` and `tests/config/file-scope-path-hints.test.mjs` stay green

### Step 4: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 5: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (docs land in SP-909)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Advisory parse and size behavior works as specified
- [ ] Strict behavior unchanged; tests prove it
- [ ] Lint and Contract `testCommand` pass

## Git Commit Convention

- `feat(SP-907): complete Step N — description`
- `test(SP-907): description`

## Do NOT

- Change `strict` behavior
- Touch analyzer, engine, planner, or worker/reviewer prompt code (SP-908 and SP-909 own those)
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
