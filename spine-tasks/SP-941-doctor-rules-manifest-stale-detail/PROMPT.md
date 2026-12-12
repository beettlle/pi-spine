# Task: SP-941 — doctor stale rules-manifest detail

**Created:** 2026-12-11
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Operators see `stale (on disk: 15 rules; rescan: 15 rules)` and cannot tell what drifted.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 1
**Problem theory:** `buildRulesManifestDoctorCheck` reports only rule counts when fingerprints differ. Count-preserving drift (for example `alwaysApply` / description / spineClass changes) looks like a false stale warning.

## Mission

When the committed rules manifest is stale, make the doctor detail name the first drifted field or `relPath` instead of repeating identical counts. Keep the existing stale warning, `RULES_MANIFEST_STALE` code, and `spine rules sync` suggestion. Do not rewrite `.spine/rules-manifest.json` in this task.

## Dependencies

- **None**

## Context to Read First

- `src/doctor/rules-manifest.mjs` — `buildRulesManifestDoctorCheck` stale branch
- `src/config/cursor-rules/discover.mjs` — `fingerprintRulesManifest` payload fields
- `tests/doctor/rules-manifest.test.mjs` — existing stale-manifest coverage

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/doctor/rules-manifest.mjs`
- `tests/doctor/rules-manifest.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/doctor/rules-manifest.test.mjs` |
| fileScopeMustChange | `src/doctor/rules-manifest.mjs`, `tests/doctor/rules-manifest.test.mjs` |
| fileScopeMustNotChange | `src/dashboard/**`, `bin/**` |

## Steps

### Step 0: Preflight

- [ ] Reproduce the count-preserving stale case: same rule count, different fingerprint
- [ ] Confirm current detail string only prints on-disk vs rescan counts

### Step 1: Name the drift

- [ ] Stale detail names at least one drifted `relPath` and field (for example `alwaysApply` or `description`) when counts match
- [ ] Keep warning, code, and suggested command
- [ ] Add a unit test for count-preserving drift detail

### Step 2: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] `rg -l 'stale \(on disk:' tests/` — include every hit in the scoped test run, or record none besides this task's doctor tests
- [ ] Run Contract `testCommand` — exit 0
- [ ] Fix all failures

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — only if it quotes the old stale-count sentence

## Completion Criteria

- [ ] Count-preserving stale warnings name the drifted rule/field
- [ ] Scoped doctor tests green; Contract verified

## Git Commit Convention

- `fix(SP-941): complete Step N — description`
- `test(SP-941): description`

## Do NOT

- Commit a refreshed `.spine/rules-manifest.json` in this task (operator hygiene; workers must not edit `.spine/`)
- Change fingerprint semantics
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
