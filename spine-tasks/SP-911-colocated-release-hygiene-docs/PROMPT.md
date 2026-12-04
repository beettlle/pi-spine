# Task: SP-911 — Docs: release hygiene for colocated installs

**Created:** 2026-12-04
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** Consumers may ship `.spine/` and `spine-tasks/` in release artifacts. Docs-only; no runtime path changes.
**Score:** 0/8 — Blast radius: 0, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Partial #389 — Document release-strip patterns for colocated spine installs in the adoption checklist and operator runbook: `.gitattributes` `export-ignore` for `.spine/`, `{tasksRoot}/`, `.worktrees/`, and `.review/`, and an npm `files` allowlist preferred over `.npmignore`. This is the docs slice only. The doctor advisory and the `release-hygiene` apply command stay in #389.

## Dependencies

- **None**

## Context to Read First

- GitHub #389 — docs acceptance criteria (the doc bullet only)
- `docs/adoption/bootstrap-checklist.md`
- `docs/adoption/operator-runbook.md` — release or publish sections

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `docs/adoption/bootstrap-checklist.md`
- `docs/adoption/operator-runbook.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `docs/adoption/bootstrap-checklist.md` |
| fileScopeMustNotChange | `src/**`, `bin/**` |

## Steps

### Step 0: Preflight

- [ ] Read the install and gitignore sections of `docs/adoption/bootstrap-checklist.md`
- [ ] Read release-related sections of `docs/adoption/operator-runbook.md`
- [ ] Confirm `SPINE_GITIGNORE_ENTRIES` in `src/config/spine-init-constants.mjs` (read-only reference)

### Step 1: Bootstrap checklist section

- [ ] Add a section "Release hygiene for colocated installs" with `.gitattributes` `export-ignore` examples for `.spine/`, `spine-tasks/`, `.worktrees/`, `.review/`
- [ ] State that npm `files` allowlist is preferred over `.npmignore`
- [ ] Note this is Phase A; sidecar footprint mode is tracked in #390

### Step 2: Operator runbook cross-link

- [ ] Add a short cross-link from the runbook release section to the checklist section (or leave unchanged if no release section exists)

### Step 3: Testing & Verification

- [ ] `rg -l 'export-ignore|bootstrap-checklist|operator-runbook' tests/` — run only hits, if any; otherwise note "no tests reference these docs"
- [ ] Confirm the doc renders as plain Markdown (no broken anchors introduced)

### Step 4: Documentation & Delivery

- [ ] "Must Update" docs modified
- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/adoption/bootstrap-checklist.md` — colocated release hygiene section *(also listed in File Scope)*

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — cross-link only *(also listed in File Scope)*

## Completion Criteria

- [ ] Checklist section present with `export-ignore` and `files` allowlist guidance
- [ ] Runbook cross-link added or confirmed unnecessary
- [ ] No `src/` or `bin/` changes

## Git Commit Convention

- `docs(SP-911): complete Step N — colocated release hygiene`

## Do NOT

- Implement the doctor advisory or `release-hygiene` command (#389 follow-up)
- Change `SPINE_GITIGNORE_ENTRIES` or any default `paths.tasksRoot`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
