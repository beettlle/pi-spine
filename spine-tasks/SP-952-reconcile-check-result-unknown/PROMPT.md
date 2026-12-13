# Task: SP-952 — reconcile CheckResult unknown

**Created:** 2026-12-12
**Size:** S
**Type:** llm

## Review Level: 2 (Plan and Code)

**Risk:** Reconcile git helpers still return conservative `false` / `[]` when a probe cannot run. Callers that skip `gitInspectionError` can treat a timeout as a confident "no". `inspectGitState` feeds integrate, resume, sync-base, and dashboard.
**Score:** 5/8 — Blast radius: 2, Pattern novelty: 1, Security: 1, Reversibility: 1
**Problem theory:** #310 / SP-868 already records fatal probe failures in `gitInspectionError`, and diagnosis maps that to `git_unavailable`. The helper return values are still the definitive-no values. #361 remaining AC requires those helpers to surface CheckResult `unknown` so a check that could not run is neither pass nor a confident no.

## Mission

Partial #361 — Make reconcile git helpers return CheckResult `unknown` when a probe fails fatally (timeout, missing git, signal), while a definitive git "no" (exit 1 or 128) stays a real negative. Keep `gitInspectionError` and the `git_unavailable` diagnosis. Journal `check.unknown` with `{ check, site, error }` when batch context exists. Do not undo #310 fail-closed diagnosis.

## Dependencies

- **None**

## Context to Read First

- GitHub #361 remaining AC: reconcile git helpers
- Parent split: SP-929 — CheckResult type; SP-868 / #310 — `gitInspectionError` and `git_unavailable`
- `src/batch/check-result.mjs`
- `src/batch/reconcile-classify.mjs` — `probeGit`, `isInsideGitRepo`, `gitRefExists`, `gitIsAncestor`, list helpers
- `src/batch/reconcile-diagnosis.mjs` — `gitInspectionError` → `git_unavailable`
- `tests/batch/reconcile-git-error.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/reconcile-classify.mjs`
- `src/batch/reconcile-diagnosis.mjs`
- `tests/batch/reconcile-git-error.test.mjs`
- `tests/batch/check-result-reconcile.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/reconcile-git-error.test.mjs tests/batch/check-result-reconcile.test.mjs` |
| fileScopeMustChange | `src/batch/reconcile-classify.mjs`, `tests/batch/check-result-reconcile.test.mjs` |
| fileScopeMustNotChange | `src/batch/contract-exec.mjs`, `src/batch/gate-auto-approve-checks.mjs`, `src/batch/check-result.mjs` |
| artifactsMustExist | `tests/batch/check-result-reconcile.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Confirm fatal probe failures still return `null` / `false` / `[]` after recording `gitInspectionError`
- [ ] Confirm diagnosis already returns `git_unavailable` when `gitInspectionError` is set
- [ ] Confirm exit 1/128 remains a definitive git "no"

### Step 1: Surface unknown vs definitive no

- [ ] Fatal helper failures produce CheckResult `unknown` with the probe error
- [ ] Definitive git "no" is not `unknown`
- [ ] `inspectGitState` / diagnosis still fail closed: fatal probes become `git_unavailable`, not `limbo_stale` or a confident unmerged/missing-ref classification
- [ ] `check.unknown` is journaled when batch context exists

### Step 2: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] `rg -l 'gitInspectionError|git_unavailable|inspectGitState' tests/batch/reconcile-git-error.test.mjs tests/batch/check-result-reconcile.test.mjs` — run every hit in the scoped command
- [ ] New tests inject timeout/fatal probe failures and assert unknown, not `false`/`[]`
- [ ] Run Contract `testCommand` — exit 0
- [ ] Fix all failures

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md, including journal event name and any helper API change
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None — operator docs are SP-949

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — deferred to SP-949

## Completion Criteria

- [ ] Fatal reconcile git probes are CheckResult `unknown`
- [ ] Definitive git negatives stay negatives
- [ ] Diagnosis still returns `git_unavailable` on inspection failure
- [ ] Existing #310 reconcile tests remain green; Contract verified

## Git Commit Convention

- `fix(SP-952): complete Step N — description`
- `test(SP-952): description`

## Do NOT

- Map fatal probe failures back to a confident `false` or `[]` with no unknown signal
- Treat missing refs / not-an-ancestor (exit 1/128) as `git_unavailable`
- Change contract change-list code (SP-951)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
