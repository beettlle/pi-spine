# Task: SP-934 — dashboard lane occupancy during REVISE

**Created:** 2026-12-11
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Operators misread a busy REVISE/verify lane as idle and think VL packing is broken.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1
**Problem theory:** Lane row occupancy falls through to idle when REVISE re-invocation or long contract verify leaves the UI without a clear running task/phase, even though batch-state still has work on that lane.

## Mission

Partial #400 — Dashboard lane occupancy honesty: when batch-state has a running task on a lane (including REVISE re-invocation and long foreground verification), always show running task id + title and an activity phase (worker | plan/code/final review | contract verify). Do not implement the full #400 proposal beyond occupancy honesty. Leave empty-log discrimination (#347) and log-path/`lane logs` hint (#348) to SP-935/SP-936.

## Dependencies

- **None**

## Context to Read First

- GitHub #400 — occupancy / phase honesty section only
- `src/dashboard/snapshot-lanes.mjs` — `computeRunningTaskIdForLane`, activity phase helpers
- `src/dashboard/public/dashboard.js` — lane table Running cell rendering
- `tests/dashboard/snapshot-lanes.test.mjs` / `tests/dashboard/snapshot-lane-phase.test.mjs` — existing phase coverage

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/dashboard/snapshot-lanes.mjs`
- `src/dashboard/snapshot.mjs`
- `src/dashboard/public/dashboard.js`
- `tests/dashboard/snapshot-lanes.test.mjs`
- `tests/dashboard/snapshot-lane-phase.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/dashboard/snapshot-lanes.test.mjs tests/dashboard/snapshot-lane-phase.test.mjs` |
| fileScopeMustChange | `src/dashboard/snapshot-lanes.mjs`, `tests/dashboard/snapshot-lane-phase.test.mjs` |
| fileScopeMustNotChange | `src/batch/**`, `bin/**` |

## Steps

### Step 0: Preflight

- [ ] Reproduce the idle-looking REVISE case from #400 against current snapshot helpers
- [ ] Identify which activityPhase / runningTaskId path drops occupancy

### Step 1: Occupancy honesty

- [ ] Ensure running lane rows keep task id + title during REVISE and long verify
- [ ] Surface activity phase label so busy ≠ idle
- [ ] Add/adjust unit tests for REVISE / contract-verify occupancy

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
- `docs/adoption/operator-runbook.md` — only if a dashboard occupancy section already exists (prefer STATUS note)

## Completion Criteria

- [ ] Busy REVISE/verify lanes show task + phase, not idle emptiness
- [ ] Scoped dashboard tests green; Contract verified

## Git Commit Convention

- `fix(SP-934): complete Step N — description`
- `test(SP-934): description`

## Do NOT

- Implement empty-log reason copy (#347) or log-path/`lane logs` hint (#348)
- Change dispatch / VL packing behavior
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))
