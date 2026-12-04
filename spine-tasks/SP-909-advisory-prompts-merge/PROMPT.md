# Task: SP-909 — Advisory File Scope: worker and reviewer prompts, merge guidance

**Created:** 2026-12-04
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Wrong prompt text could let workers skip File Scope in strict repos, or let reviewers approve out-of-deny-list edits. Strict prompt text must stay byte-identical.
**Score:** 3/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 0

## Mission

Partial #399 — In `advisory` mode, `## File Scope` becomes a starting map. Workers may edit any non-excluded file that the Mission and Acceptance Criteria require, while `fileScopeMustNotChange` and Contract gates still hold. Reviewers judge against Mission, Acceptance Criteria, and deny-lists instead of a file allowlist. Real git `MergeConflict` handling stays fail-closed. Skill and template reference docs land in SP-914.

## Dependencies

- **Task:** SP-906 (`resolveFileScopeMode`)
- **Task:** SP-907 (characterized parse and rule behavior)
- **Task:** SP-908 (advisory analyzer severity)
- **Task:** SP-912 (advisory salvage bounds)
- **Task:** SP-913 (advisory single-lane multi-task start)

## Context to Read First

- GitHub #399 — prompt and merge acceptance criteria
- `src/config/file-scope-mode.mjs` (SP-906)
- `src/config/worker-context.mjs` — where worker context is assembled from the task File Scope
- `src/config/reviewer-context.mjs` — where `scopePaths` is passed
- `templates/agents/worker.md` — `## File Scope (FR-WORK-06)` section
- `templates/agents/reviewer.md` — scope bullets in the plan and code review sections
- `src/batch/engine-lanes/merge.mjs` — `MergeConflict` handling and the out-of-scope allow-list path

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/config/worker-context.mjs`
- `src/config/reviewer-context.mjs`
- `src/batch/engine-lanes/merge.mjs`
- `templates/agents/worker.md`
- `templates/agents/reviewer.md`
- `tests/config/file-scope-mode-prompts.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/config/file-scope-mode-prompts.test.mjs tests/config/worker-context.test.mjs tests/config/reviewer-context.test.mjs tests/batch/lane-merge-out-of-scope.test.mjs` |
| fileScopeMustChange | `src/config/worker-context.mjs`, `templates/agents/worker.md` |
| fileScopeMustNotChange | `src/batch/contract-exec.mjs`, `src/batch/salvage.mjs`, `src/planner/**` |
| artifactsMustExist | `tests/config/file-scope-mode-prompts.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Read `worker-context.mjs` and `reviewer-context.mjs` to see where File Scope and scope paths enter the prompt
- [ ] Read the FR-WORK-06 text in `templates/agents/worker.md` and the scope bullets in `templates/agents/reviewer.md`
- [ ] Read `MergeConflict` messages in `merge.mjs` (around the out-of-scope allow-list)
- [ ] `rg -l 'agent-template-drift|FR-WORK-06' tests/` — note any snapshot the template edit touches

### Step 1: Mode-aware worker and reviewer context

- [ ] `worker-context.mjs` adds an advisory instruction block when `resolveFileScopeMode(config) === 'advisory'`; strict output unchanged
- [ ] `reviewer-context.mjs` adds an advisory note: judge Mission, Acceptance Criteria, and deny-lists; strict output unchanged

### Step 2: Agent templates and merge guidance

- [ ] `templates/agents/worker.md`: add an advisory branch under FR-WORK-06; keep strict text as is
- [ ] `templates/agents/reviewer.md`: add an advisory branch to the scope bullets; keep strict text as is
- [ ] `merge.mjs`: in `advisory`, conflict guidance does not tell the operator to add a path to File Scope when no git conflict occurred; a real `MergeConflict` on a non-allow-listed path still fails closed

### Step 3: Tests

- [ ] Create `tests/config/file-scope-mode-prompts.test.mjs`: advisory worker context contains the advisory block; strict does not; reviewer advisory note only in advisory; advisory merge guidance without a git conflict does not mention File Scope; real conflict still fails closed
- [ ] `worker-context`, `reviewer-context`, and `lane-merge-out-of-scope` tests stay green

### Step 4: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 5: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (skill docs land in SP-914)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Worker and reviewer prompts are mode-aware; strict output unchanged
- [ ] Merge guidance changed for advisory only; real conflicts still fail closed
- [ ] Lint and Contract `testCommand` pass

## Git Commit Convention

- `feat(SP-909): complete Step N — description`
- `test(SP-909): description`

## Do NOT

- Change `contract-exec.mjs`, `salvage.mjs`, or `fileScopeMustNotChange` enforcement
- Change planner code or allow-list semantics in `merge.mjs`
- Weaken strict-mode prompt text
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
