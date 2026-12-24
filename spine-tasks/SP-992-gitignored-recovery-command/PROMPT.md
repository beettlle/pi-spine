# Task: SP-992 — Gitignored-dirt recovery command that works

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Changes the recovery command `spine status --diagnose` prints for gitignored-dirt failures. Operators paste it verbatim, so it must be correct for each case and must never suggest a destructive clean outside the lane worktree.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Closes #461 — For SP-966 (batch `20261220T213228-9b86`), diagnose suggested `git checkout <lane branch> && git rm -r --cached -- <path> && spine batch resume --force`. It could not work: the file was never in the index, the lane branch is checked out in the lane worktree, and the failed task needed a retry, not a forced resume.

1. **Recovery by case:** `buildGitignoredMergeRepairCommand` (`src/batch/diagnosis-merge-failure.mjs`) distinguishes:
   - **Untracked ignored (worktree-only):** remove the files **inside the lane worktree** (for example `git -C <laneWorktree> clean -fdX -- <paths>`). Never `git checkout <lane branch>` from the operator checkout.
   - **Tracked but ignored (index-tracked):** `git -C <laneWorktree> rm -r --cached -- <paths>`.
   Use the classification the engine already records (`classifyGitignoredPaths`: `indexTracked` vs `worktreeOnly`, or the "not in git index" wording in the `task.failed` journal output). Thread the lane worktree path and classification through `buildSuggestedCommand` (`src/batch/diagnosis-suggested-command.mjs`) from the existing context (`ctx.laneWorktree`, `ctx.gitignoredPaths`). When the lane worktree is unknown, fall back to a `<lane-worktree>` placeholder, not `git checkout`.
2. **Retry when failed:** when the task status is `failed`, the follow-up is `spine batch retry <taskId> && spine batch resume`, not `spine batch resume --force` (which prints `No pending tasks to resume.`).

## Dependencies

- **Task:** SP-976 (same issue; SP-976 stops the sidecar from failing tasks, this task fixes the recovery text)

## Context to Read First

- `src/batch/diagnosis-merge-failure.mjs` — `buildGitignoredMergeRepairCommand`, `inferMergeGitignoredFailure`
- `src/batch/diagnosis-suggested-command.mjs` — `buildSuggestedCommand` (gitignored branch)
- `src/batch/lane-commit.mjs` — `classifyGitignoredPaths`, `formatGitignoredRemediationMessage` (read only)
- `tests/batch/merge-gitignored-paths.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/diagnosis-merge-failure.mjs`
- `src/batch/diagnosis-suggested-command.mjs`
- `tests/batch/merge-gitignored-paths.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/batch/merge-gitignored-paths.test.mjs tests/config/preflight-tracked-gitignored.test.mjs` |
| fileScopeMustChange | `src/batch/diagnosis-merge-failure.mjs`, `tests/batch/merge-gitignored-paths.test.mjs` |
| fileScopeMustNotChange | `src/batch/lane-commit.mjs`, `src/batch/engine.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `buildGitignoredMergeRepairCommand` and `buildSuggestedCommand` (upstream); record callers and risk in STATUS
- [ ] `rg -l 'git rm -r --cached|buildGitignoredMergeRepairCommand' tests/` — add every hit that asserts the old command text to the Contract run (Amendments) or update it; list them in STATUS

### Step 1: Recovery command by case

- [ ] Worktree-only paths → `git -C <laneWorktree> clean -fdX -- …`, with no `git checkout <lane branch>`
- [ ] Index-tracked paths → `git -C <laneWorktree> rm -r --cached -- …`
- [ ] Failed task → follow-up is `spine batch retry <taskId> && spine batch resume`

### Step 2: Testing & Verification

- [ ] Regression tests in `tests/batch/merge-gitignored-paths.test.mjs` for untracked-ignored, tracked-ignored, unknown lane worktree, and failed-task follow-up
- [ ] Run Contract `testCommand` — exit 0
- [ ] Touched `src/batch/*.mjs` files stay ≤ 500 lines (`wc -l`)

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- None (record in STATUS any runbook text that quotes the old recovery, for a follow-up)

## Completion Criteria

- [ ] Diagnosis for untracked ignored files suggests a command that works from the operator checkout
- [ ] Regression tests cover untracked and tracked gitignored paths
- [ ] Scoped tests green

## Git Commit Convention

- `fix(SP-992): complete Step N — description`
- `test(SP-992): description`

## Do NOT

- Suggest `git clean` without `-C <laneWorktree>` (never clean the operator checkout)
- Change lane-commit behavior (SP-976)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
