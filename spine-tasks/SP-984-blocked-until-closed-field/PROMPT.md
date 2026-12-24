# Task: SP-984 — `**Blocked Until Closed:**` packet header

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 2 (Plan + Code)

**Risk:** `parse-prompt.mjs` is a hot shared module (every plan, validate, and batch start parses packets). The new header is additive; packets without it must parse identically.
**Score:** 3/8 — Blast radius: 2, Pattern novelty: 0, Security: 0, Reversibility: 1 (hot module → Level 2)

## Mission

Partial #469 — Let a packet declare external tracker issues that must close before it may dispatch. Resolution and dispatch land in SP-986 / SP-987.

- **Syntax:** a header line `**Blocked Until Closed:** #453, gitlab:72`. Comma-separated refs; each is `#N` (resolved against the configured `integrations.issues.provider`), or `<provider>:N` / `<provider>:#N` where `<provider>` matches `/^[a-z][a-z0-9-]*$/`. `N` is a positive integer.
- **Parse:** `parsePrompt` (`src/tasks/packet/parse-prompt.mjs`) returns `blockedUntilClosed: Array<{ provider: string | null, number: number, raw: string }>` — `provider: null` for bare `#N`. Absent or empty header → `[]`. Duplicates (same provider + number) collapse to one entry.
- **Validate:** the prompt validator in the same file reports `**Blocked Until Closed:** malformed issue ref "<raw>" (expected #N or provider:N)` for each bad ref.
- **Plan input:** `buildPlan` copies `blockedUntilClosed` onto each `tasksById` entry (`src/planner/index.mjs`) so later tasks can read it. No planning behavior changes in this task.

## Dependencies

- **None**

## Context to Read First

- `src/tasks/packet/parse-prompt.mjs` — header parsing (`PROFILE_LINE_RE`, `parseHeaderValue`, L157–L232) and validation (L260–L296)
- `src/planner/index.mjs` — `tasksById` build (L62–L74)
- `tests/tasks/prompt-agent-fields.test.mjs` — pattern for header-field tests

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/tasks/packet/parse-prompt.mjs`
- `src/planner/index.mjs`
- `tests/tasks/blocked-until-closed.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/tasks/blocked-until-closed.test.mjs tests/tasks/prompt-agent-fields.test.mjs tests/tasks/packet-prompt.test.mjs tests/tasks/packet-deps.test.mjs tests/planner/integration.test.mjs` |
| fileScopeMustChange | `src/tasks/packet/parse-prompt.mjs`, `src/planner/index.mjs`, `tests/tasks/blocked-until-closed.test.mjs` |
| fileScopeMustNotChange | `src/batch/engine.mjs`, `src/planner/waves.mjs` |
| artifactsMustExist | `tests/tasks/blocked-until-closed.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `parsePrompt` and the prompt validator (upstream); record risk in STATUS

### Step 1: Parse and validate

- [ ] `blockedUntilClosed` parsed as specified (bare, prefixed, `provider:#N`, duplicates, absent)
- [ ] Malformed refs produce one validation error each

### Step 2: Plan input and tests

- [ ] `tasksById[id].blockedUntilClosed` populated in `buildPlan`; plan output otherwise unchanged
- [ ] `tests/tasks/blocked-until-closed.test.mjs` covers each syntax form, malformed refs (`#0`, `#abc`, `GitLab:1`, `foo`), duplicates, absent header, and the `tasksById` copy

### Step 3: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (authoring docs land in SP-989)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Header parses to structured refs; malformed refs fail validation
- [ ] Packets without the header parse identically
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-984): complete Step N — description`
- `test(SP-984): description`

## Do NOT

- Call any tracker or `gh` from the parser
- Change planning or dispatch behavior (SP-987)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
