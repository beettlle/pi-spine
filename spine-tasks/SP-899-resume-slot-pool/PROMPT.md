# Task: SP-899 — Resume: dispatch remaining VLs via slot pool

**Created:** 2026-11-30
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Resume reintroduces sticky per-lane tick queues so pause/orphan recovery wastes idle slots again.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1
**Problem theory:** `resume-multi-queue.mjs` mirrors sticky per-lane queues and `Promise.all` across lanes — the same barrier pattern as the pre-#358 engine loop.

## Mission

Partial #358 — On resume after pause/orphan, dispatch remaining ready VLs onto free physical slots using the same slot-pool rules as SP-897/SP-903 (no tick barriers). Preserve same-VL serial ordering and overlap exclusion against currently running work. Quota-fallback retry hooks on the resume path must keep working.

## Dependencies

- **Task:** SP-903 (engine wire proves start-path slot-pool; reuse SP-897 helper API)

## Context to Read First

- GitHub #358 resume AC
- `src/batch/resume-multi-queue.mjs` — sticky lane queues + `Promise.all(laneExecutions)`
- `src/batch/engine-lanes/vl-slot-dispatch.mjs` (SP-897) — import only; do not edit
- `src/batch/engine.mjs` (SP-903) — start-path reference
- `Parent split: SP-897 helper + SP-903 wire — this packet = resume path`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/resume-multi-queue.mjs`
- `tests/batch/resume-concurrent.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/resume-concurrent.test.mjs` |
| reviewCommand | `bash scripts/spine-stet-contract-run.sh default SP-899` |
| fileScopeMustChange | `src/batch/resume-multi-queue.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/dashboard/**` |

## Steps

### Step 0: Preflight

- [ ] Map resume queue build vs SP-897 ready-VL selection (as used by SP-903)
- [ ] Confirm which resume tests cover multi-lane uneven completion

### Step 1: Slot-pool resume dispatch

- [ ] Replace sticky tick/lane barrier resume loop with VL→free-slot dispatch
- [ ] Import/reuse SP-897 helper API from `vl-slot-dispatch.mjs` (do **not** edit that file — SP-898 owns bind-time updates; amend SP-897 if the resume API is missing)
- [ ] Keep `runWithQuotaFallback` / resumable-task filters
- [ ] Preserve abort short-circuit behavior

### Step 2: Testing & Verification

- [ ] Run Contract `testCommand`
- [ ] Note any resume early-dispatch gap for SP-900 if uncovered

### Step 3: Documentation & Delivery

- [ ] Discoveries in STATUS
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — resume section (only if behavior wording is wrong; else SP-902)

## Completion Criteria

- [ ] Resume dispatches remaining ready VLs to free slots without tick barriers
- [ ] Overlap + maxParallel invariants hold on resume
- [ ] Contract green; `.DONE` present

## Git Commit Convention

- `feat(SP-899): resume VL slot-pool dispatch (#358)`

## Do NOT

- Reintroduce tick barriers on resume
- Change wave merge mixed-outcome policy
- Edit dashboard display (SP-901)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/`

## Amendments

- None
