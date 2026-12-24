# Task: SP-986 — Issue-state lookup and external-gate resolver

**Created:** 2026-12-24
**Size:** M
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** New pure resolver plus a `gh` call. It must fail closed: any lookup failure, unsupported provider, or unreadable holds file keeps the task **held**, never silently released.
**Score:** 4/8 — Blast radius: 1, Pattern novelty: 2, Security: 0, Reversibility: 1

## Mission

Partial #469 — Decide which tasks are held by external gates. Wiring into plan/dispatch lands in SP-987.

1. **Issue state** `src/integrations/issues/issue-state.mjs`:
   - `createIssueStateResolver({ projectRoot, config, runGh = defaultRunGh })` → `(ref) => { state: "open" | "closed" | "unknown", error?: string }` for refs shaped `{ provider: string | null, number: number }` (from SP-984). `provider: null` uses `config.integrations.issues.provider` (default `"github"`).
   - GitHub: `gh issue view <N> --json state` through `defaultRunGh` (`src/integrations/issues/providers/github.mjs`); `OPEN` → `open`, `CLOSED` → `closed`; spawn error, timeout, non-zero exit, or bad JSON → `unknown` with the error text.
   - Any other provider (GitLab is #468, not built yet) → `unknown` with `error: "provider_unsupported:<name>"`.
   - Memoize per `provider:number` for the resolver's lifetime (one `gh` call per issue per plan).
2. **Resolver** `src/planner/external-gates.mjs` — pure, no I/O:
   - `resolveHeldTasks({ tasksById, depsByTask, holds, holdsError, resolveIssueState })` where `tasksById[id].blockedUntilClosed` comes from SP-984 and `holds` is `Array<{ taskId, reason }>` (from `readTaskHolds` in SP-985).
   - Returns `{ held: Record<taskId, { code, blockers }> }` with codes: `external_gate_open` (any ref `open` or `unknown`), `manual_hold`, `held_by_dependency` (a transitive hard dependency is held). Each blocker records `{ kind: "issue" | "hold" | "dependency", ref?, state?, error?, reason?, taskId? }`.
   - `holdsError` set (holds file unreadable) → every task is held with `manual_hold` and a blocker naming the error (fail closed).
   - `resolveIssueState` undefined while any task declares refs → those tasks are held with `state: "unknown"`, `error: "no_resolver"`.

## Dependencies

- **Task:** SP-984 (`blockedUntilClosed` shape on packets and `tasksById`)

## Context to Read First

- `src/integrations/issues/providers/github.mjs` — `defaultRunGh`, `GhRunResult`
- `src/integrations/issues/sync-on-land.mjs` — how `runGh` results are inspected
- `src/config/defaults.mjs` — `INTEGRATIONS_DEFAULTS.issues.provider`
- SP-985 PROMPT (holds shape) — `spine-tasks/SP-985-task-holds-cli/PROMPT.md`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/integrations/issues/issue-state.mjs`
- `src/planner/external-gates.mjs`
- `tests/integrations/issues/issue-state.test.mjs`
- `tests/planner/external-gates.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/integrations/issues/issue-state.test.mjs tests/planner/external-gates.test.mjs tests/integrations/issues/providers-github.test.mjs` |
| fileScopeMustChange | `src/integrations/issues/issue-state.mjs`, `src/planner/external-gates.mjs`, `tests/integrations/issues/issue-state.test.mjs`, `tests/planner/external-gates.test.mjs` |
| fileScopeMustNotChange | `src/planner/index.mjs`, `src/batch/engine.mjs` |
| artifactsMustExist | `src/integrations/issues/issue-state.mjs`, `src/planner/external-gates.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `defaultRunGh` (upstream); record risk in STATUS

### Step 1: Issue-state resolver

- [ ] GitHub open/closed mapping, failure → `unknown`, unsupported provider → `unknown`, memoized per ref

### Step 2: Held-task resolver

- [ ] Codes, blockers, transitive `held_by_dependency`, fail-closed `holdsError` and missing resolver as specified

### Step 3: Tests

- [ ] `tests/integrations/issues/issue-state.test.mjs` with a stubbed `runGh`: OPEN, CLOSED, non-zero exit, bad JSON, `gitlab:` ref, memoization (one call for two lookups)
- [ ] `tests/planner/external-gates.test.mjs`: the #469 cases (SP-356 blocked by an open issue; its dependent held by dependency; a closed issue releases), manual hold, unreadable holds, missing resolver

### Step 4: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0

### Step 5: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (docs land in SP-988)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Issue state resolves via `gh` with fail-closed `unknown`
- [ ] Held set, codes, and dependency propagation computed purely
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-986): complete Step N — description`
- `test(SP-986): description`

## Do NOT

- Call the real `gh` CLI from tests
- Wire the resolver into `buildPlan` or batch start (SP-987)
- Build a GitLab provider (#468)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
