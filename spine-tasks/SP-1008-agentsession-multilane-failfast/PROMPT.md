# Task: SP-1008 — Fail fast when agentSession cannot isolate lanes

**Created:** 2026-12-27
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** This repo sets `lanes.maxParallel` to 2. Opt-in `agentSession` with more than one lane currently starts anyway, then worker tools fail or attribute work to the wrong lane.
**Score:** 4/8 — Blast radius: 2, Pattern novelty: 1, Security: 1, Reversibility: 0
**Problem theory:** `buildWorkerBackendDoctorCheck` only checks that the pi-coding-agent peer is installed. Preflight does not reject `lanes.workerBackend: agentSession` when `lanes.maxParallel > 1` or when matrix `extraEnv` is required.

## Mission

Partial #317 — Reject multi-lane `agentSession` with a clear doctor/preflight error until per-lane tool context lands.

When `lanes.workerBackend` is `agentSession` and `lanes.maxParallel > 1`, doctor fails closed and names the isolation gap. Preflight already includes doctor, so the same check surfaces there. Matrix rows that need `extraEnv` also fail closed. Single-lane `agentSession` stays allowed. Default subprocess is unchanged. Do not edit `src/config/spine-preflight-lib.mjs` (SP-1005).

## Dependencies

- **None**

## Context to Read First

- `src/config/worker-backend.mjs` — `buildWorkerBackendDoctorCheck`
- `src/batch/worker-spawn.mjs` — `agentSession` branch omits `extraEnv` and timeouts
- `src/doctor/run-doctor-checks.mjs` — doctor wiring
- `.spine/spine-config.json` — this repo uses `maxParallel: 2`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/config/worker-backend.mjs`
- `src/doctor/run-doctor-checks.mjs`
- `tests/doctor/agentsession-multilane-guard.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/doctor/agentsession-multilane-guard.test.mjs` |
| fileScopeMustChange | `src/config/worker-backend.mjs`, `tests/doctor/agentsession-multilane-guard.test.mjs` |
| fileScopeMustNotChange | `src/batch/agent-session-worker.mjs`, `extensions/spine/worker-tools.ts` |
| artifactsMustExist | `tests/doctor/agentsession-multilane-guard.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `startAgentSessionWorker` and `buildWorkerBackendDoctorCheck` (upstream); record callers and risk
- [ ] Confirm doctor currently warns but does not fail multi-lane `agentSession`

### Step 1: Fail closed on unsafe agentSession

- [ ] `agentSession` + `maxParallel > 1` → doctor/preflight `ok: false` with a clear message
- [ ] Single-lane `agentSession` and default subprocess still pass the backend check
- [ ] Matrix `extraEnv` required → same fail-closed message

### Step 2: Testing & Verification

- [ ] Test: multi-lane agentSession config fails the guard
- [ ] Test: single-lane agentSession still allowed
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

- [ ] Multi-lane `agentSession` cannot start through doctor/preflight
- [ ] Default subprocess is unchanged
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-1008): complete Step N — description`
- `test(SP-1008): description`

## Do NOT

- Implement per-lane tool context (SP-1009)
- Make `agentSession` the default backend
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
