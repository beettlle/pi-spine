# Task: SP-897 — VL slot-pool dispatch helper

**Created:** 2026-11-30
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Helper with wrong overlap/maxParallel rules can later wire concurrent overlapping VLs or idle slots while work remains queued.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1
**Problem theory:** Engine tick barriers live in `engine.mjs`; extracting selection/slot acquire-release first lets unit tests lock invariants before the wire step.

## Mission

Partial #358 — Add `src/batch/engine-lanes/vl-slot-dispatch.mjs` that selects the next ready virtual lane (VL) for a free physical slot (`1..lanes.maxParallel`), excludes VLs whose scopes overlap currently running work, preserves same-VL serial queue semantics, and exposes a conflict-wait journal helper (slot free but no non-conflicting VL). Do **not** rewrite the engine tick loop here (SP-903). Prefer matrix `acquireLaneSlot` / `releaseLaneSlot` ideas without changing matrix row scheduling.

## Dependencies

- **None**

## Context to Read First

- GitHub #358 (implementation brief + ACs)
- `src/batch/engine-lanes/matrix.mjs` — `acquireLaneSlot` / `releaseLaneSlot` prior art
- `src/batch/engine.mjs` — tick loop ~L274–366 (read-only; wire is SP-903)
- `Parent split: SP-897 (M) → SP-897 helper + SP-903 engine wire — #358`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/engine-lanes/vl-slot-dispatch.mjs`
- `tests/batch/vl-slot-dispatch.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/vl-slot-dispatch.test.mjs` |
| reviewCommand | `bash scripts/spine-stet-contract-run.sh default SP-897` |
| fileScopeMustChange | `src/batch/engine-lanes/vl-slot-dispatch.mjs`, `tests/batch/vl-slot-dispatch.test.mjs` |
| fileScopeMustNotChange | `src/batch/engine.mjs`, `src/batch/resume-multi-queue.mjs`, `src/planner/**`, `src/dashboard/**` |

## Steps

### Step 0: Preflight

- [ ] Read matrix slot-pool helpers; note reusable vs matrix-only state
- [ ] List selection constraints: maxParallel, running-scope overlap, same-VL serial queue
- [ ] Sketch public API for SP-903 / SP-899 consumers (select next VL, acquire/release slot, conflict-wait journal payload)

### Step 1: Implement helper + unit tests

- [ ] Add `vl-slot-dispatch.mjs` with ready-VL selection and slot acquire/release
- [ ] Cap concurrency semantics at `maxParallel`; never select overlapping-scope VLs against running set
- [ ] Conflict-wait helper: when a slot is free but every remaining VL conflicts, return a journalable payload (event name documented in STATUS)
- [ ] Unit tests cover: pick next disjoint VL, skip overlap, maxParallel full, conflict-wait vs idle

### Step 2: Testing & Verification

- [ ] Run Contract `testCommand`

### Step 3: Documentation & Delivery

- [ ] Discoveries in STATUS (API + event name)
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (PRD wording is SP-902)

**Check If Affected:**
- `docs/PRD.md` §7.3 — leave for SP-902

## Completion Criteria

- [ ] Helper module exported and unit-tested for selection / overlap / maxParallel / conflict-wait
- [ ] Engine tick loop unchanged (SP-903)
- [ ] Contract green; `.DONE` present

## Git Commit Convention

- `feat(SP-897): VL slot-pool dispatch helper (#358)`

## Do NOT

- Edit `src/batch/engine.mjs` (SP-903)
- Edit `resume-multi-queue.mjs` (SP-899) or dashboard (SP-901)
- Change dependency wave formation / FR-SCHED-01–02
- Implement mid-run steal across same-VL serial queue
- Break matrix row lane scheduling
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/`

## Amendments

- 2026-11-30 — Split from M packet: helper only; engine wire → SP-903
