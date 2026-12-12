# Task: SP-942 — dashboard VL serialized-waiter reason

**Created:** 2026-12-11
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Operators see pending overlapping-scope work as a free slot while a VL is busy.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1
**Problem theory:** SP-934 kept busy REVISE/verify lanes occupied, but queued waiters still render as a generic count. #400 item 2 asks for a wait reason tied to the blocking task / overlap packing.

## Mission

Partial #400 — For pending tasks serialized behind a busy VL / overlapping File Scope, show a wait reason such as "waiting on SP-### (overlapping File Scope)" instead of an unexplained queue count. Do not change dispatch or VL packing. Leave occupancy honesty to landed SP-934. Do not reopen #347/#348.

## Dependencies

- **None**

## Context to Read First

- GitHub #400 — serialized waiter callout acceptance (item 2)
- `src/dashboard/snapshot-lanes.mjs` — `computeQueuedTaskIdsForLane`, lane row builder
- `src/dashboard/view.mjs` — `buildLaneTableModel` queued projection
- `src/dashboard/public/dashboard.js` — queued cell labels
- `tests/dashboard/snapshot-lanes.test.mjs` — queuedTaskIds coverage
- `tests/dashboard/snapshot-lane-phase.test.mjs` — queued/phase consumers of the same lane rows
- `tests/dashboard/ui-contract.test.mjs` — queued cell contract

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/dashboard/snapshot-lanes.mjs`
- `src/dashboard/view.mjs`
- `src/dashboard/public/dashboard.js`
- `tests/dashboard/snapshot-lanes.test.mjs`
- `tests/dashboard/snapshot-lane-phase.test.mjs`
- `tests/dashboard/ui-contract.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/dashboard/snapshot-lanes.test.mjs tests/dashboard/snapshot-lane-phase.test.mjs tests/dashboard/ui-contract.test.mjs` |
| fileScopeMustChange | `src/dashboard/snapshot-lanes.mjs`, `src/dashboard/public/dashboard.js`, `tests/dashboard/snapshot-lanes.test.mjs`, `tests/dashboard/ui-contract.test.mjs` |
| fileScopeMustNotChange | `src/batch/**`, `bin/**` |

## Steps

### Step 0: Preflight

- [ ] Confirm queued waiters currently show a count, not a blocking-task reason
- [ ] Identify the snapshot/view fields the lane table already exposes (`queuedTaskIds`, running task)

### Step 1: Waiter callout

- [ ] Snapshot or view model exposes a wait reason for queued tasks serialized behind a busy VL
- [ ] Dashboard queued cell or adjacent copy shows that reason, including the blocking task id when known
- [ ] Disjoint-scope parallel lanes still show correctly busy/queued without a false waiter reason
- [ ] Add/adjust unit or UI-contract tests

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
- `docs/adoption/operator-runbook.md` — only if a dashboard queue section already describes waiter copy

## Completion Criteria

- [ ] Serialized waiters show a blocking-task / overlap reason
- [ ] Scoped dashboard tests green; Contract verified

## Git Commit Convention

- `fix(SP-942): complete Step N — description`
- `test(SP-942): description`

## Do NOT

- Change VL packing or dispatch
- Re-implement SP-934 occupancy honesty
- Change empty-log (#347) or log-path (#348) copy
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
