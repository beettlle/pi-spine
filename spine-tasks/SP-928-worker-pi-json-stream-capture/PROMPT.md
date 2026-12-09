# Task: SP-928 — worker pi json stream capture

**Created:** 2026-12-09
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Long `pi --mode json` sessions die with ENOBUFS when spawnSync buffers the whole stdout.
**Score:** 5/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 2

**Problem theory:** `spine-worker-runner` uses `spawnSync` with a fixed `maxBuffer`; whole-session NDJSON exceeds it and kills salvageable work.

## Mission

Closes #422 — Stop buffering the entire `pi --mode json` worker session in a single `spawnSync` `maxBuffer`. Stream stdout/stderr to a bounded on-disk capture (or equivalent non-maxBuffer path), keep usage sidecar / exit handling, and preserve a clear ENOBUFS/disk-full failure mode with an actionable hint. Document `WORKER_PI_JSON_MAX_BUFFER` only if an env cap remains as a safety valve.

## Dependencies

- **None**

## Context to Read First

- GitHub #422 — HarmoniAudio ENOBUFS failures
- `bin/spine-worker-runner.mjs` — `WORKER_PI_JSON_MAX_BUFFER` + `spawnSync`
- `src/batch/pi-json-usage.mjs` — usage parse from result stdout

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `bin/spine-worker-runner.mjs`
- `src/batch/pi-json-usage.mjs`
- `tests/batch/worker-pi-json-stream.test.mjs`
- `docs/adoption/operator-runbook.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/worker-pi-json-stream.test.mjs` |
| fileScopeMustChange | `bin/spine-worker-runner.mjs`, `tests/batch/worker-pi-json-stream.test.mjs` |
| fileScopeMustNotChange | `src/batch/resume-multi.mjs` |
| artifactsMustExist | `tests/batch/worker-pi-json-stream.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Confirm spawnSync maxBuffer kill path and usage sidecar dependencies
- [ ] Choose stream-to-file or spawn+incremental parse without whole-session RAM buffer

### Step 1: Stream capture + docs

- [ ] Replace whole-session spawnSync maxBuffer dependency for worker pi json
- [ ] Keep usage sidecar persistence and non-zero/timeout exit semantics
- [ ] Add regression test proving oversized session output no longer fails solely via ENOBUFS maxBuffer
- [ ] Add a short operator-runbook note for the new capture behavior / remaining env knobs

### Step 2: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/adoption/operator-runbook.md` — worker pi json capture / ENOBUFS

**Check If Affected:**
- None

## Completion Criteria

- [ ] Worker sessions are not killed solely by spawnSync whole-stdout maxBuffer
- [ ] Usage sidecar still records provider usage when pi reports it
- [ ] Runbook documents the behavior; lint/typecheck/Contract pass

## Git Commit Convention

- `fix(SP-928): complete Step N — description`
- `feat(SP-928): complete Step N — description`
- `docs(SP-928): complete Step N — description`
- `test(SP-928): description`

## Do NOT

- Disable contract verify maxBuffer (#86) or confuse the two buffers
- Change reviewer spawn paths except shared helpers if required
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
