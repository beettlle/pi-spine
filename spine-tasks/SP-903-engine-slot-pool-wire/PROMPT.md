# Task: SP-903 — Engine: wire VL→slot-pool (drop tick barriers)

**Created:** 2026-11-30
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Wrong wire can overlap file scopes across concurrent lanes or leave idle slots while ready VLs wait (dogfood ~69m waste).
**Score:** 3/8 — Blast radius: 2, Pattern novelty: 0, Security: 0, Reversibility: 1
**Problem theory:** `engine.mjs` still runs `for (const tick of wave.ticks)` then `Promise.all(laneExecutions)` after SP-897 ships the helper.

## Mission

Partial #358 — Replace the in-wave **tick barrier** loop in `src/batch/engine.mjs` with **slot-pool dispatch** using the SP-897 helper: when a physical slot frees, start the next ready VL whose scopes do not overlap currently running work. Keep wave barriers and same-VL serial packing. Planner may still emit `ticks` for plan preview. Journal conflict-wait via the helper. Do not change resume (SP-899) or `laneNumber` persistence (SP-898).

## Dependencies

- **Task:** SP-897 (dispatch helper + unit tests must exist)

## Context to Read First

- GitHub #358
- `src/batch/engine.mjs` — tick loop ~L274–366
- `src/batch/engine-lanes/vl-slot-dispatch.mjs` (SP-897)
- SP-897 STATUS Discoveries — helper API / event names
- `Parent split: SP-897 (M) → SP-897 helper + this packet = engine wire`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/engine.mjs`
- `tests/batch/engine-lane-execution.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/engine-lane-execution.test.mjs tests/batch/vl-slot-dispatch.test.mjs` |
| reviewCommand | `bash scripts/spine-stet-contract-run.sh default SP-903` |
| fileScopeMustChange | `src/batch/engine.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/dashboard/**`, `src/batch/resume-multi-queue.mjs`, `src/batch/engine-lanes/vl-slot-dispatch.mjs` |

## Steps

### Step 0: Preflight

- [ ] Confirm tick barrier loop still present in `engine.mjs`
- [ ] Confirm SP-897 helper API from STATUS / module exports
- [ ] Note early-dispatch assertions deferred to SP-900

### Step 1: Wire slot-pool into engine wave loop

- [ ] Replace `for (const tick of wave.ticks)` + `Promise.all(laneExecutions)` with VL→slot-pool dispatch
- [ ] Cap in-flight workers with `lanes.maxParallel` via helper
- [ ] Never run two overlapping-scope VLs concurrently
- [ ] Journal conflict-wait when a free slot cannot start a VL
- [ ] Wave merge eligibility unchanged

### Step 2: Testing & Verification

- [ ] Run Contract `testCommand`
- [ ] Smoke: stub multi-lane wave still completes (existing engine-lane-execution)

### Step 3: Documentation & Delivery

- [ ] Discoveries in STATUS
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (PRD is SP-902)

**Check If Affected:**
- `docs/PRD.md` §7.3 — leave for SP-902

## Completion Criteria

- [ ] Runtime no longer waits on tick `Promise.all` barriers between ready disjoint VLs
- [ ] Overlap packing still serializes on one VL/worktree
- [ ] `lanes.maxParallel` still caps concurrency
- [ ] Contract green; `.DONE` present

## Git Commit Convention

- `feat(SP-903): wire VL slot-pool dispatch in engine (#358)`

## Do NOT

- Re-implement selection logic in `engine.mjs` — call SP-897 helper
- Edit `vl-slot-dispatch.mjs` except for import-only usage (amend SP-897 if API gap)
- Edit resume (SP-899), laneNumber persistence (SP-898), or dashboard (SP-901)
- Change dependency wave formation / FR-SCHED-01–02
- Break matrix row scheduling
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/`

## Amendments

- None
