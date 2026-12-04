# Task: SP-907 — Advisory File Scope: characterize parse, size, and rule matching

**Created:** 2026-12-04
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** The parser and doctor size check already accept an empty or coarse `## File Scope`. A later change could make strict mode lenient without anyone noticing. Lock the current behavior with tests first.
**Score:** 1/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0 (code default Level 1)

## Mission

Partial #399 — Pin the advisory-compatible behavior of `parse-prompt.mjs`, `task-packet-size.mjs`, and `match-globs.mjs` with empty and coarse `## File Scope`. This packet adds tests only. If a characterization test shows that these modules block an empty or coarse File Scope, stop and record a blocker in STATUS. Do not edit `src/`.

## Dependencies

- **Task:** SP-906 (`resolveFileScopeMode` exists; tests may import it)

## Context to Read First

- GitHub #399 — advisory mode acceptance criteria
- `src/tasks/packet/parse-prompt.mjs` — `parseBulletPaths(sections["File Scope"])` and the Contract `"see File Scope"` placeholder check (around the `empty File Scope section` error)
- `src/doctor/task-packet-size.mjs` — `MAX_FILE_SCOPE_ENTRIES` count check
- `src/config/cursor-rules/match-globs.mjs` — `expandFileScopeProbes` and `ruleGlobsMatchFileScope`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `tests/tasks/file-scope-advisory-parse.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/tasks/file-scope-advisory-parse.test.mjs tests/doctor/task-packet-size.test.mjs tests/config/file-scope-path-hints.test.mjs` |
| fileScopeMustChange | `tests/tasks/file-scope-advisory-parse.test.mjs` |
| fileScopeMustNotChange | `src/**`, `bin/**` |
| artifactsMustExist | `tests/tasks/file-scope-advisory-parse.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Read the File Scope lines in `parse-prompt.mjs` and the placeholder check
- [ ] Read the count check in `task-packet-size.mjs`
- [ ] Read `expandFileScopeProbes` and `ruleGlobsMatchFileScope` in `match-globs.mjs`

### Step 1: Characterize parse behavior

- [ ] Test: a packet with an empty `## File Scope` parses with `fileScope: []`
- [ ] Test: a coarse directory entry (`src/batch/*`) is preserved as written
- [ ] Test: a Contract without a `"see File Scope"` placeholder parses with empty File Scope
- [ ] Record in Discoveries: a Contract `"see File Scope"` placeholder with an empty File Scope stays an error. Advisory does not relax it in this release

### Step 2: Characterize size and rule matching

- [ ] Test: `task-packet-size` reports no File Scope issue for an empty File Scope (only the max-entries check applies)
- [ ] Test: `expandFileScopeProbes([])` returns no probes; `ruleGlobsMatchFileScope` returns false for an empty File Scope
- [ ] Test: a coarse directory entry produces probes that match a rule glob under that directory

### Step 3: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures in the new test file only

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- None

## Completion Criteria

- [ ] Characterization tests cover empty, coarse, and Contract-placeholder cases
- [ ] No `src/` or `bin/` change
- [ ] Lint and Contract `testCommand` pass

## Git Commit Convention

- `test(SP-907): complete Step N — description`

## Do NOT

- Edit `src/**` or `bin/**`
- Relax the Contract `"see File Scope"` placeholder error in this packet
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
