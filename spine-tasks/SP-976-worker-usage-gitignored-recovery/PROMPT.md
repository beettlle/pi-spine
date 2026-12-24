# Task: SP-976 — Worker usage sidecar never fails a done task

**Created:** 2026-12-24
**Size:** M
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** `lane-commit.mjs` decides whether a finished lane commits or fails closed. Over-broad filtering could let real gitignored edits slip through silently; the filter must match only the engine-owned sidecar basename.
**Score:** 4/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 2

## Mission

Closes #461 — SP-966 (batch `20261220T213228-9b86`) finished, wrote `.DONE`, passed review, then failed `GitignoredDirtyWorktree` because the only dirty file was the engine's own untracked `worker-usage.json` sidecar. The suggested recovery (`git checkout <lane branch> && git rm -r --cached … && spine batch resume --force`) could not work.

1. **Sidecar never counts:** In `src/batch/lane-commit.mjs`, drop paths matching `isWorkerUsageSidecarPath` (`src/batch/worker-usage-sidecar.mjs`) from the gitignored-path set **before** the fail-closed `GitignoredDirtyWorktree` decision (around L342–L390). If only sidecars remain, the lane returns `ok: true, committed: false`, like other skipped ignored paths.
2. **Recovery split by case:** `buildGitignoredMergeRepairCommand` (`src/batch/diagnosis-merge-failure.mjs`) must distinguish:
   - **Untracked ignored (worktree-only):** suggest removing the files **inside the lane worktree** (for example `rm -- <laneWorktree>/<path>` or `git -C <laneWorktree> clean -fdX -- <paths>`). Never `git checkout <lane branch>` from the operator checkout, because the branch is checked out in the lane worktree.
   - **Tracked but ignored (index-tracked):** keep `git rm -r --cached`, run with `git -C <laneWorktree>`.
   Use the classification the engine already records (`classifyGitignoredPaths`: `indexTracked` vs `worktreeOnly`, or the "not in git index" wording in the journal). Thread the lane worktree path and classification through `diagnosis-suggested-command.mjs` from the existing context (`ctx.laneWorktree`, `ctx.gitignoredPaths`).
3. **Retry when failed:** When the task status is `failed`, the suggested follow-up is `spine batch retry <taskId> && spine batch resume`, not `spine batch resume --force` (which prints `No pending tasks to resume.`).

## Dependencies

- **None**

## Context to Read First

- `src/batch/lane-commit.mjs` — gitignored handling (L340–L392), `classifyGitignoredPaths`, `formatGitignoredRemediationMessage`
- `src/batch/worker-usage-sidecar.mjs` — `isWorkerUsageSidecarPath`
- `src/batch/diagnosis-merge-failure.mjs` — `buildGitignoredMergeRepairCommand`
- `src/batch/diagnosis-suggested-command.mjs` — `buildSuggestedCommand` (gitignored branch)
- `tests/batch/merge-gitignored-paths.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/lane-commit.mjs`
- `src/batch/diagnosis-merge-failure.mjs`
- `src/batch/diagnosis-suggested-command.mjs`
- `tests/batch/merge-gitignored-paths.test.mjs`
- `tests/batch/lane-commit-worker-usage-sidecar.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/batch/lane-commit-worker-usage-sidecar.test.mjs tests/batch/merge-gitignored-paths.test.mjs tests/config/preflight-tracked-gitignored.test.mjs` |
| fileScopeMustChange | `src/batch/lane-commit.mjs`, `src/batch/diagnosis-merge-failure.mjs`, `tests/batch/lane-commit-worker-usage-sidecar.test.mjs` |
| fileScopeMustNotChange | `src/batch/engine.mjs`, `src/planner/**` |
| artifactsMustExist | `tests/batch/lane-commit-worker-usage-sidecar.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `buildGitignoredMergeRepairCommand` and the lane-commit function that returns `GitignoredDirtyWorktree` (upstream); record callers and risk in STATUS
- [ ] `rg -l 'git rm -r --cached|GitignoredDirtyWorktree|buildGitignoredMergeRepairCommand' tests/` — add every hit that asserts the old command text to the Contract run or update it; list them in STATUS
- [ ] Find out why the SP-881 sanitize re-clean did not remove the sidecar in SP-966 (it was rewritten after sanitize, or sanitize skips it); record the finding in STATUS

### Step 1: Sidecar filter in lane commit

- [ ] Sidecar-only gitignored dirt returns `ok: true, committed: false`; mixed sidecar plus a real ignored path still fails closed and lists only the real path

### Step 2: Recovery command by case

- [ ] Worktree-only paths → command runs inside the lane worktree, with no `git checkout <lane branch>`
- [ ] Index-tracked paths → `git -C <laneWorktree> rm -r --cached -- …`
- [ ] Failed task → follow-up is `spine batch retry <taskId> && spine batch resume`

### Step 3: Tests

- [ ] `tests/batch/lane-commit-worker-usage-sidecar.test.mjs`: temp git repo with a gitignored, untracked `spine-tasks/SP-1-x/worker-usage.json` → no failure; plus a real ignored path → fails and excludes the sidecar from the listed paths
- [ ] Regression tests for untracked-ignored and tracked-ignored recovery commands in `tests/batch/merge-gitignored-paths.test.mjs`

### Step 4: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/*.mjs` touched files stay ≤ 500 lines (`wc -l`)

### Step 5: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — only if it quotes the old `git rm -r --cached` recovery for worktree-only files

## Completion Criteria

- [ ] A worker leaving `worker-usage.json` in its task folder does not fail the task
- [ ] Diagnosis for untracked ignored files suggests a command that works from the operator checkout
- [ ] Regression tests cover untracked and tracked gitignored paths
- [ ] Scoped tests green

## Git Commit Convention

- `fix(SP-976): complete Step N — description`
- `test(SP-976): description`

## Do NOT

- Filter any path other than the exact `worker-usage.json` sidecar basename
- Change `.gitignore`
- Push any `src/batch/*.mjs` file over the 500-line LOC cap
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
