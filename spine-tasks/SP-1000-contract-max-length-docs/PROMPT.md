# Task: SP-1000 — Document contract.testCommandMaxLength

**Created:** 2026-12-26
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** Docs and the Contract template only. No engine behavior changes.
**Score:** 1/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Closes #472 — Document `contract.testCommandMaxLength` next to the other `contract.*` keys, matching the shipped code from SP-999 and SP-1001.

- Add a runbook table row beside `contract.testTimeoutMs` in `docs/adoption/operator-runbook.md`: type, default 500, documented upper bound, and that the same limit applies to `testCommand`, `runCommand`, and `reviewCommand`. Include the settings example `spine settings set contract.testCommandMaxLength <n>`.
- Update `skills/create-spine-tasks/references/contract-template.md` so `testCommand` / `runCommand` no longer claim a hard 500-character cap; they cite the configured limit (default 500).
- Keep the #268 metacharacter rules as written.

## Dependencies

- **Task:** SP-1001 (call sites honor the configured limit)
- **Task:** SP-991 (same operator-runbook.md)

## Context to Read First

- `src/config/contract.mjs` — bounds and default after SP-999
- `docs/adoption/operator-runbook.md` — contract config table around `contract.testTimeoutMs`
- `skills/create-spine-tasks/references/contract-template.md` — Field guidance for `testCommand` and `runCommand`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `docs/adoption/operator-runbook.md`
- `skills/create-spine-tasks/references/contract-template.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `docs/adoption/operator-runbook.md`, `skills/create-spine-tasks/references/contract-template.md` |
| fileScopeMustNotChange | `src/**`, `bin/**` |

## Steps

### Step 0: Preflight

- [ ] Confirm SP-999 and SP-1001 landed; record the shipped default and upper bound in STATUS
- [ ] `rg -n 'testCommandMaxLength|max 500 chars' docs/adoption/operator-runbook.md skills/create-spine-tasks/references/contract-template.md`

### Step 1: Runbook and Contract template

- [ ] Runbook documents the key next to the other `contract.*` keys
- [ ] Contract template cites the configured limit instead of a hard 500-character cap

### Step 2: Testing & Verification

- [ ] `rg -l 'operator-runbook.md|contract-template.md' tests/` and run only the hits; if none, record "no tests reference this doc"
- [ ] Run Contract `testCommand` — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/adoption/operator-runbook.md` — `contract.testCommandMaxLength` row and settings example
- `skills/create-spine-tasks/references/contract-template.md` — configured length limit (default 500)

**Check If Affected:**
- `docs/PRD-v2.0-implementation-handoff.md` — historical "max 500 chars" note; leave unless the operator asks to revise the PRD

## Completion Criteria

- [ ] Runbook lists `contract.testCommandMaxLength` with default and upper bound
- [ ] Contract template no longer states a hard 500-character cap
- [ ] Scoped docs checks recorded

## Git Commit Convention

- `docs(SP-1000): complete Step N — description`

## Do NOT

- Change engine code
- Edit historical post-mortems or manifests under `docs/release/`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
