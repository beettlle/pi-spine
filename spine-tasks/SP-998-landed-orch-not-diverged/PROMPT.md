# Task: SP-998 — Post-land fix commits are not human_base_diverged

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** `inspectHumanBaseSync` feeds `reconcileBatch` diagnosis and `spine sync-base`. Too broad a change would hide real pre-integrate divergence, where human commits overlap an orch branch that has **not** landed yet. That case must keep reporting `human_base_diverged`.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 2

## Mission

Closes #462 — The release flow fixes post-integrate regressions directly on `main` (release skill §4.3a). In v2.43.0 wave 1 (batch `20261220T185535-2d64`), `spine integrate` landed merge `6e68b8ec`, then fix commit `d949046b` touched two paths the land also touched. `spine status --diagnose` then reported `human_base_diverged` and recommended `spine sync-base`, which failed with `Overlapping paths: …`. The orch branch was already an ancestor of `main` (`git merge-base --is-ancestor orch/… main` succeeded) and `spine batch complete` worked.

In `inspectHumanBaseSync` (`src/batch/reconcile-classify.mjs`): when the resolved orch ref is an ancestor of the human `HEAD` (the land is already in the operator's checkout), overlapping later commits are normal post-land fixes, not divergence. Do not return `human_base_diverged` in that case; fall through to the existing landed-state logic, so diagnosis becomes `completed` (or suggests `spine batch complete`). When the orch land is **not** yet in `HEAD`, keep today's overlap check unchanged.

`src/batch/reconcile-classify.mjs` is at 489 lines (500-line cap). Keep the change to a few lines; if a helper is needed, put it in a small leaf module (for example `src/batch/human-base-landed.mjs`) and add it to File Scope in Amendments.

## Dependencies

- **None**

## Context to Read First

- `src/batch/reconcile-classify.mjs` — `inspectHumanBaseSync` (L383–L489), `listHumanOnlyPaths`, `keepPathsWithDifferentContent`
- `src/batch/reconcile-batch.mjs` — how `humanBaseSync` sets diagnosis (around L257, L429)
- `src/cli/sync-base.mjs` — second caller (L97)
- `tests/batch/integrate-sync-base.test.mjs` — existing divergence tests (L118 overlap case must stay green)

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/reconcile-classify.mjs`
- `tests/batch/human-base-post-land-fix.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/batch/human-base-post-land-fix.test.mjs tests/batch/integrate-sync-base.test.mjs tests/batch/reconcile-git-error.test.mjs` |
| fileScopeMustChange | `src/batch/reconcile-classify.mjs`, `tests/batch/human-base-post-land-fix.test.mjs` |
| fileScopeMustNotChange | `src/cli/sync-base.mjs`, `src/batch/engine.mjs`, `src/planner/**` |
| artifactsMustExist | `tests/batch/human-base-post-land-fix.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `inspectHumanBaseSync` (upstream); record callers and risk in STATUS
- [ ] Read the L118 overlap test in `tests/batch/integrate-sync-base.test.mjs`; record whether its orch ref is an ancestor of `HEAD` (it must not be, or the test shape needs discussion in STATUS before changing it)

### Step 1: Landed-orch short-circuit

- [ ] Orch ref ancestor of human `HEAD` → no `human_base_diverged`; landed-state logic decides; pre-land overlap unchanged

### Step 2: Testing & Verification

- [ ] `tests/batch/human-base-post-land-fix.test.mjs` (temp git repo): orch merged into `main`, then a human commit on `main` changes an orch-touched path → not `human_base_diverged`, and `reconcileBatch` diagnosis is `completed` or suggests `spine batch complete`; pre-land overlap → still `human_base_diverged`
- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/reconcile-classify.mjs` stays ≤ 500 lines (`wc -l`)

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- None

## Completion Criteria

- [ ] Orch-is-ancestor-of-base plus overlapping later commits → no `human_base_diverged`
- [ ] Pre-land overlap still diagnosed as divergence
- [ ] Scoped tests green

## Git Commit Convention

- `fix(SP-998): complete Step N — description`
- `test(SP-998): description`

## Do NOT

- Change `spine sync-base` behavior for genuine pre-land divergence
- Push `src/batch/reconcile-classify.mjs` over the 500-line LOC cap
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
