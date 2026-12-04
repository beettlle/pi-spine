# Task: SP-914 — Docs: advisory File Scope for create-spine-tasks

**Created:** 2026-12-04
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** Authoring guidance that contradicts the shipped advisory behavior would lead authors to write packets the gates reject. Docs-only; no runtime path changes.
**Score:** 0/8 — Blast radius: 0, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Closes #399 — Document `lanes.fileScopeMode` for packet authors: `strict` (default) vs `advisory`; coarse File Scope hints; boundary-only `fileScopeMustNotChange` for code tasks in advisory repos; the salvage rule that an empty File Scope never auto-commits in advisory; and one sentence on sidecar compatibility (#394). This closes #399 because it runs last, after the code packets (SP-909) have landed.

## Dependencies

- **Task:** SP-909 (final prompt and merge text the docs describe)

## Context to Read First

- GitHub #399 — authoring guidance acceptance criteria
- `templates/agents/worker.md` and `templates/agents/reviewer.md` as landed by SP-909 — match their wording
- `skills/create-spine-tasks/SKILL.md` — existing File Scope and Contract sections

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `skills/create-spine-tasks/SKILL.md`
- `skills/create-spine-tasks/references/contract-template.md`
- `skills/create-spine-tasks/references/prompt-template.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `skills/create-spine-tasks/SKILL.md` |
| fileScopeMustNotChange | `src/**`, `bin/**`, `templates/**` |

## Steps

### Step 0: Preflight

- [ ] Read the landed advisory text in `templates/agents/worker.md` and `templates/agents/reviewer.md`
- [ ] Read the File Scope and Contract sections of `SKILL.md`

### Step 1: Authoring guidance

- [ ] `SKILL.md`: add a section on `lanes.fileScopeMode` `strict` vs `advisory`, when each applies, and the default
- [ ] `SKILL.md`: in advisory repos, File Scope is a coarse starting map; `fileScopeMustNotChange` is the enforced boundary for code tasks
- [ ] `SKILL.md`: state that in advisory an empty File Scope never auto-commits WIP on stall
- [ ] `SKILL.md`: one sentence on sidecar compatibility (#394)

### Step 2: Reference templates

- [ ] `contract-template.md`: boundary-only `fileScopeMustNotChange` note for advisory repos
- [ ] `prompt-template.md`: advisory File Scope note next to the File Scope section

### Step 3: Testing & Verification

- [ ] `rg -l 'fileScopeMode|advisory' tests/` — run only hits, if any; otherwise note "no tests reference these docs"
- [ ] Confirm the docs match the landed wording in `templates/agents/*.md`

### Step 4: Documentation & Delivery

- [ ] "Must Update" docs modified
- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `skills/create-spine-tasks/SKILL.md` — advisory File Scope guidance *(also listed in File Scope)*
- `skills/create-spine-tasks/references/contract-template.md` — boundary semantics *(also listed in File Scope)*
- `skills/create-spine-tasks/references/prompt-template.md` — advisory note *(also listed in File Scope)*

**Check If Affected:**
- None

## Completion Criteria

- [ ] `SKILL.md` and both references describe `strict` and `advisory`
- [ ] Docs match landed prompt and salvage behavior
- [ ] No `src/`, `bin/`, or `templates/` change

## Git Commit Convention

- `docs(SP-914): complete Step N — advisory File Scope authoring guidance (#399)`

## Do NOT

- Change code, templates, or tests
- Document behavior that is not shipped by SP-906 to SP-913
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
