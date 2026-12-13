# Task: SP-948 — runbook quota-risk signal

**Created:** 2026-12-12
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** Operators reading the release-cycle runbook still see that the doctor/preflight quota-risk signal is unimplemented, even though SP-700 / #251 shipped the advisory warning.
**Score:** 1/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0
**Problem theory:** The v2.12.1 release-cycle subsection still says the optional #248 quota-risk signal is "not implemented this release". Later runbook text already describes the live doctor warning. The leftover sentence contradicts shipped behavior.

## Mission

Update the operator runbook release-cycle subsection so it states that `spine doctor` already warns on quota-risk escalate/hard worker pins (#251 / SP-700). Keep the one-pin rule (#248). Keep the warning advisory: it does not fail preflight and is not a reason to change pins mid-release. Do not edit doctor code.

## Dependencies

- **None**

## Context to Read First

- `docs/adoption/operator-runbook.md` — "Release cycles: scope approval, one pin, push after land loop" and the later quota-fallback doctor paragraph
- `skills/spine-release-operator/SKILL.md` — current quota-risk advisory wording
- `docs/release/post-mortem-v2.13.0.md` — SP-700 closed #251

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `docs/adoption/operator-runbook.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `docs/adoption/operator-runbook.md` |
| fileScopeMustNotChange | `src/**`, `bin/**`, `skills/spine-release-operator/SKILL.md` |
| artifactsMustExist | `docs/adoption/operator-runbook.md` |

## Steps

### Step 0: Preflight

- [ ] Find the leftover "not implemented this release" quota-risk sentence
- [ ] Confirm later runbook text already describes the live doctor warning

### Step 1: Align the leftover sentence

- [ ] The release-cycle subsection says the doctor/preflight quota-risk advisory exists
- [ ] The one-pin rule and "do not mid-release edit agent pins" remain
- [ ] The advisory is not described as a preflight failure or a pin-change trigger
- [ ] No doctor or preflight code changes

### Step 2: Testing & Verification

- [ ] `rg -n 'not implemented this release' docs/adoption/operator-runbook.md` has no remaining quota-risk leftover
- [ ] `rg -l 'quota-risk|quota risk' tests/` — run only hits that assert runbook text; if none, record "no tests reference this doc"
- [ ] Run Contract `testCommand` (`true`) — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/adoption/operator-runbook.md` — quota-risk leftover matches shipped doctor advisory *(also in File Scope)*

**Check If Affected:**
- `docs/QUICK-REFERENCE.md` — only if it still says the signal is unimplemented
- `skills/spine-release-operator/SKILL.md` — read only; already documents the advisory

## Completion Criteria

- [ ] Runbook release-cycle text matches the shipped #251 doctor warning
- [ ] One-pin policy remains
- [ ] Contract verified

## Git Commit Convention

- `docs(SP-948): complete Step N — description`

## Do NOT

- Change doctor, preflight, or agent-pin code
- Weaken the #248 one-pin rule
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
