# Task: SP-904 — Dashboard auto-fallback on preferred port busy

**Created:** 2026-11-30
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Silent port moves break bookmarked `--port N`; missing fallback blocks multi-repo `spine dashboard` on one machine.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 0
**Problem theory:** Bind is exact on preferred port (`--port` > config > 8109); `EADDRINUSE` fails. Banner can print requested port (`:0`) while `url` has the real listen port.

## Mission

Partial #388 — Auto-bind a free port when the preferred dashboard port is taken (`EADDRINUSE`) for default/config preferred path: try preferred, then bind `port: 0` (ephemeral) and print a busy→bound note. Keep **strict** fail for explicit `--port N` with `N > 0`. Support `--port 0` ephemeral bind. Always pass the **bound** port into `formatDashboardStartupMessage` so Listen and Open-in-browser agree. Docs wording is SP-905.

## Dependencies

- **None**

## Context to Read First

- GitHub #388 (ACs + out-of-scope)
- `bin/spine-dashboard.mjs` — `resolveDashboardPortWithSource`, `runSpineDashboard`, `formatDashboardStartupMessage`
- `src/dashboard/server.mjs` — `listenDashboardServer`
- `tests/dashboard/cli-startup.test.mjs`, `tests/dashboard/server.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `bin/spine-dashboard.mjs`
- `src/dashboard/server.mjs`
- `tests/dashboard/cli-startup.test.mjs`
- `tests/dashboard/server.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/dashboard/cli-startup.test.mjs tests/dashboard/server.test.mjs` |
| reviewCommand | `bash scripts/spine-stet-contract-run.sh default SP-904` |
| fileScopeMustChange | `bin/spine-dashboard.mjs`, `tests/dashboard/cli-startup.test.mjs` |
| fileScopeMustNotChange | `src/batch/**`, `src/planner/**`, `src/dashboard/snapshot-lanes.mjs` |

## Steps

### Step 0: Preflight

- [ ] Trace preferred-port resolution and listen/banner path
- [ ] Confirm Host allowlist already uses bound/localPort (SP-870)

### Step 1: Fallback listen + honest banner

- [ ] Default/config preferred: on `EADDRINUSE`, bind ephemeral (`port: 0`) and note preferred-busy → bound
- [ ] `--port N` with `N > 0`: strict fail on `EADDRINUSE` (no silent move)
- [ ] `--port 0`: ephemeral bind; print resolved port
- [ ] Pass **bound** port into `formatDashboardStartupMessage` (Listen + Open-in-browser match)

### Step 2: Testing & Verification

- [ ] Occupy preferred port; second dashboard bind succeeds + busy note
- [ ] `--port <busy>` with N>0 fails clearly
- [ ] Run Contract `testCommand`

### Step 3: Documentation & Delivery

- [ ] Discoveries in STATUS
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (operator docs are SP-905)

**Check If Affected:**
- `docs/QUICK-REFERENCE.md`, `docs/adoption/operator-runbook.md` — SP-905

## Completion Criteria

- [ ] Preferred-busy fallback works without config
- [ ] Strict `--port N>0`; `--port 0` ephemeral
- [ ] Banner uses bound port
- [ ] Contract green; `.DONE` present

## Git Commit Convention

- `feat(SP-904): dashboard preferred-port EADDRINUSE fallback (#388)`

## Do NOT

- Path-hash sticky ports, write `dashboard.url` discovery file, or auto-open browser (#388 out of scope)
- Edit snapshot-lanes / #327 display (SP-901)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/`

## Amendments

- None
