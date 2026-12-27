# Task: SP-1026 — Recovery-module coverage floors

**Created:** 2026-12-27
**Size:** S
**Type:** llm
**Profile:** allegretto

## Review Level: 1 (Plan Only)

**Risk:** Recovery modules (integrate, resume, sync-base) can regress without failing `coverage:check` if they have no per-file floors.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1
**Problem theory:** File floors currently cover only `extensions/spine/slash-commands.ts`. Issue #323 asks for recovery-module floors just below current HEAD numbers. Parent split: SP-1014.

## Mission

Partial #323 — Add per-file floors for the recovery cluster.

- Add per-file floors for `src/batch/integrate.mjs`, `src/batch/integrate-worktree.mjs`, `src/batch/resume.mjs`, `src/batch/resume-multi-lanes.mjs`, `src/cli/sync-base.mjs`, and `src/batch/lane-dirty-check-commit.mjs`, just below current HEAD numbers. Prioritize `lane-dirty-check-commit.mjs` and `resume-multi-lanes.mjs`.
- Keep the existing 77% line gate, the slash-commands file floor, and the SP-1025 branch threshold.
- Verify `git ls-files coverage` is empty. Do not commit coverage artifacts.

## Dependencies

- **Task:** SP-1025 (shared coverage scripts; branch gate lands first)

## Context to Read First

- Parent split: SP-1014 — this packet owns recovery-module floors
- `scripts/coverage-policy.mjs` — `FILE_COVERAGE_THRESHOLDS`
- `scripts/coverage-parse.mjs` — per-file parsers
- `scripts/run-coverage.mjs` — enforcement
- Landed STATUS notes from SP-1025

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `scripts/coverage-policy.mjs`
- `scripts/coverage-parse.mjs`
- `scripts/run-coverage.mjs`
- `tests/coverage/branch-floors.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/coverage/branch-floors.test.mjs tests/coverage/branch-threshold.test.mjs` |
| fileScopeMustChange | `scripts/coverage-policy.mjs`, `tests/coverage/branch-floors.test.mjs` |
| fileScopeMustNotChange | `.github/workflows/ci.yml`, `.github/workflows/real-pi.yml`, `src/batch/engine.mjs` |
| artifactsMustExist | `tests/coverage/branch-floors.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `findFileCoverageFailures` (upstream); record callers and risk
- [ ] Measure the six recovery-module rows; record numbers in STATUS
- [ ] Confirm `git ls-files coverage` is empty

### Step 1: Enforce recovery-module floors

- [ ] Per-file floors exist for the recovery modules
- [ ] Existing 77% line gate and SP-1025 branch threshold still apply

### Step 2: Testing & Verification

- [ ] Unit tests report floor failures without running the full suite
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

- [ ] Recovery modules have per-file floors
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-1026): complete Step N — description`
- `test(SP-1026): description`

## Do NOT

- Change CI workflow files (SP-1015)
- Switch coverage tooling
- Commit files under `coverage/`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
