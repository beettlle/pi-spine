# Task: SP-1013 — Pre-landed warning ignores declared dependency paths

**Created:** 2026-12-27
**Size:** S
**Type:** llm
**Profile:** allegretto

## Review Level: 1 (Plan Only)

**Risk:** False pre-landed warnings push operators to amend healthy packets. Ignoring a true pre-landed implementation would hide a real contract miss.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1
**Problem theory:** `collectStaleFileScopeMustChangeWarnings` flags any `fileScopeMustChange` path changed on `main` since the dependent PROMPT was added. Paths created by a declared `## Dependencies` task look pre-landed even when the dependent task has not run.

## Mission

Partial #465 — Preflight and validate must not treat paths changed by a declared dependency as pre-landed implementation.

When a pending task lists `## Dependencies` / `dependencies.json` edges, ignore `fileScopeMustChange` hits whose only post-intro changes came from those dependency tasks landing. Keep the warning when the pending task itself (or an unrelated commit) already changed the path. `src/config/preflight/integrate-plan.mjs` is 492 lines; put new helpers in a leaf module if the file would exceed 500.

## Dependencies

- **None**

## Context to Read First

- `src/tasks/packet/validate-prompt.mjs` — `collectStaleFileScopeMustChangeWarnings`
- `src/config/preflight/integrate-plan.mjs` — `listPrelandedFileScopeStaleTasks`
- `spine-tasks/dependencies.json` — hard-edge source
- `tests/config/spine-preflight-prelanded.test.mjs` — existing warning coverage

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/tasks/packet/validate-prompt.mjs`
- `src/config/preflight/integrate-plan.mjs`
- `src/config/preflight/prelanded-dependency-paths.mjs`
- `tests/config/spine-preflight-prelanded.test.mjs`
- `tests/tasks/stale-file-scope-dependency.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/config/spine-preflight-prelanded.test.mjs tests/tasks/stale-file-scope-dependency.test.mjs` |
| fileScopeMustChange | `src/tasks/packet/validate-prompt.mjs`, `tests/tasks/stale-file-scope-dependency.test.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/batch/engine.mjs` |
| artifactsMustExist | `tests/tasks/stale-file-scope-dependency.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `checkPrelandedFileScopeWarn` (upstream); record callers and risk
- [ ] `wc -l src/config/preflight/integrate-plan.mjs` and record remaining headroom under 500

### Step 1: Ignore dependency-authored path changes

- [ ] Declared dependency landed and created the scoped path → no pre-landed warning
- [ ] Unrelated or self-authored change on the same path still warns

### Step 2: Testing & Verification

- [ ] Fixture: parent task lands a new file; child File Scope includes that file → no stale warning
- [ ] Fixture: child path changed with no dependency land → warning remains
- [ ] Run Contract `testCommand` — exit 0
- [ ] Touched batch/preflight modules stay ≤ 500 lines

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs land in SP-1011

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — pre-landed warning notes

## Completion Criteria

- [ ] Dependency-created paths are not reported as pre-landed
- [ ] True pre-landed implementation still warns
- [ ] Scoped tests green

## Git Commit Convention

- `fix(SP-1013): complete Step N — description`
- `test(SP-1013): description`

## Do NOT

- Change preflight human failure formatting (SP-1005)
- Push `integrate-plan.mjs` over the 500-line cap
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
