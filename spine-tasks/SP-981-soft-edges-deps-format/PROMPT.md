# Task: SP-981 — `prefer` soft edges in dependencies.json (load, validate, preserve)

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** `dependencies.json` is the canonical graph. The new key must never change hard-edge behavior, and `spine deps repair` must not silently drop it.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Partial #470 — Accept an optional top-level `prefer` section in `dependencies.json` (same shape as `tasks`): `"prefer": { "SP-358": ["SP-341", "SP-348"] }` means SP-358 prefers to land **after** SP-341 and SP-348. Soft edges never block. Planner use lands in SP-982/SP-983.

- **Load:** `loadDependenciesJson` (`src/tasks/packet/merge-deps.mjs`) returns `prefer` (default `{}`) next to `tasks`. `mergeDeps` / `mergeTaskDeps` ignore it — hard deps are unchanged.
- **Validate:** `checkDependenciesJson` (`src/config/preflight/discovery.mjs`) fails when `prefer` is present but not an object, a key is not a valid task ID, or a value is not an array of valid task IDs. A soft edge naming an unknown task folder, or a self edge, is an advisory warning (`warning: true`), not a failure.
- **Preserve:** `repairDependencies` (`src/tasks/packet/deps-file.mjs`) keeps a valid `prefer` section (sorted like `tasks`, dropping invalid or unknown IDs with a reported change) instead of writing only `{ version, tasks }`.
- **Doc guard:** `tests/arch/docs-dependencies-json-examples.test.mjs` accepts and validates an optional `prefer` object with the same ID rules.

## Dependencies

- **None**

## Context to Read First

- `src/tasks/packet/merge-deps.mjs` — `loadDependenciesJson`
- `src/config/preflight/discovery.mjs` — `checkDependenciesJson` (L118 onward)
- `src/tasks/packet/deps-file.mjs` — `detectDependenciesShape`, `repairDependencies`
- `tests/tasks/deps-file.test.mjs`, `tests/config/preflight-dependencies-json.test.mjs`, `tests/arch/docs-dependencies-json-examples.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/tasks/packet/merge-deps.mjs`
- `src/tasks/packet/deps-file.mjs`
- `src/config/preflight/discovery.mjs`
- `tests/tasks/deps-file.test.mjs`
- `tests/config/preflight-dependencies-json.test.mjs`
- `tests/arch/docs-dependencies-json-examples.test.mjs`
- `tests/tasks/soft-edges-format.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/tasks/soft-edges-format.test.mjs tests/tasks/deps-file.test.mjs tests/config/preflight-dependencies-json.test.mjs tests/arch/docs-dependencies-json-examples.test.mjs tests/cli/spine-deps.test.mjs tests/spine-preflight.test.mjs` |
| fileScopeMustChange | `src/tasks/packet/merge-deps.mjs`, `src/tasks/packet/deps-file.mjs`, `src/config/preflight/discovery.mjs`, `tests/tasks/soft-edges-format.test.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/batch/**` |
| artifactsMustExist | `tests/tasks/soft-edges-format.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `loadDependenciesJson`, `checkDependenciesJson`, `repairDependencies` (upstream); record risk in STATUS

### Step 1: Load and validate

- [ ] `loadDependenciesJson` returns `prefer` (default `{}`); hard-dep merge unchanged
- [ ] Preflight fails on malformed `prefer`; warns on unknown-task or self soft edges

### Step 2: Preserve and doc guard

- [ ] `repairDependencies` keeps valid `prefer` entries and reports dropped ones
- [ ] Doc-example guard accepts a valid `prefer` and rejects malformed ones

### Step 3: Tests

- [ ] `tests/tasks/soft-edges-format.test.mjs` covers load default, load with `prefer`, preflight pass, fail, and warn cases, and repair round-trip

### Step 4: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0

### Step 5: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (authoring docs land in SP-989)

**Check If Affected:**
- None

## Completion Criteria

- [ ] `prefer` loads, validates, and survives `spine deps repair`
- [ ] Hard-edge behavior unchanged
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-981): complete Step N — description`
- `test(SP-981): description`

## Do NOT

- Feed soft edges into `mergeDeps` or cycle detection
- Change `DEPENDENCIES_SCHEMA_VERSION`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
