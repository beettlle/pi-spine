# Task: SP-947 — CONTRIBUTING guide

**Created:** 2026-12-12
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** Contributors have no repo-local setup/test/PR path after the v2.41 README rewrite; the README contributor row still points only at `docs/INDEX.md`.
**Score:** 1/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Add a root `CONTRIBUTING.md` for people changing pi-spine itself: Node 22+, `npm ci`, checkout CLI (`node bin/spine.mjs`), `npm run lint` / `typecheck` / `release:check`, packet authoring via `create-spine-tasks`, and the engine-owned review rule from v2.41. Point the README Documentation table contributor row and `docs/INDEX.md` at that file. Do not rewrite the README landing copy.

## Dependencies

- **None**

## Context to Read First

- `README.md` — contributor row after SP-938/SP-939
- `docs/INDEX.md` — User Guides / Getting Help
- `docs/adoption/local-install.md` — checkout install path
- `docs/release/npm-publish.md` — `release:check` is the local CI-parity gate
- `skills/create-spine-tasks/SKILL.md` — packet authoring (thin pointer only)

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `CONTRIBUTING.md`
- `README.md`
- `docs/INDEX.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `CONTRIBUTING.md`, `README.md`, `docs/INDEX.md` |
| fileScopeMustNotChange | `src/**`, `bin/**`, `skills/create-spine-tasks/SKILL.md` |
| artifactsMustExist | `CONTRIBUTING.md`, `README.md`, `docs/INDEX.md` |

## Steps

### Step 0: Preflight

- [ ] Confirm `CONTRIBUTING.md` is absent
- [ ] Read the current README contributor row and INDEX help section

### Step 1: Write the contributor guide

- [ ] `CONTRIBUTING.md` covers clone, `npm ci`, checkout CLI, lint/typecheck/`release:check`, and packet authoring
- [ ] The guide states workers do not call `spine_review_step`; the engine reviews after `.DONE`
- [ ] The guide tells dogfood operators to use `node bin/spine.mjs`, not a stale PATH `spine`
- [ ] README contributor row and `docs/INDEX.md` link `CONTRIBUTING.md`

### Step 2: Testing & Verification

- [ ] `rg -n 'CONTRIBUTING.md' README.md docs/INDEX.md` finds the new links
- [ ] `rg -l 'CONTRIBUTING.md|README.md|docs/INDEX.md' tests/` — run only hits that assert these docs; if none, record "no tests reference this doc"
- [ ] Run Contract `testCommand` (`true`) — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `CONTRIBUTING.md` — new contributor setup, verify, and packet path *(also in File Scope)*
- `README.md` — contributor Documentation row links `CONTRIBUTING.md` *(also in File Scope)*
- `docs/INDEX.md` — contributor / getting-help pointer to `CONTRIBUTING.md` *(also in File Scope)*

**Check If Affected:**
- `docs/README.md` — only if it still lists INDEX as the only contributor start
- `docs/adoption/bootstrap-checklist.md` — only if it quotes a missing CONTRIBUTING file

## Completion Criteria

- [ ] `CONTRIBUTING.md` exists and matches current Node/CLI/test commands
- [ ] README and INDEX link that file
- [ ] README landing sections from v2.41 stay intact
- [ ] Contract verified

## Git Commit Convention

- `docs(SP-947): complete Step N — description`

## Do NOT

- Rewrite the README pitch, install, or quick-start sections
- Change product code
- Edit `skills/create-spine-tasks/SKILL.md`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
