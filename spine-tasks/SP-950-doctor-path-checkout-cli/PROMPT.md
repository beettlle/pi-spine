# Task: SP-950 — doctor PATH checkout CLI

**Created:** 2026-12-12
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Doctor and preflight PATH remediations still tell operators to `npm link`. Dogfood on this checkout then runs a stale global binary and can reproduce PATH-skew failures.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 1
**Problem theory:** `buildStalePathDoctorCheck` sets `suggestedCommand` to `cd <packageRoot> && npm link` when PATH `spine` is missing, unstatable, or stale. Preflight copies that string, with a matching `npm link` fallback in `checkStalePathSpine`. The checkout CLI `node bin/spine.mjs` already exists and is the dogfood policy.

## Mission

Make PATH-stale and PATH-missing doctor/preflight remediations prefer the checkout CLI `node bin/spine.mjs`. Keep the existing warning, stale labels, and preflight version-mismatch block. `npm link` may remain a consumer alternative in detail text, but it is no longer the suggested command. Do not change duplicate-install remediations.

## Dependencies

- **None**

## Context to Read First

- `src/doctor/stale-path.mjs` — missing / unstatable / stale `suggestedCommand`
- `src/config/spine-preflight-lib.mjs` — `checkStalePathSpine` fallback suggestion
- `tests/doctor/stale-path.test.mjs` — current `npm link` assertions
- `tests/spine-preflight.test.mjs` — preflight assertion that the suggestion includes `npm link`
- `docs/adoption/operator-runbook.md` — PATH / checkout CLI section (read only)

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/doctor/stale-path.mjs`
- `src/config/spine-preflight-lib.mjs`
- `tests/doctor/stale-path.test.mjs`
- `tests/spine-preflight.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/doctor/stale-path.test.mjs tests/spine-preflight.test.mjs` |
| fileScopeMustChange | `src/doctor/stale-path.mjs`, `tests/doctor/stale-path.test.mjs`, `tests/spine-preflight.test.mjs` |
| fileScopeMustNotChange | `src/doctor/duplicate-install.mjs`, `src/batch/**`, `bin/**` |

## Steps

### Step 0: Preflight

- [ ] Confirm doctor missing/stale suggestions currently include `npm link`
- [ ] Confirm preflight stale-path suggestion currently includes `npm link`

### Step 1: Prefer the checkout CLI

- [ ] Missing, unstatable, and stale PATH checks suggest `node bin/spine.mjs` from the package root
- [ ] Preflight stale-path `suggestedCommand` matches that checkout CLI
- [ ] Warning, stale label, and version-mismatch preflight block stay the same
- [ ] Tests assert the checkout CLI suggestion

### Step 2: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] `rg -l 'stale-path|npm link' tests/doctor/stale-path.test.mjs tests/spine-preflight.test.mjs` — run every hit in the scoped command
- [ ] Run Contract `testCommand` — exit 0
- [ ] Fix all failures

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — only if it quotes the old doctor `npm link` suggestion as the primary remediations

## Completion Criteria

- [ ] Doctor and preflight PATH remediations prefer `node bin/spine.mjs`
- [ ] Existing stale/missing warning and preflight version block remain
- [ ] Scoped tests green; Contract verified

## Git Commit Convention

- `fix(SP-950): complete Step N — description`
- `test(SP-950): description`

## Do NOT

- Change `src/doctor/duplicate-install.mjs` remediations
- Turn the PATH warning into a doctor failure
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
