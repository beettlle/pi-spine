# Task: SP-995 — Tracker issue-state lookup

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** New `gh` call used to decide dispatch. It must fail closed: spawn error, timeout, non-zero exit, bad JSON, or an unsupported provider all return `unknown`, never `closed`.
**Score:** 3/8 — Blast radius: 0, Pattern novelty: 1, Security: 1, Reversibility: 1

## Mission

Partial #469 — Look up whether a tracker issue is open or closed, for the external-gate resolver (SP-986) and plan/dispatch wiring (SP-987).

New module `src/integrations/issues/issue-state.mjs`:

- `createIssueStateResolver({ projectRoot, config, runGh = defaultRunGh })` → `(ref) => { state: "open" | "closed" | "unknown", error?: string }` for refs shaped `{ provider: string | null, number: number }`. `provider: null` uses `config.integrations.issues.provider` (default `"github"`, `INTEGRATIONS_DEFAULTS`).
- GitHub: `gh issue view <N> --json state` through `defaultRunGh` (`src/integrations/issues/providers/github.mjs`, array args, no shell). `OPEN` → `open`, `CLOSED` → `closed`. Spawn error, timeout, non-zero exit, or bad JSON → `unknown` with the error text.
- Any other provider (GitLab is #468, not built yet) → `unknown` with `error: "provider_unsupported:<name>"`, without calling `gh`.
- Reject a non-positive or non-integer `number` as `unknown` (`error: "invalid_ref"`) without calling `gh`.
- Memoize per `provider:number` for the resolver's lifetime (one `gh` call per issue per plan).

## Dependencies

- **None**

## Context to Read First

- `src/integrations/issues/providers/github.mjs` — `defaultRunGh`, `GhRunResult`
- `src/integrations/issues/sync-on-land.mjs` — how `runGh` results are inspected
- `src/config/defaults.mjs` — `INTEGRATIONS_DEFAULTS.issues.provider`
- `tests/integrations/issues/providers-github.test.mjs` — stubbing style

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/integrations/issues/issue-state.mjs`
- `tests/integrations/issues/issue-state.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/integrations/issues/issue-state.test.mjs tests/integrations/issues/providers-github.test.mjs` |
| fileScopeMustChange | `src/integrations/issues/issue-state.mjs`, `tests/integrations/issues/issue-state.test.mjs` |
| fileScopeMustNotChange | `src/integrations/issues/providers/github.mjs`, `src/integrations/issues/sync-on-land.mjs`, `src/planner/**` |
| artifactsMustExist | `src/integrations/issues/issue-state.mjs`, `tests/integrations/issues/issue-state.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `defaultRunGh` (upstream); record risk in STATUS

### Step 1: Resolver

- [ ] GitHub open/closed mapping; every failure → `unknown` with error; unsupported provider and invalid ref short-circuit; memoized per ref

### Step 2: Testing & Verification

- [ ] `tests/integrations/issues/issue-state.test.mjs` with a stubbed `runGh`: OPEN, CLOSED, non-zero exit, timeout/spawn error, bad JSON, `gitlab` provider, invalid number, config default provider, memoization (one call for two lookups)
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

- [ ] Issue state resolves via `gh` with fail-closed `unknown`
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-995): complete Step N — description`
- `test(SP-995): description`

## Do NOT

- Call the real `gh` CLI from tests
- Build a GitLab provider (#468)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
