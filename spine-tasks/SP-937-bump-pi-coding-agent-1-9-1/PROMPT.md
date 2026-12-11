# Task: SP-937 — bump pi-coding-agent to 1.9.1

**Created:** 2026-12-11
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Peer/dev agent skew leaves dogfood on 1.8.0 while PATH pi is 1.9.1; low minimatch advisory rides under 1.8.x.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 0, Security: 1, Reversibility: 1

## Mission

Bump `@earendil-works/pi-coding-agent` from **1.8.0** to **1.9.1** in the lockfile (and tighten `devDependencies` / optionalOverrides ranges only if required for a clean install). Re-run install; confirm `npm audit` highs/criticals stay 0 and the prior low minimatch finding under pi-coding-agent is cleared or reduced. Do not bump typescript 7 or `@types/node` 26.

## Dependencies

- **None**

## Context to Read First

- `package.json` — current peer/dev pins for `@earendil-works/pi-coding-agent`
- `package-lock.json` — resolved 1.8.0 entry

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** Network for npm install

## File Scope

- `package.json`
- `package-lock.json`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node bin/spine.mjs --version` |
| fileScopeMustChange | `package-lock.json` |
| fileScopeMustNotChange | `src/**`, `bin/**` |

## Steps

### Step 0: Preflight

- [ ] Record current resolved version (`npm ls @earendil-works/pi-coding-agent`)
- [ ] Capture `npm audit` summary (expect 0 high/critical; 2 low via minimatch)

### Step 1: Bump to 1.9.1

- [ ] Update install so lockfile resolves `@earendil-works/pi-coding-agent@1.9.1`
- [ ] Adjust `package.json` ranges only if needed for a clean install (keep peer `*` unless install forces otherwise)
- [ ] Re-run `npm audit`; note advisory delta in STATUS.md

### Step 2: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] Run Contract `testCommand` — exit 0
- [ ] `node bin/spine.mjs doctor` still reports supported pi version (advisory PATH mismatch OK)

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md (before/after versions + audit)
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- `spine-tasks/CONTEXT.md` — release note will record the bump later

## Completion Criteria

- [ ] Lockfile resolves pi-coding-agent 1.9.1
- [ ] Contract verified; no new high/critical audit findings

## Git Commit Convention

- `chore(SP-937): complete Step N — description`

## Do NOT

- Bump typescript 7, `@types/node` 26, or typebox majors
- Use `npm audit fix --force` without STATUS documentation
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))
