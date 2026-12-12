# Task: SP-940 — docs navigation sync after README rewrite

**Created:** 2026-12-11
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** After the README rewrite, docs indexes can still describe the old overview or send readers to stale headings.
**Score:** 1/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Update `docs/INDEX.md` and `docs/README.md` so they describe the rewritten root `README.md` as the everyone-path overview and point at current headings (quick start, install, docs map). Do not rewrite the README itself.

## Dependencies

- **Task:** SP-939 (full README rewrite must exist before nav copy is updated)

## Context to Read First

- `README.md` — rewritten overview
- `docs/INDEX.md` — User Guides row for `../README.md`
- `docs/README.md` — For New Users pointer

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `docs/INDEX.md`
- `docs/README.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `docs/INDEX.md`, `docs/README.md` |
| fileScopeMustNotChange | `README.md`, `src/**`, `bin/**` |
| artifactsMustExist | `docs/INDEX.md`, `docs/README.md` |

## Steps

### Step 0: Preflight

- [ ] Read the rewritten README headings
- [ ] Find current README pointers in `docs/INDEX.md` and `docs/README.md`

### Step 1: Nav sync

- [ ] `docs/INDEX.md` describes the root README as the current project overview / landing page
- [ ] `docs/README.md` For New Users pointer matches the rewritten README
- [ ] Links use headings that exist after SP-938/SP-939
- [ ] Do not edit `README.md`

### Step 2: Testing & Verification

- [ ] Confirm `docs/INDEX.md` and `docs/README.md` still link `../README.md`
- [ ] `rg -l 'docs/INDEX.md|docs/README.md' tests/` — run hits that assert these docs; else record "no tests reference these docs"
- [ ] Run Contract `testCommand` (`true`) — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/INDEX.md` — README overview row and everyone-path copy *(also in File Scope)*
- `docs/README.md` — new-user pointer to the rewritten README *(also in File Scope)*

**Check If Affected:**
- `docs/adoption/bootstrap-checklist.md` — only if it quotes a removed README heading

## Completion Criteria

- [ ] Docs indexes match the rewritten README
- [ ] Contract verified

## Git Commit Convention

- `docs(SP-940): complete Step N — description`

## Do NOT

- Edit `README.md`
- Rewrite `docs/adoption/why-pi-spine.md`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
