# Task: SP-912 — Advisory salvage: bounded WIP auto-commit

**Created:** 2026-12-04
**Size:** S
**Type:** llm

## Review Level: 2 (Plan and Code)

**Risk:** Stall salvage auto-commits lane WIP using File Scope as the boundary. In advisory mode, an empty or coarse File Scope could commit unrelated dirty files into lane history, or report "no changes" and silently drop WIP. Both outcomes are hard to audit after the fact.
**Score:** 3/8 — Blast radius: 2, Pattern novelty: 0, Security: 0, Reversibility: 1. Raised from Level 1 to Level 2 after plan review: salvage commits are written into lane branches automatically and can carry unrelated work.
**Problem theory:** `attemptScopedSalvageCommit` and `inspectLaneSalvage` take File Scope as the only boundary. Advisory allows that boundary to be empty or coarse, so the existing scoping logic was never designed for an unbounded scope.

## Mission

Partial #399 — In `advisory` mode, stall salvage must never auto-commit files outside a bounded File Scope. If File Scope is empty, auto-commit is refused with reason `advisory_scope_unbounded`, and inspection still lists dirty paths for operator review. Coarse directory entries keep today's prefix semantics. Strict mode must not change.

## Dependencies

- **Task:** SP-906 (`resolveFileScopeMode` must exist)

## Context to Read First

- GitHub #399 — advisory mode acceptance criteria
- `src/config/file-scope-mode.mjs` (SP-906)
- `src/batch/salvage.mjs` — `resolveSalvageConfig`, `resolveSalvageCommitRefusal`, `attemptScopedSalvageCommit`, `inspectLaneSalvage`, `recordTaskFailureSalvage`
- `src/batch/heartbeat.mjs` — `resolveScopedDirtyPaths` (read only; do not edit)
- `tests/batch/salvage-auto-commit.test.mjs` and `tests/batch/salvage-inspect.test.mjs` — existing behavior to preserve

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/salvage.mjs`
- `tests/batch/file-scope-advisory-salvage.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/file-scope-advisory-salvage.test.mjs tests/batch/salvage-auto-commit.test.mjs tests/batch/salvage-inspect.test.mjs` |
| fileScopeMustChange | `src/batch/salvage.mjs` |
| fileScopeMustNotChange | `src/batch/heartbeat.mjs`, `src/batch/contract-exec.mjs`, `src/planner/**` |
| artifactsMustExist | `tests/batch/file-scope-advisory-salvage.test.mjs` |

## Steps

### Step 0: Preflight (required before any edit)

- [ ] Read `resolveSalvageConfig`, `resolveSalvageCommitRefusal`, `attemptScopedSalvageCommit`, `inspectLaneSalvage`, and `recordTaskFailureSalvage`
- [ ] Read `resolveScopedDirtyPaths` in `heartbeat.mjs` and record its result for an empty path list in STATUS Discoveries. This decides whether advisory inspection would silently report "no changes"
- [ ] Read the existing salvage tests and list their scope cases

### Step 1: Bounded advisory auto-commit

- [ ] `resolveSalvageConfig` adds `fileScopeMode` from `resolveFileScopeMode(config)`
- [ ] `attemptScopedSalvageCommit` takes `fileScopeMode` (default `strict`). In `advisory` with an empty `fileScopePaths`, it returns `{ committed: false, refused: true, reason: 'advisory_scope_unbounded' }` before staging anything
- [ ] Strict behavior is unchanged, including the existing `no_scoped_dirty_paths` reason

### Step 2: Advisory inspection with empty scope

- [ ] `inspectLaneSalvage` in `advisory` with an empty File Scope reports the dirty worktree paths it finds, excluding the task folder, and sets `recommendedAction` to `review_unbounded_wip`. It does not report "no changes" when dirty files exist
- [ ] Coarse directory entries use the existing prefix behavior; add no new logic for them

### Step 3: Journal and evidence

- [ ] The refusal reason is written through the existing `lane.salvage_commit` journal path with `refused: true`
- [ ] No new journal event names are added

### Step 4: Tests

- [ ] Create `tests/batch/file-scope-advisory-salvage.test.mjs`: advisory + empty scope + dirty file → refused with `advisory_scope_unbounded`, no commit created; advisory + empty scope inspection lists the dirty path and recommends `review_unbounded_wip`; advisory + coarse dir entry commits only files under that dir; strict + empty scope unchanged
- [ ] `salvage-auto-commit` and `salvage-inspect` tests stay green

### Step 5: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 6: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md (include the `resolveScopedDirtyPaths` empty-list result)
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (docs land in SP-914)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Advisory salvage never auto-commits outside a bounded File Scope
- [ ] Advisory inspection never reports "no changes" while dirty files exist
- [ ] Strict behavior unchanged; tests prove it
- [ ] Lint and Contract `testCommand` pass

## Git Commit Convention

- `fix(SP-912): complete Step N — description`
- `test(SP-912): description`

## Do NOT

- Change `heartbeat.mjs` or the strict salvage path
- Add new journal event names
- Commit WIP from an unbounded scope under any mode
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
