# Task: SP-960 — docs dependencies.json example contract test

**Created:** 2026-12-18
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Docs drifted from the validator for months without any test noticing (`edges` in the Cursor rule, bare map in the skill). A guard test stops that class of drift.
**Score:** 2/8 — Blast radius: 0, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Closes #443 — Add a test that finds every documented `dependencies.json` example and checks it has the shape the engine accepts. Scan `.cursor/rules/**/*.mdc`, `skills/**/*.md`, `docs/**/*.md`, and `templates/**` for fenced `json` blocks that are introduced as `dependencies.json` (the block follows a line mentioning `dependencies.json` within 3 lines, or contains a top-level `"tasks"` or `"edges"` key). Each block must parse and have `version === 1` and a `tasks` object whose values are string arrays of IDs matching `TASK_ID_RE`. Blocks explicitly labeled as counter-examples (preceded by a line containing `❌` or `Bad:`) are skipped.

## Dependencies

- **Task:** SP-954 (fixes the known bad examples so this test can pass)

## Context to Read First

- `src/config/preflight/discovery.mjs` — `checkDependenciesJson` rules
- `src/tasks/packet/discover.mjs` — `TASK_ID_RE`
- `tests/arch/ts-nocheck-guard.test.mjs` — example of a repo-scanning guard test

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `tests/arch/docs-dependencies-json-examples.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/arch/docs-dependencies-json-examples.test.mjs` |
| fileScopeMustChange | `tests/arch/docs-dependencies-json-examples.test.mjs` |
| fileScopeMustNotChange | `src/**`, `bin/**` |
| artifactsMustExist | `tests/arch/docs-dependencies-json-examples.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] `rg -n 'dependencies.json' .cursor/rules skills docs templates` — list candidate blocks; record count in STATUS
- [ ] Confirm SP-954 landed

### Step 1: Guard test

- [ ] Walks the four roots (skip `node_modules`, `coverage`, `graphify-out`, `docs/release/**` historical manifests only if they contain non-v1 historical examples — record which in Discoveries)
- [ ] Extracts candidate blocks per the Mission rules; skips labeled counter-examples
- [ ] Asserts parse + v1 shape; failure message names file, line, and the problem
- [ ] Self-test: an in-memory `edges` sample and a bare-map sample are rejected by the same checker function

### Step 2: Testing & Verification

- [ ] Run lint
- [ ] Run Contract `testCommand` — exit 0
- [ ] If any doc outside SP-954's scope still fails, do not edit it here: record file and line in STATUS Blockers and stop for operator (SP-966 or a follow-up fixes docs)

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- None

## Completion Criteria

- [ ] Guard test exists, passes on `main`, and rejects edges and bare-map samples
- [ ] Contract verified

## Git Commit Convention

- `test(SP-960): complete Step N — description`

## Do NOT

- Edit docs, rules, skills, or templates — this task only adds the guard
- Add the test to `package.json` scripts (`tests/arch/*.test.mjs` is already in `npm test`)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
