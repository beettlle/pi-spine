# Task: SP-936 — dashboard log path and lane logs hint

**Created:** 2026-12-11
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Operators cannot find or stream the full worker log from the 10-line dashboard tail.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 1
**Problem theory:** Detail panel only shows `workerLogRef` when a file exists and never surfaces `spine lane logs --lane N --follow`.

## Mission

Closes #348 — Always show the expected worker live-log path for a lane with a running task (`workerLiveLogRef`), even before the file exists, and render a copyable `spine lane logs --lane N --follow` command (optional `--task <id>` when useful). Keep the 10-line tail. Builds on SP-935 empty-reason plumbing.

## Dependencies

- **Task:** SP-935 (empty-log reasons / shared dashboard detail panel)

## Context to Read First

- GitHub #348 — expectedLogRef + logCommand AC
- `src/batch/worker-output.mjs` — `workerLiveLogRef`
- `src/dashboard/snapshot-lanes.mjs` — `buildLaneLogTail` / lane rows
- `src/dashboard/view.mjs` — `buildLaneDetailModel`
- `src/dashboard/public/dashboard.js` — `renderLaneDetailPanel`
- `bin/spine-cli/lane-logs.mjs` / `src/cli/lane-logs.mjs` — CLI shape (read-only)

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/dashboard/snapshot-lanes.mjs`
- `src/dashboard/view.mjs`
- `src/dashboard/public/dashboard.js`
- `tests/dashboard/snapshot-lanes.test.mjs`
- `tests/dashboard/ui-contract.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/dashboard/snapshot-lanes.test.mjs tests/dashboard/ui-contract.test.mjs` |
| fileScopeMustChange | `src/dashboard/view.mjs` |
| fileScopeMustNotChange | `src/batch/**`, `bin/**` |

## Steps

### Step 0: Preflight

- [ ] Confirm SP-935 empty-reason fields are available on the detail model
- [ ] Confirm `workerLiveLogRef` / lane-logs CLI flag shape

### Step 1: Expected path + follow hint

- [ ] Add `expectedLogRef` and `logCommand` to the lane detail view model for running tasks
- [ ] Render both in the Worker log section (keep 10-line tail)
- [ ] Tests cover presence of both fields

### Step 2: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] Run Contract `testCommand` — exit 0
- [ ] Fix all failures

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- None

## Completion Criteria

- [ ] View model exposes `expectedLogRef` and `logCommand` for running lanes
- [ ] UI renders both; Contract verified; #348 ready to close after land

## Git Commit Convention

- `feat(SP-936): complete Step N — description`
- `test(SP-936): description`

## Do NOT

- Re-litigate empty-log reason copy beyond wiring shared fields
- Change `spine lane logs` CLI behavior
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

### Amendment 1 — 2026-12-11

**Issue:** Preflight prelanded-file-scope warn — `dashboard.js` / `ui-contract.test.mjs` already changed on main by SP-935.
**Resolution:** Keep those paths in File Scope. Prove SP-936 via `src/dashboard/view.mjs` (`expectedLogRef` / `logCommand` on the detail model).
