# Task: SP-986 — External-gate held-task resolver

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** New pure resolver with no callers yet. It must fail closed: an unknown issue state, a missing resolver, or an unreadable holds file keeps the task **held**, never silently released.
**Score:** 3/8 — Blast radius: 0, Pattern novelty: 2, Security: 0, Reversibility: 1

## Mission

Partial #469 — Decide which tasks are held by external gates. The `gh`-backed issue-state lookup is SP-995; wiring into plan and dispatch is SP-987 / SP-996.

New pure module `src/planner/external-gates.mjs` (no I/O):

- `resolveHeldTasks({ tasksById, depsByTask, holds, holdsError, resolveIssueState })` where `tasksById[id].blockedUntilClosed` comes from SP-984 (refs shaped `{ provider: string | null, number: number }`), `holds` is `Array<{ taskId, reason }>` (the `readTaskHolds` shape from SP-985), and `resolveIssueState(ref)` returns `{ state: "open" | "closed" | "unknown", error?: string }` (the SP-995 contract; tests pass a stub).
- Returns `{ held: Record<taskId, { code, blockers }> }` with codes: `external_gate_open` (any ref `open` or `unknown`), `manual_hold`, `held_by_dependency` (a transitive hard dependency is held). Each blocker records `{ kind: "issue" | "hold" | "dependency", ref?, state?, error?, reason?, taskId? }`. When a task qualifies for several codes, use the first of `manual_hold`, `external_gate_open`, `held_by_dependency` and keep every blocker.
- `holdsError` set (holds file unreadable) → every task is held with `manual_hold` and a blocker naming the error (fail closed).
- `resolveIssueState` undefined while any task declares refs → those tasks are held with `state: "unknown"`, `error: "no_resolver"`.

## Dependencies

- **Task:** SP-984 (`blockedUntilClosed` shape on packets and `tasksById`)

## Context to Read First

- `src/tasks/packet/parse-prompt.mjs` — `blockedUntilClosed` (from SP-984)
- SP-985 PROMPT (holds shape) — `spine-tasks/SP-985-task-holds-cli/PROMPT.md`
- SP-995 PROMPT (issue-state contract) — `spine-tasks/SP-995-issue-state-resolver/PROMPT.md`
- `src/planner/overlap-components.mjs` — style reference for a small pure planner module

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/planner/external-gates.mjs`
- `tests/planner/external-gates.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/planner/external-gates.test.mjs` |
| fileScopeMustChange | `src/planner/external-gates.mjs`, `tests/planner/external-gates.test.mjs` |
| fileScopeMustNotChange | `src/planner/index.mjs`, `src/batch/engine.mjs`, `src/integrations/**` |
| artifactsMustExist | `src/planner/external-gates.mjs`, `tests/planner/external-gates.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Confirm SP-984's `blockedUntilClosed` ref shape; record it in STATUS

### Step 1: Held-task resolver

- [ ] Codes, blockers, code precedence, transitive `held_by_dependency`, fail-closed `holdsError` and missing resolver as specified

### Step 2: Testing & Verification

- [ ] `tests/planner/external-gates.test.mjs` with a stub `resolveIssueState`: the #469 cases (SP-356 blocked by an open issue; its dependent held by dependency; a closed issue releases), `unknown` state stays held, manual hold, unreadable holds, missing resolver, a task with both a hold and an open issue
- [ ] Run Contract `testCommand` — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (docs land in SP-988)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Held set, codes, and dependency propagation computed purely
- [ ] Every failure path keeps tasks held
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-986): complete Step N — description`
- `test(SP-986): description`

## Do NOT

- Call `gh` or read files (SP-995 / SP-985 own I/O)
- Wire the resolver into `buildPlan` or batch start (SP-987 / SP-996)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
