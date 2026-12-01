# Task: SP-898 — Persist task.laneNumber at VL dispatch

**Created:** 2026-11-30
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Stale plan-time `laneNumber` after slot-pool rebinding breaks merge/resume/dashboard affinity.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1
**Problem theory:** `buildTaskLaneAssignments` stamps `laneNumber` from tick layout at materialization; slot-pool dispatch can bind a VL to a different free physical slot than the plan-time sticky affinity.

## Mission

Partial #358 — Persist or update `task.laneNumber` when a VL is **bound to a physical slot at dispatch/start**, not only at batch plan materialization. Keep merge / resume / dashboard consumers consistent with the runtime binding. Do not reintroduce tick barriers.

## Dependencies

- **Task:** SP-903 (engine slot-pool wire must expose VL→slot bind call sites)

## Context to Read First

- GitHub #358 AC: “Persist `task.laneNumber` at dispatch/start time”
- `src/batch/engine-scope.mjs` — `buildTaskLaneAssignments`
- `src/batch/engine-lanes/queue.mjs` — materialization / lane queues
- `src/batch/engine-lanes/vl-slot-dispatch.mjs` (SP-897) + `src/batch/engine.mjs` (SP-903) — bind call sites
- `Parent split: SP-897 helper + SP-903 wire — this packet = assignment persistence`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/engine-scope.mjs`
- `src/batch/engine-lanes/queue.mjs`
- `src/batch/engine-lanes/vl-slot-dispatch.mjs`
- `tests/batch/journal-rebuild-lane-numbers.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/journal-rebuild-lane-numbers.test.mjs` |
| reviewCommand | `bash scripts/spine-stet-contract-run.sh default SP-898` |
| fileScopeMustChange | `src/batch/engine-scope.mjs`, `src/batch/engine-lanes/queue.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/dashboard/**`, `src/batch/resume-multi-queue.mjs` |

## Steps

### Step 0: Preflight

- [ ] Trace where `task.laneNumber` is set today (plan materialization vs run)
- [ ] Find consumers that assume sticky plan-time lane affinity
- [ ] Confirm SP-903 / SP-897 dispatch bind hook / helper entry points

### Step 1: Bind-time laneNumber update

- [ ] On VL→slot bind, set/update `task.laneNumber` to the physical slot
- [ ] Ensure journal / state rebuild still reconstructs correct lane numbers
- [ ] Avoid overwriting a live running binding; keep plan-time values only as provisional until first bind
- [ ] Adjust `buildTaskLaneAssignments` / queue materialization comments or helpers so plan ticks remain advisory for preview

### Step 2: Testing & Verification

- [ ] Run Contract `testCommand`
- [ ] Extend or add assertion that post-dispatch laneNumber matches the bound slot (if fixture already covers rebuild)

### Step 3: Documentation & Delivery

- [ ] Discoveries in STATUS
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- `docs/PRD.md` §7.3 — SP-902

## Completion Criteria

- [ ] `task.laneNumber` reflects physical slot at dispatch/start
- [ ] Merge/resume/dashboard consumers remain consistent
- [ ] Contract green; `.DONE` present

## Git Commit Convention

- `feat(SP-898): persist laneNumber at VL slot dispatch (#358)`

## Do NOT

- Reintroduce tick barriers
- Change planner tick emission (preview may stay)
- Edit `resume-multi-queue.mjs` (SP-899) or dashboard (SP-901) beyond necessary import types
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/`

## Amendments

- None
