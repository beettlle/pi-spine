# Task: SP-1025 — Aggregate branch coverage threshold

**Created:** 2026-12-27
**Size:** S
**Type:** llm
**Profile:** allegretto

## Review Level: 1 (Plan Only)

**Risk:** CI currently gates only aggregate line coverage. Branch regressions can land without failing `coverage:check`.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1
**Problem theory:** `scripts/coverage-policy.mjs` exposes `COVERAGE_THRESHOLD = 77` and one file floor. `parseAggregateLineCoverage` reads only the line column. `run-coverage.mjs` never checks branch coverage. Parent split: SP-1014.

## Mission

Partial #323 — Gate aggregate branch coverage.

- Add `BRANCH_COVERAGE_THRESHOLD` starting at 75, unless a fresh `npm run coverage:check` shows HEAD below that. If HEAD is below 75, set the threshold just under the measured baseline and record the number in STATUS.
- Parse the branch column in `scripts/coverage-parse.mjs` and enforce the threshold in `scripts/run-coverage.mjs`.
- Keep the existing 77% line gate and the slash-commands file floor.
- Do not add recovery-module floors. That is SP-1026.
- Verify `git ls-files coverage` is empty and `coverage/` is gitignored. Do not commit coverage artifacts.

## Dependencies

- **None**

## Context to Read First

- Parent split: SP-1014 — this packet owns the aggregate branch gate
- `scripts/coverage-policy.mjs` — line threshold and file floors
- `scripts/coverage-parse.mjs` — line-only parsers
- `scripts/run-coverage.mjs` — enforcement
- `tests/batch/contract-verify.test.mjs` — existing `parseAggregateLineCoverage` test
- `.gitignore` — `coverage/`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `scripts/coverage-policy.mjs`
- `scripts/coverage-parse.mjs`
- `scripts/run-coverage.mjs`
- `tests/coverage/branch-threshold.test.mjs`
- `tests/batch/contract-verify.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/coverage/branch-threshold.test.mjs tests/batch/contract-verify.test.mjs` |
| fileScopeMustChange | `scripts/coverage-policy.mjs`, `scripts/coverage-parse.mjs`, `scripts/run-coverage.mjs`, `tests/coverage/branch-threshold.test.mjs` |
| fileScopeMustNotChange | `.github/workflows/ci.yml`, `.github/workflows/real-pi.yml`, `src/batch/engine.mjs` |
| artifactsMustExist | `tests/coverage/branch-threshold.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `parseAggregateLineCoverage` (upstream); record callers and risk
- [ ] Measure current aggregate branch coverage; record the number in STATUS
- [ ] Confirm `git ls-files coverage` is empty

### Step 1: Enforce branch threshold

- [ ] `coverage:check` fails when aggregate branch coverage is below the threshold
- [ ] Existing 77% line gate still applies

### Step 2: Testing & Verification

- [ ] Unit tests parse branch columns and report threshold failures without running the full suite
- [ ] Run Contract `testCommand` — exit 0
- [ ] `git ls-files coverage` returns nothing

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs land in SP-1016

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — coverage notes

## Completion Criteria

- [ ] Branch coverage is a blocking coverage gate
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-1025): complete Step N — description`
- `test(SP-1025): description`

## Do NOT

- Add recovery-module file floors (SP-1026)
- Change CI workflow files (SP-1015)
- Switch coverage tooling
- Commit files under `coverage/`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
