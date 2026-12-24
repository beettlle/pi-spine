# Task: SP-975 — Sync on land resolves absolute taskFolder

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Opt-in issue sync after integrate. Every failure path is already soft, so a wrong fix cannot break integrate, but it can close the wrong issue if the PROMPT lookup reads another task's file.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 1

## Mission

Closes #460 — `integrations.issues.syncOnLand: true` never closes issues because `collectIssueLinksFromTasks` in `src/integrations/issues/sync-on-land.mjs` builds the PROMPT path with `path.join(tasksRoot, folder, "PROMPT.md")`, and batch state stores `taskFolder` as an **absolute** path. The result is a doubled path and `issues.sync_failed` / `prompt_unreadable` on every land.

- Resolve the PROMPT path so both absolute and relative `taskFolder` values work (`path.resolve(tasksRoot, folder, "PROMPT.md")` or an explicit `path.isAbsolute` branch). A missing `taskFolder` keeps falling back to `taskId`.
- Test fixtures must use the absolute `taskFolder` shape the engine writes, in addition to the existing relative fixtures.
- Add an end-to-end test of `syncIssuesAfterIntegrate` (or `syncIssuesOnLand`) with an injected `gh` runner and a batch state whose `taskFolder` is absolute: a `Closes #N` Mission produces a comment call and a close call for `#N`.

## Dependencies

- **None**

## Context to Read First

- `src/integrations/issues/sync-on-land.mjs` — `collectDoneOnBaseTasks`, `collectIssueLinksFromTasks` (around L87–L120), `syncIssuesAfterIntegrate`, `syncIssuesOnLand`
- `tests/integrations/issues/sync-on-land.test.mjs` — existing fixtures (relative `taskFolder`)

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/integrations/issues/sync-on-land.mjs`
- `tests/integrations/issues/sync-on-land.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/integrations/issues/sync-on-land.test.mjs tests/integrations/issues/mission-issue-links.test.mjs tests/integrations/issues/providers-github.test.mjs` |
| fileScopeMustChange | `src/integrations/issues/sync-on-land.mjs`, `tests/integrations/issues/sync-on-land.test.mjs` |
| fileScopeMustNotChange | `src/batch/integrate.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `collectIssueLinksFromTasks` (upstream); record callers in STATUS
- [ ] Confirm from `src/batch/` code (or a real `.spine/runtime/*/archive/batch-state.json`) that `taskFolder` is absolute; record the evidence in STATUS

### Step 1: Fix path resolution

- [ ] PROMPT path resolves correctly for absolute `taskFolder`, relative `taskFolder`, and missing `taskFolder` (falls back to `taskId`)

### Step 2: Tests

- [ ] Unit tests for all three `taskFolder` shapes
- [ ] End-to-end test: absolute `taskFolder` + `Closes #N` Mission + stubbed `gh` runner → comment and close calls for `#N`, no `issues.sync_failed`

### Step 3: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — only if it documents the `prompt_unreadable` failure

## Completion Criteria

- [ ] Absolute and relative `taskFolder` both resolve to the right `PROMPT.md`
- [ ] Test fixtures cover the absolute shape the engine writes
- [ ] End-to-end sync test closes a `Closes #N` issue through the stubbed runner
- [ ] Scoped tests green

## Git Commit Convention

- `fix(SP-975): complete Step N — description`
- `test(SP-975): description`

## Do NOT

- Change the opt-in default (`syncOnLand` stays default off)
- Call the real `gh` CLI from tests
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
