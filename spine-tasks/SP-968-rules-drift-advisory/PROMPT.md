# Task: SP-968 — rules drift doctor advisory

**Created:** 2026-12-18
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Installed spine rules in consumer repos go stale silently after upgrades. Doctor advisories must stay non-blocking so they never fail doctor or preflight.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Closes #451 — Add a non-blocking `spine doctor` advisory that compares each packaged spine rule in `PACKAGED_CURSOR_RULES` with the project's `.cursor/rules/<name>`. Report identical copies as ok. Report a differing copy as `ok: true, warning: true` with suggestedCommand `spine rules install --force`. Skip rules that are absent (no check emitted). Follow the existing agent-template drift advisory pattern.

## Dependencies

- **Task:** SP-957 (`PACKAGED_CURSOR_RULES` in `src/config/cursor-rules/install.mjs`)

## Context to Read First

- `src/config/cursor-rules/install.mjs` — `PACKAGED_CURSOR_RULES`
- `src/doctor/agent-template-drift.mjs` + `tests/doctor/agent-template-drift.test.mjs` — pattern to copy
- `src/doctor/run-doctor-checks.mjs` — advisory registration

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/doctor/cursor-rules-drift.mjs`
- `src/doctor/run-doctor-checks.mjs`
- `tests/doctor/cursor-rules-drift.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/doctor/cursor-rules-drift.test.mjs tests/doctor/agent-template-drift.test.mjs` |
| fileScopeMustChange | `src/doctor/cursor-rules-drift.mjs`, `src/doctor/run-doctor-checks.mjs`, `tests/doctor/cursor-rules-drift.test.mjs` |
| fileScopeMustNotChange | `src/config/cursor-rules/install.mjs`, `templates/cursor-rules/**`, `.cursor/rules/**` |
| artifactsMustExist | `src/doctor/cursor-rules-drift.mjs`, `tests/doctor/cursor-rules-drift.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Confirm SP-957 landed and the shape of `PACKAGED_CURSOR_RULES`
- [ ] Record the check shape used by `agent-template-drift.mjs` (label, detail, warning flag)

### Step 1: Advisory

- [ ] `src/doctor/cursor-rules-drift.mjs` exports `buildCursorRulesDriftDoctorChecks(projectRoot)` returning zero or more checks per the Mission
- [ ] Detail names the first drifted rule file; reads are bounded to the three packaged names
- [ ] Registered in `src/doctor/run-doctor-checks.mjs` next to the agent-template drift check

### Step 2: Tests

- [ ] `tests/doctor/cursor-rules-drift.test.mjs`: identical → no warning; edited copy → warning with `spine rules install --force`; missing file → no check; no `.cursor/` → no checks

### Step 3: Testing & Verification

- [ ] Run lint and typecheck
- [ ] Run Contract `testCommand` — exit 0
- [ ] `rg -l 'run-doctor-checks|buildAgentTemplateDriftDoctorCheck' tests/` — every hit in the Contract command or noted for post-integrate `release:check`

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md (SP-966 documents the advisory)
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (SP-966 owns onboarding docs)

**Check If Affected:**
- `docs/design/cursor-rules-discovery.md` — note in Discoveries for SP-966 if the advisory needs a mention

## Completion Criteria

- [ ] Drift advisory is non-blocking and suggests `spine rules install --force`
- [ ] Silent when rules are absent
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-968): complete Step N — description`
- `test(SP-968): description`

## Do NOT

- Make the drift check fail doctor or preflight
- Change install logic or packaged templates
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
