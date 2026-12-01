# Task: SP-901 — Dashboard/status: free-slot conflict-wait vs stuck

**Created:** 2026-11-30
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Operators still read “all lanes running” / hung queue when a slot is idle or waiting only on conflict (#327 dogfood + #358 display AC).
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 0
**Problem theory:** Snapshot treats barrier-waiting / plan-affinity lanes as `running` even with no live worker; queued ready work looks stuck.

## Mission

Closes #327 — Make dashboard/status honest when a free physical slot is idle or waiting only on file-scope conflict versus truly stuck. Consume SP-897/SP-903 conflict-wait journal (or equivalent state) so idle free slots are distinguishable from live workers. Partial #358 display AC: “idle free slot waiting only on conflict is distinguishable from stuck.” Deep polish for empty Worker log / log-path hints stays #347/#348 (out of scope).

## Dependencies

- **Task:** SP-903 (engine journals conflict-wait via SP-897 helper)

## Context to Read First

- GitHub #327
- GitHub #358 display AC (companion)
- `src/dashboard/snapshot-lanes.mjs` — running/queued/idle derivation
- SP-897 / SP-903 STATUS Discoveries — conflict-wait event name
- `Parent split: SP-897 helper + SP-903 wire — this packet = display/honesty`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/dashboard/snapshot-lanes.mjs`
- `tests/dashboard/snapshot-lanes.test.mjs`
- `tests/dashboard/snapshot-lane-phase.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/dashboard/snapshot-lanes.test.mjs tests/dashboard/snapshot-lane-phase.test.mjs` |
| reviewCommand | `bash scripts/spine-stet-contract-run.sh default SP-901` |
| fileScopeMustChange | `src/dashboard/snapshot-lanes.mjs`, `tests/dashboard/snapshot-lanes.test.mjs` |
| fileScopeMustNotChange | `src/batch/engine.mjs`, `src/planner/**` |

## Steps

### Step 0: Preflight

- [ ] Reproduce #327 classification path (lane shows running without live process)
- [ ] Confirm SP-903 / SP-897 journal/state fields available to snapshot

### Step 1: Honest lane activity phases

- [ ] Stop labeling barrier/conflict-wait lanes as live `running` when no worker process/task is active
- [ ] Expose distinguishable activity for free-slot conflict-wait vs idle vs stuck (labels in snapshot + tests)
- [ ] Keep diagnose/status consumers coherent (no false “all running” at round barrier)

### Step 2: Testing & Verification

- [ ] Run Contract `testCommand`
- [ ] Add fixture covering conflict-wait vs running vs idle

### Step 3: Documentation & Delivery

- [ ] Discoveries in STATUS
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — dashboard troubleshooting (only if labels renamed)

## Completion Criteria

- [ ] #327 barrier “all running” honesty fixed
- [ ] Conflict-wait distinguishable from stuck/idle per #358 display AC
- [ ] Contract green; `.DONE` present

## Git Commit Convention

- `fix(SP-901): dashboard free-slot conflict-wait honesty (#327)`

## Do NOT

- Implement #347/#348 log-path / empty Worker log UX
- Change engine dispatch (SP-897 / SP-903 ownership)
- Edit dashboard port listen path (SP-904)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/`

## Amendments

- None
