# Task: SP-933 — untrack coverage policy test

**Created:** 2026-12-11
**Size:** S
**Type:** execute

## Review Level: 0 (None)

**Risk:** Tracked+gitignored `tests/coverage/policy.test.mjs` keeps doctor warning and confuses ignore semantics.
**Score:** 0/8 — Blast radius: 0, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Doctor hygiene — untrack `tests/coverage/policy.test.mjs` while keeping the working-tree file (rely on `.gitignore`). Run `git rm --cached -- tests/coverage/policy.test.mjs` so the path is no longer in the index. Do not delete the on-disk file. Do not edit ignore rules unless the path is not already ignored.

## Dependencies

- **None**

## Context to Read First

- None (deterministic git index hygiene)

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `tests/coverage/policy.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| runCommand | `git rm --cached -- tests/coverage/policy.test.mjs` |
| testCommand | `test -f tests/coverage/policy.test.mjs && git check-ignore -q tests/coverage/policy.test.mjs` |
| fileScopeMustChange | `tests/coverage/policy.test.mjs` |

## Steps

### Step 0: Run command

- [ ] Engine runs Contract `runCommand`

### Step 1: Testing & Verification

- [ ] Contract `testCommand` passes (file still on disk; ignored by git)
- [ ] `git ls-files --error-unmatch tests/coverage/policy.test.mjs` fails (untracked from index)

## Completion Criteria

- [ ] `runCommand` exit 0 and Contract verified
- [ ] Working-tree file retained

## Do NOT

- Delete the working-tree file
- Broaden to other tracked+gitignored paths
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))
