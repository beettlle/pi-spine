# Task: SP-976 — Worker usage sidecar never fails a done task

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** `lane-commit.mjs` decides whether a finished lane commits or fails closed. Over-broad filtering could let real gitignored edits slip through silently; the filter must match only the engine-owned sidecar basename.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 2

## Mission

Partial #461 — SP-966 (batch `20261220T213228-9b86`) finished, wrote `.DONE`, passed review, then failed `GitignoredDirtyWorktree` because the only dirty file was the engine's own untracked `worker-usage.json` sidecar.

In `src/batch/lane-commit.mjs`, drop paths matching `isWorkerUsageSidecarPath` (`src/batch/worker-usage-sidecar.mjs`) from the gitignored-path set **before** the fail-closed `GitignoredDirtyWorktree` decision (around L342–L390). If only sidecars remain, the lane returns `ok: true, committed: false`, like other skipped ignored paths. A sidecar next to a real ignored path still fails closed, and the failure lists only the real path.

The recovery-command fix for the same issue is SP-992.

## Dependencies

- **None**

## Context to Read First

- `src/batch/lane-commit.mjs` — gitignored handling (L340–L392), `classifyGitignoredPaths`, `sanitizeGitignoredArtifactsBeforeLaneCommit` use
- `src/batch/worker-usage-sidecar.mjs` — `isWorkerUsageSidecarPath`
- `src/batch/lane-dirty-check.mjs` — `GITIGNORED_ARTIFACT_MARKERS` (SP-881 sidecar entry)

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/lane-commit.mjs`
- `tests/batch/lane-commit-worker-usage-sidecar.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/batch/lane-commit-worker-usage-sidecar.test.mjs tests/batch/merge-gitignored-paths.test.mjs tests/config/preflight-tracked-gitignored.test.mjs` |
| fileScopeMustChange | `src/batch/lane-commit.mjs`, `tests/batch/lane-commit-worker-usage-sidecar.test.mjs` |
| fileScopeMustNotChange | `src/batch/engine.mjs`, `src/batch/diagnosis-merge-failure.mjs`, `src/planner/**` |
| artifactsMustExist | `tests/batch/lane-commit-worker-usage-sidecar.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on the lane-commit function that returns `GitignoredDirtyWorktree` (upstream); record callers and risk in STATUS
- [ ] Find out why the SP-881 sanitize re-clean did not remove the sidecar in SP-966 (it was rewritten after sanitize, or sanitize skips it); record the finding in STATUS

### Step 1: Sidecar filter in lane commit

- [ ] Sidecar-only gitignored dirt returns `ok: true, committed: false`; mixed sidecar plus a real ignored path still fails closed and lists only the real path

### Step 2: Testing & Verification

- [ ] `tests/batch/lane-commit-worker-usage-sidecar.test.mjs`: temp git repo with a gitignored, untracked `spine-tasks/SP-1-x/worker-usage.json` → no failure; plus a real ignored path → fails and excludes the sidecar from the listed paths
- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/lane-commit.mjs` stays ≤ 500 lines (`wc -l`)

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- None

## Completion Criteria

- [ ] A worker leaving `worker-usage.json` in its task folder does not fail the task
- [ ] Real gitignored dirt still fails closed
- [ ] Scoped tests green

## Git Commit Convention

- `fix(SP-976): complete Step N — description`
- `test(SP-976): description`

## Do NOT

- Filter any path other than the exact `worker-usage.json` sidecar basename
- Change recovery commands in `diagnosis-*.mjs` (SP-992)
- Change `.gitignore`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
