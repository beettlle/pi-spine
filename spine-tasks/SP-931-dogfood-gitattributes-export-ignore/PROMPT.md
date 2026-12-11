# Task: SP-931 — dogfood gitattributes export-ignore

**Created:** 2026-12-11
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** Dogfood archives may still ship `.spine/` / `spine-tasks/` without root-anchored export-ignore.
**Score:** 1/8 — Blast radius: 0, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Apply dogfood colocated release hygiene: add a root `.gitattributes` with root-anchored `export-ignore` for `/.spine/`, `/spine-tasks/`, `/.worktrees/`, and `/.review/` per `docs/adoption/bootstrap-checklist.md` and the SP-923 doctor advisory. Docs already exist (SP-911); do not rewrite the checklist. Clears the colocated-release-hygiene doctor warning on this repo.

## Dependencies

- **None**

## Context to Read First

- `docs/adoption/bootstrap-checklist.md` — Release hygiene for colocated installs (`export-ignore` sample)
- `src/doctor/colocated-release-hygiene.mjs` — what doctor expects (read-only)

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `.gitattributes`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `.gitattributes` |
| fileScopeMustNotChange | `src/**`, `bin/**` |
| artifactsMustExist | `.gitattributes` |

## Steps

### Step 0: Preflight

- [ ] Confirm `.gitattributes` is missing on `main`
- [ ] Read checklist sample lines for root-anchored export-ignore

### Step 1: Add dogfood .gitattributes

- [ ] Create `.gitattributes` with `/.spine/`, `/spine-tasks/`, `/.worktrees/`, `/.review/` each `export-ignore`
- [ ] Keep comments minimal; do not add unrelated attributes

### Step 2: Testing & Verification

- [ ] Confirm file exists and lines are root-anchored
- [ ] Run Contract `testCommand` (`true`) — exit 0
- [ ] Optional smoke: `node bin/spine.mjs doctor` no longer warns on colocated release hygiene (advisory only; do not fail the task if other advisories remain)

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (apply only; checklist already documents the pattern)

**Check If Affected:**
- `docs/adoption/bootstrap-checklist.md` — do not edit unless sample lines disagree with what doctor expects

## Completion Criteria

- [ ] `.gitattributes` present with the four root-anchored export-ignore entries
- [ ] Contract verified

## Git Commit Convention

- `chore(SP-931): complete Step N — description`
- `docs(SP-931): complete Step N — description`

## Do NOT

- Rewrite bootstrap checklist or invent new export-ignore paths beyond the four documented surfaces
- Modify `src/` or `bin/`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))
