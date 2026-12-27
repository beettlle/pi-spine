# Task: SP-1015 — Real-Pi workflow runs or skips explicitly

**Created:** 2026-12-27
**Size:** S
**Type:** llm
**Profile:** allegretto

## Review Level: 1 (Plan Only)

**Risk:** The real-Pi job is `continue-on-error: true` and currently calls a script that fails when `pi` is missing, then hides the failure. CI coverage also uses `--if-present`, which would pass if the script were renamed.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1
**Problem theory:** `.github/workflows/real-pi.yml` never puts `node_modules/.bin` on PATH, so `command -v pi` fails after `npm ci`. The else branch runs `./scripts/real-pi-adoption-e2e.sh`, whose line 26 fails on missing `pi`. `continue-on-error` hides that. `.github/workflows/ci.yml` still runs `npm run coverage:check --if-present`.

## Mission

Closes #323 — Make the real-Pi workflow actually run or skip explicitly, show failures, and drop the silent coverage `--if-present`.

- Put `node_modules/.bin` on PATH (or install a pinned `pi`) so a real batch can run after `npm ci`.
- If `pi` is still missing, emit an explicit skip and a job summary. Do not call the E2E script in a way that fails then hides the failure.
- Remove `continue-on-error: true` so failures are visible.
- Change CI to `npm run coverage:check` with no `--if-present`.
- Reconfirm `git ls-files coverage` is empty.

## Dependencies

- **None**

## Context to Read First

- `.github/workflows/real-pi.yml`
- `.github/workflows/ci.yml` — coverage step
- `scripts/real-pi-adoption-e2e.sh` — fails if `pi` is missing
- `docs/adoption/real-pi-e2e.md`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `.github/workflows/real-pi.yml`
- `.github/workflows/ci.yml`
- `scripts/real-pi-adoption-e2e.sh`
- `tests/arch/ci-real-pi-workflow.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/arch/ci-real-pi-workflow.test.mjs` |
| fileScopeMustChange | `.github/workflows/real-pi.yml`, `.github/workflows/ci.yml`, `tests/arch/ci-real-pi-workflow.test.mjs` |
| fileScopeMustNotChange | `scripts/coverage-policy.mjs`, `src/**` |
| artifactsMustExist | `tests/arch/ci-real-pi-workflow.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Read `real-pi.yml` and `ci.yml`; record `continue-on-error`, PATH handling, and `--if-present`
- [ ] Confirm `scripts/real-pi-adoption-e2e.sh` fails when `pi` is missing

### Step 1: Workflow and CI gate

- [ ] Real-Pi job puts local `pi` on PATH or installs it, then runs a real batch
- [ ] Missing `pi` is an explicit skip with a job summary
- [ ] `continue-on-error` is gone
- [ ] `ci.yml` runs `npm run coverage:check` without `--if-present`

### Step 2: Testing & Verification

- [ ] Arch test reads both workflows and asserts the PATH/skip/`continue-on-error`/`--if-present` outcomes
- [ ] Run Contract `testCommand` — exit 0
- [ ] `git ls-files coverage` returns nothing

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs land in SP-1016

**Check If Affected:**
- `docs/adoption/real-pi-e2e.md` — CI notes

## Completion Criteria

- [ ] Real-Pi workflow runs a real batch or reports an explicit skip
- [ ] Failures are visible
- [ ] CI coverage step cannot silently skip
- [ ] Scoped tests green

## Git Commit Convention

- `ci(SP-1015): complete Step N — description`
- `test(SP-1015): description`

## Do NOT

- Change coverage-policy floors (SP-1025, SP-1026)
- Trigger a live `workflow_dispatch` unless the operator asks
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
