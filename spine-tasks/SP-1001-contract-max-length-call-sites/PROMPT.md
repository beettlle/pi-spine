# Task: SP-1001 — Honor configured Contract command length at parse call sites

**Created:** 2026-12-26
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Preflight, worker-host, matrix, lane-commit, and contract review call `parseContract(markdown)` with no config. After SP-999 a raised `contract.testCommandMaxLength` would pass `spine tasks validate` and still fail later at those sites with the default 500-character error.
**Score:** 3/8 — Blast radius: 2, Pattern novelty: 0, Security: 1, Reversibility: 0

## Mission

Partial #472 — After SP-999, every production `parseContract` caller that already has loaded spine config must pass the configured `contract.testCommandMaxLength` (or the whole `contract` object) so preflight, contract review, execute preflight, matrix, and lane-commit honor the same limit as `spine tasks validate`. Callers that have no config keep the default 500.

Known call sites on current `main` (re-`rg` and record any extra sites in STATUS):

- `src/batch/engine-lanes/review-final.mjs` — contract review
- `src/batch/worker-host.mjs`
- `src/batch/engine-lanes/matrix-run.mjs`
- `src/batch/lane-commit.mjs`
- `src/config/preflight/integrate-plan.mjs`
- `src/config/spine-preflight-lib.mjs`
- `src/config/preflight/discovery.mjs` already passes `config.contract` into `validatePrompt`; confirm that path uses the configured limit after SP-999

Keep `parseContract(markdown)` valid with the default limit so tests and config-less callers stay compatible.

## Dependencies

- **Task:** SP-999 (config key and parse options must exist)

## Context to Read First

- `src/tasks/packet/parse-prompt.mjs` — `parseContract` signature after SP-999
- `rg -n 'parseContract\\(' src`
- `src/batch/engine-lanes/review-final.mjs` — `runContractVerifyGate`
- `src/config/preflight/discovery.mjs` — `checkTasksValidate`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/engine-lanes/review-final.mjs`
- `src/batch/worker-host.mjs`
- `src/batch/engine-lanes/matrix-run.mjs`
- `src/batch/lane-commit.mjs`
- `src/config/preflight/integrate-plan.mjs`
- `src/config/spine-preflight-lib.mjs`
- `src/config/preflight/discovery.mjs`
- `tests/batch/contract-command-max-length-call-sites.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/batch/contract-command-max-length-call-sites.test.mjs tests/batch/contract-command-max-length.test.mjs` |
| fileScopeMustChange | `src/batch/engine-lanes/review-final.mjs`, `src/batch/worker-host.mjs`, `tests/batch/contract-command-max-length-call-sites.test.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `docs/**` |
| artifactsMustExist | `tests/batch/contract-command-max-length-call-sites.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Confirm SP-999 landed: `contract.testCommandMaxLength` exists and `parseContract` accepts options
- [ ] `rg -n 'parseContract\\(' src` and record every caller plus whether that caller has loaded config

### Step 1: Pass the configured limit

- [ ] Each config-aware `parseContract` caller listed in the Mission passes the configured limit
- [ ] Config-less callers still use the default 500

### Step 2: Testing & Verification

- [ ] `tests/batch/contract-command-max-length-call-sites.test.mjs`: with a raised limit, a command longer than 500 is accepted by at least contract review parse and preflight validate; default still rejects 501
- [ ] Run Contract `testCommand` — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (SP-1000 documents the key)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Contract review and preflight honor a raised `contract.testCommandMaxLength`
- [ ] Default 500 still applies when the key is unset
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-1001): complete Step N — description`
- `test(SP-1001): description`

## Do NOT

- Change the default 500
- Change the #268 metacharacter scanner
- Document the key (SP-1000)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
