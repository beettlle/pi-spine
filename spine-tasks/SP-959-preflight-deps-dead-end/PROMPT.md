# Task: SP-959 — preflight dependencies.json dead end

**Created:** 2026-12-18
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** All five failure branches of `checkDependenciesJson` suggest `spine init`, which cannot fix them (init never writes the file and refuses to re-run). A missing file fails preflight even though the planner treats it as empty. Preflight is a hot gate, so keep real errors failing.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Closes #442 — Make `dependencies-json` preflight failures actionable. A missing file becomes a passing warning (`ok: true, warning: true`, suggestedCommand `spine deps init`), matching `loadDependenciesJson`, which already treats it as empty. Every other failure suggests `spine deps repair` (or `spine deps repair --write`) instead of `spine init`. When the file uses the legacy `edges` shape or a bare top-level map, the message says so explicitly.

## Dependencies

- **Task:** SP-956 (`detectDependenciesShape` in `src/tasks/packet/deps-file.mjs`)
- **Task:** SP-967 (`spine deps init|repair` commands exist to be suggested)

## Context to Read First

- `src/config/preflight/discovery.mjs` — `checkDependenciesJson`
- `src/tasks/packet/deps-file.mjs` — `detectDependenciesShape` (from SP-956)
- `bin/spine-deps.mjs` — `spine deps init|repair` flags (from SP-967); suggested commands must match them
- `src/config/spine-preflight-lib.mjs` — how `warning` checks render and count
- `tests/spine-preflight.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/config/preflight/discovery.mjs`
- `tests/spine-preflight.test.mjs`
- `tests/config/preflight-dependencies-json.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/spine-preflight.test.mjs tests/config/preflight-dependencies-json.test.mjs` |
| fileScopeMustChange | `src/config/preflight/discovery.mjs`, `tests/config/preflight-dependencies-json.test.mjs` |
| fileScopeMustNotChange | `src/tasks/packet/merge-deps.mjs`, `src/init/scaffold.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `checkDependenciesJson` (upstream); record callers (preflight, doctor?) and risk
- [ ] Confirm warning checks (`ok: true, warning: true`) are supported by preflight rendering; if not, record and use the existing advisory convention

### Step 1: Fix suggestions and missing-file handling

- [ ] Missing file → `ok: true, warning: true`, message "dependencies.json missing — planner treats as no dependencies", suggestedCommand `spine deps init`
- [ ] Parse error / wrong version / non-object `tasks` / invalid IDs / unknown IDs → still `ok: false`; suggestedCommand `spine deps repair` (preview) with detail pointing to `--write`
- [ ] `edges` shape → message "dependencies.json uses legacy edges format; expected { version: 1, tasks: {...} }"; bare map → similar message
- [ ] No branch suggests `spine init` or `spine init --tasks-root taskplane-tasks` for dependency problems (keep the tasks-root-not-configured branch's existing hint)

### Step 2: Tests

- [ ] `tests/config/preflight-dependencies-json.test.mjs`: missing → warning pass; edges → fail with legacy message + `spine deps repair`; bare map → fail; unknown ID → fail + repair; valid → pass
- [ ] `rg -n "suggestedCommand.*spine init" tests/spine-preflight.test.mjs` — update any assertion that expected the old suggestion

### Step 3: Testing & Verification

- [ ] Run lint and typecheck
- [ ] Run Contract `testCommand` — exit 0
- [ ] `rg -l 'dependencies-json|dependencies.json missing' tests/` — every hit is in the Contract command or noted for post-integrate `release:check`

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (SP-966 updates onboarding docs)

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — note in Discoveries if it quotes the old preflight messages

## Completion Criteria

- [ ] Missing file no longer fails preflight
- [ ] No dependency failure suggests `spine init`
- [ ] Legacy shapes are named in the message
- [ ] Scoped tests green

## Git Commit Convention

- `fix(SP-959): complete Step N — description`
- `test(SP-959): description`

## Do NOT

- Weaken validation of present files (bad files still fail)
- Change `loadDependenciesJson` or init code
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
