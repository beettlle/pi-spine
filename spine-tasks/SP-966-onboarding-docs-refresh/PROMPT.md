# Task: SP-966 — onboarding docs refresh

**Created:** 2026-12-18
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** Docs-only. The bootstrap checklist predates this release (it says the suite has "567" tests; the real count is about 3,700). It never mentions committing after init, `dependencies.json`, or the new commands. The runbook contract-settings table omits `contract.enforceFileScope` (deferred from SP-953).
**Score:** 1/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Closes #449 — Bring onboarding docs in line with v2.43.0 behavior. In `docs/adoption/bootstrap-checklist.md`, the greenfield path should cover:

- what `spine init` now writes, including `dependencies.json` and detected testing commands, `baseBranch`, and the Flutter hook only for Flutter repos;
- an explicit commit step before doctor;
- `spine init --repair` for existing projects;
- `spine rules install` for Cursor users;
- `spine deps init` / `spine deps repair` for dependency-file problems.

Update the quick-reference table and remove the stale "567 tests" claim. Add `spine init --repair`, `spine deps init|repair`, and `spine rules install` to `docs/QUICK-REFERENCE.md`. Add `contract.enforceFileScope` (`warn` | `fail`, default unset) to the operator runbook's contract settings table.

## Dependencies

- **Task:** SP-967 (deps commands; also edited `docs/QUICK-REFERENCE.md`)
- **Task:** SP-957 (rules install)
- **Task:** SP-968 (rules drift doctor advisory)
- **Task:** SP-962 (detected testing commands)
- **Task:** SP-969 (detected `baseBranch`, conditional Flutter hook)
- **Task:** SP-964 (`--repair`)

## Context to Read First

- `docs/adoption/bootstrap-checklist.md`
- `docs/QUICK-REFERENCE.md`
- `docs/adoption/operator-runbook.md` — contract settings table (~line 266) and change-log list
- `bin/spine.mjs` help text (source of truth for flags)
- STATUS.md Discoveries in SP-956, SP-957, SP-958, SP-959, SP-962, SP-963, SP-964, SP-967, SP-968, SP-969 for doc follow-ups

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `docs/adoption/bootstrap-checklist.md`
- `docs/QUICK-REFERENCE.md`
- `docs/adoption/operator-runbook.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `docs/adoption/bootstrap-checklist.md`, `docs/QUICK-REFERENCE.md`, `docs/adoption/operator-runbook.md` |
| fileScopeMustNotChange | `src/**`, `bin/**`, `templates/**` |

## Steps

### Step 0: Preflight

- [ ] Run `node bin/spine.mjs help` and record the actual init/deps/rules flags in STATUS (docs must match)
- [ ] Collect doc follow-ups from the listed tasks' STATUS Discoveries

### Step 1: Bootstrap checklist

- [ ] Greenfield step 3 describes current init output (dependencies.json, detection, conditional Flutter hook) and adds "commit the scaffold" before doctor
- [ ] New "Existing project or upgrade" subsection: `spine init --repair` (never overwrites), `spine deps repair`
- [ ] Cursor note mentions `spine rules install`; quick-reference table rows added; "567" test count removed (no hardcoded count)

### Step 2: Quick reference + runbook

- [ ] `docs/QUICK-REFERENCE.md` lists `spine init --repair`, `spine deps init`, `spine deps repair [--write]`, `spine rules install [--force]` (keep SP-967 entries; dedupe)
- [ ] Operator runbook contract table adds `contract.enforceFileScope`; any quoted old preflight dependency messages updated to SP-959 wording

### Step 3: Testing & Verification

- [ ] `rg -l 'bootstrap-checklist|QUICK-REFERENCE|operator-runbook' tests/` — run every hit with `node --test --test-reporter=dot <files>` (none → note it)
- [ ] `rg -n '567' docs/adoption/bootstrap-checklist.md` returns nothing
- [ ] If SP-960's guard test exists, run `node --test --test-reporter=dot tests/arch/docs-dependencies-json-examples.test.mjs` — exit 0

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/adoption/bootstrap-checklist.md`
- `docs/QUICK-REFERENCE.md`
- `docs/adoption/operator-runbook.md`

**Check If Affected:**
- `README.md` quick start — note in Discoveries if it contradicts the checklist (do not edit; outside scope)

## Completion Criteria

- [ ] Checklist covers commit-after-init, `--repair`, deps commands, rules install
- [ ] Quick reference and runbook list the new commands/option
- [ ] Doc-referencing tests green

## Git Commit Convention

- `docs(SP-966): complete Step N — description`

## Do NOT

- Document flags that `node bin/spine.mjs help` does not show
- Edit README, skills, or rules
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
