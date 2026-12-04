# Task: SP-909 — Advisory File Scope: worker/reviewer prompts, merge guidance, skill docs

**Created:** 2026-12-04
**Size:** M
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Wrong prompt text could let workers skip File Scope in strict repos, or let reviewers approve out-of-deny-list edits. Strict prompt text must stay byte-identical.
**Score:** 3/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 0

## Mission

Closes #399 — In `advisory` mode, `## File Scope` becomes a starting map. Workers may edit any non-excluded file that the Mission and Acceptance Criteria require, while `fileScopeMustNotChange` and Contract gates still hold. Reviewers judge against Mission, Acceptance Criteria, and deny-lists instead of a file allowlist. Real git `MergeConflict` handling stays fail-closed. Document `strict` and `advisory` for authors.

## Dependencies

- **Task:** SP-906 (`resolveFileScopeMode`)
- **Task:** SP-907 (advisory parse and size behavior)
- **Task:** SP-908 (advisory analyzer and single-lane start)

## Context to Read First

- GitHub #399 — acceptance criteria for prompts, merge, and skill docs
- `src/config/file-scope-mode.mjs` (SP-906)
- `src/config/worker-context.mjs` — where worker context is assembled from the task File Scope
- `src/config/reviewer-context.mjs` — where `scopePaths` is passed
- `templates/agents/worker.md` — `## File Scope (FR-WORK-06)` section
- `templates/agents/reviewer.md` — scope bullets in plan and code review sections
- `src/batch/engine-lanes/merge.mjs` — `MergeConflict` handling and the out-of-scope allow-list path
- `skills/create-spine-tasks/SKILL.md`, `skills/create-spine-tasks/references/contract-template.md`, `skills/create-spine-tasks/references/prompt-template.md`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/config/worker-context.mjs`
- `src/config/reviewer-context.mjs`
- `src/batch/engine-lanes/merge.mjs`
- `templates/agents/worker.md`
- `templates/agents/reviewer.md`
- `skills/create-spine-tasks/SKILL.md`
- `skills/create-spine-tasks/references/contract-template.md`
- `skills/create-spine-tasks/references/prompt-template.md`
- `tests/config/file-scope-mode-prompts.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/config/file-scope-mode-prompts.test.mjs tests/config/worker-context.test.mjs tests/config/reviewer-context.test.mjs tests/batch/lane-merge-out-of-scope.test.mjs` |
| fileScopeMustChange | `src/config/worker-context.mjs`, `skills/create-spine-tasks/SKILL.md` |
| fileScopeMustNotChange | `src/batch/contract-exec.mjs`, `src/planner/**` |
| artifactsMustExist | `tests/config/file-scope-mode-prompts.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Read `worker-context.mjs` and `reviewer-context.mjs` to see where File Scope and scope paths enter the prompt
- [ ] Read the FR-WORK-06 text in `templates/agents/worker.md` and scope bullets in `templates/agents/reviewer.md`
- [ ] Read `MergeConflict` messages in `merge.mjs` (around the out-of-scope allow-list)
- [ ] Run `rg -l 'agent-template-drift|FR-WORK-06' tests/` and note any snapshot that the template edit touches

### Step 1: Mode-aware worker and reviewer context

- [ ] `worker-context.mjs` adds an advisory instruction block when `resolveFileScopeMode(config) === 'advisory'`; strict output is unchanged
- [ ] `reviewer-context.mjs` adds an advisory note: judge Mission, Acceptance Criteria, and deny-lists; strict output is unchanged

### Step 2: Agent templates and merge guidance

- [ ] `templates/agents/worker.md`: add an advisory branch under FR-WORK-06; keep the strict text as is
- [ ] `templates/agents/reviewer.md`: add an advisory branch to the scope bullets; keep the strict text as is
- [ ] `merge.mjs`: in `advisory`, a conflict-guidance message does not tell the operator to add a path to File Scope when no git conflict occurred; real `MergeConflict` on a non-allow-listed path still fails closed

### Step 3: Skill and template docs

- [ ] `skills/create-spine-tasks/SKILL.md`: document `lanes.fileScopeMode` `strict` vs `advisory`, coarse File Scope hints, and boundary-only `fileScopeMustNotChange` for code tasks in advisory repos; add one sentence on sidecar compatibility (#394)
- [ ] `contract-template.md` and `prompt-template.md`: note advisory File Scope and that `fileScopeMustNotChange` remains the enforced boundary

### Step 4: Tests

- [ ] Create `tests/config/file-scope-mode-prompts.test.mjs`: advisory worker context contains the advisory block; strict worker context does not; reviewer advisory note present only in advisory; merge conflict without git conflict does not mention File Scope in advisory; real conflict still fails closed
- [ ] Existing `worker-context`, `reviewer-context`, and `lane-merge-out-of-scope` tests stay green

### Step 5: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 6: Documentation & Delivery

- [ ] "Must Update" docs modified
- [ ] "Check If Affected" docs reviewed
- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `skills/create-spine-tasks/SKILL.md` — strict vs advisory authoring guidance *(also listed in File Scope)*
- `skills/create-spine-tasks/references/contract-template.md` — boundary semantics *(also listed in File Scope)*
- `skills/create-spine-tasks/references/prompt-template.md` — advisory File Scope note *(also listed in File Scope)*

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — only if it documents File Scope enforcement; otherwise leave unchanged

## Completion Criteria

- [ ] Worker and reviewer prompts are mode-aware; strict output unchanged
- [ ] Merge guidance changed for advisory only; real conflicts still fail closed
- [ ] Skill and template docs describe both modes
- [ ] Lint and Contract `testCommand` pass

## Git Commit Convention

- `feat(SP-909): complete Step N — description`
- `docs(SP-909): description`

## Do NOT

- Change `contract-exec.mjs` or `fileScopeMustNotChange` enforcement
- Change planner code or allow-list semantics in `merge.mjs`
- Weaken strict-mode prompt text
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
