# Task: SP-1019 — Pass agentSession env and timeouts

**Created:** 2026-12-27
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** The `agentSession` spawn path currently drops `extraEnv`, `timeoutMs`, and `piTimeoutMs`. Matrix rows and profile overrides never reach the in-process worker. Parent split: SP-1009.
**Score:** 4/8 — Blast radius: 1, Pattern novelty: 1, Security: 1, Reversibility: 1
**Problem theory:** `spawnWorkerHandle` passes timeouts and `extraEnv` only to `spawnWorkerChild`. The `agentSession` branch calls `startAgentSessionWorker` without those fields.

## Mission

Partial #317 — Pass `extraEnv`, `timeoutMs`, and `piTimeoutMs` into the `agentSession` runner.

- `agentSession` spawn receives the same env and timeout fields as the subprocess path.
- Keep the SP-1008 multi-lane fail-fast in place.
- Do not change worker-tool identity or lift the isolation guard. That is SP-1020.
- `src/batch/worker-spawn.mjs` is 476 lines; use a leaf if growth would exceed 500.

## Dependencies

- **Task:** SP-1008 (fail-fast guard stays until isolation lands)

## Context to Read First

- Parent split: SP-1009 — env/timeout pass-through was split from per-lane tool context
- `src/batch/worker-spawn.mjs` — `agentSession` branch
- `src/batch/agent-session-worker.mjs` — session runner
- `src/batch/worker-host.mjs` — `spawnWorkerHandle` call site
- `tests/batch/agent-session-abort.test.mjs` — existing single-lane coverage

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/worker-spawn.mjs`
- `src/batch/agent-session-worker.mjs`
- `tests/batch/agent-session-env-timeouts.test.mjs`
- `tests/batch/agent-session-abort.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/batch/agent-session-env-timeouts.test.mjs tests/batch/agent-session-abort.test.mjs` |
| fileScopeMustChange | `src/batch/worker-spawn.mjs`, `src/batch/agent-session-worker.mjs`, `tests/batch/agent-session-env-timeouts.test.mjs` |
| fileScopeMustNotChange | `src/config/worker-backend.mjs`, `extensions/spine/worker-tools.ts`, `src/planner/**`, `src/dashboard/**` |
| artifactsMustExist | `tests/batch/agent-session-env-timeouts.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `spawnWorkerHandle` (upstream); record callers and risk in STATUS
- [ ] `wc -l src/batch/worker-spawn.mjs` — 476 lines; leaf module if growth would exceed 500

### Step 1: Pass-through env and timeouts

- [ ] `agentSession` spawn receives `extraEnv`, `timeoutMs`, and `piTimeoutMs`
- [ ] Multi-lane `agentSession` remains rejected by the SP-1008 guard

### Step 2: Testing & Verification

- [ ] Test proves `extraEnv` and timeouts reach the `agentSession` runner
- [ ] Existing single-lane abort coverage stays green
- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/worker-spawn.mjs` stays ≤ 500 lines

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs land in SP-1012

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — agentSession notes

## Completion Criteria

- [ ] `agentSession` spawn no longer drops `extraEnv`, `timeoutMs`, or `piTimeoutMs`
- [ ] SP-1008 multi-lane guard still rejects unsafe `agentSession`
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-1019): complete Step N — description`
- `test(SP-1019): description`

## Do NOT

- Lift the SP-1008 guard
- Change worker-tool identity (SP-1020)
- Make `agentSession` the default backend
- Push `worker-spawn.mjs` over 500 lines
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
