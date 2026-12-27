# Task: SP-1020 — Per-lane tool context for agentSession workers

**Created:** 2026-12-27
**Size:** S
**Type:** llm

## Review Level: 2 (Plan and Code)

**Risk:** Worker tools read lane identity from shared `process.env`. In-process `agentSession` lanes can mis-attribute progress, reviews, and gate requests. Wrong attribution is a correctness and isolation bug.
**Score:** 6/8 — Blast radius: 2, Pattern novelty: 2, Security: 1, Reversibility: 1
**Problem theory:** `startAgentSessionWorker` writes `process.env.PI_SPINE_ROOT` and stub `SPINE_TASK_FOLDER`. Tools in `extensions/spine/worker-tools.ts` and `bin/spine-report-progress.mjs` read `process.env`. After this fix, SP-1008's multi-lane fail-fast can be lifted because lanes no longer share identity. Parent split: SP-1009.

## Mission

Closes #317 — Give each `agentSession` lane its own tool context.

- Worker tools (`spine_review_step`, `spine_report_progress`, gate requests) read lane/task identity from that context, not from shared `process.env`.
- Stop writing lane identity (`SPINE_TASK_FOLDER` and similar) onto `process.env` from the engine.
- Two concurrent stub lanes that call `spine_report_progress` journal to the correct lane.
- Lift the SP-1008 multi-lane fail-fast only after isolation is proven.

First confirm whether `createAgentSession` supports per-session tool registration (`customTools`); if not, use `AsyncLocalStorage` or an equivalent in-process context. Do not make `agentSession` the default backend.

## Dependencies

- **Task:** SP-1019 (`agentSession` env and timeouts already pass through)

## Context to Read First

- Parent split: SP-1009 — this packet owns isolation and the guard lift
- `src/batch/agent-session-worker.mjs` — `process.env` writes
- `extensions/spine/worker-tools.ts` — tool handlers read `process.env`
- `bin/spine-report-progress.mjs` — progress CLI reads lane env
- `src/config/worker-backend.mjs` — SP-1008 guard to lift after isolation
- `tests/doctor/agentsession-multilane-guard.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/worker-spawn.mjs`
- `src/batch/agent-session-worker.mjs`
- `src/batch/agent-session-lane-context.mjs`
- `extensions/spine/worker-tools.ts`
- `bin/spine-report-progress.mjs`
- `src/config/worker-backend.mjs`
- `tests/batch/agent-session-lane-context.test.mjs`
- `tests/doctor/agentsession-multilane-guard.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/batch/agent-session-lane-context.test.mjs tests/batch/agent-session-abort.test.mjs tests/doctor/agentsession-multilane-guard.test.mjs` |
| fileScopeMustChange | `src/batch/agent-session-worker.mjs`, `extensions/spine/worker-tools.ts`, `tests/batch/agent-session-lane-context.test.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/dashboard/**` |
| artifactsMustExist | `tests/batch/agent-session-lane-context.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `startAgentSessionWorker` (upstream); record callers and risk
- [ ] Confirm whether `createAgentSession` supports per-session tool registration; record the choice in STATUS
- [ ] `wc -l src/batch/worker-spawn.mjs` — leaf context module if growth would exceed 500

### Step 1: Lane context and isolation

- [ ] Tools resolve lane identity from per-session context
- [ ] Engine no longer writes lane identity to `process.env`
- [ ] After isolation tests pass, multi-lane `agentSession` is no longer rejected by the SP-1008 guard

### Step 2: Testing & Verification

- [ ] Two-lane stub test: each `spine_report_progress` call journals to the correct lane
- [ ] `spine_review_step` works in `agentSession` stub mode
- [ ] Run Contract `testCommand` — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs land in SP-1012

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — agentSession notes

## Completion Criteria

- [ ] Multi-lane `agentSession` attributes tool calls to the correct lane
- [ ] No lane identity is written to `process.env` by the engine
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-1020): complete Step N — description`
- `test(SP-1020): description`

## Do NOT

- Make `agentSession` the default backend
- Lift the SP-1008 guard before isolation tests pass
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
