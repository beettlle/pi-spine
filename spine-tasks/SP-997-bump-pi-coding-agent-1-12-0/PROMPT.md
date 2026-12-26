# Task: SP-997 — bump pi-coding-agent to 1.12.0

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Dogfood stays on pi-coding-agent 1.10.0 while 1.12.0 is current; the Phase 1 peer drift threshold fired for this minor release. A runtime API change in pi could break the extension or worker spawn, so typecheck and the extension tests must stay green.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 0, Security: 1, Reversibility: 0

## Mission

Bump `@earendil-works/pi-coding-agent` from **1.10.0** to **1.12.0** in the lockfile (and raise the `devDependencies` range only if required for a clean install). Re-run install; confirm `npm audit` highs/criticals stay 0. Do not bump TypeScript 7, `@types/node` 26, or typebox.

## Dependencies

- **None**

## Context to Read First

- `package.json` — peer `*` (optional) and dev `^1.5.2` pins for `@earendil-works/pi-coding-agent`
- `package-lock.json` — resolved 1.10.0 entry
- `spine-tasks/SP-943-bump-pi-coding-agent-1-10-0/STATUS.md` — previous bump's discoveries

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** Network for npm install

## File Scope

- `package.json`
- `package-lock.json`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node bin/spine.mjs --version && node --test --test-reporter=dot tests/extensions/slash-commands-handlers.test.mjs tests/extensions/spine-orchestrate-slash.test.mjs tests/slash-commands.test.mjs` |
| fileScopeMustChange | `package-lock.json` |
| fileScopeMustNotChange | `README.md`, `bin/**`, `src/planner/**` |

## Steps

### Step 0: Preflight

- [ ] Record current resolved version (`npm ls @earendil-works/pi-coding-agent`) and `npm audit` summary (expect 0 high/critical)
- [ ] Skim the pi-coding-agent 1.11.0 and 1.12.0 changelogs (in `node_modules` after install, or the package README) for breaking changes to APIs this repo imports; record findings in STATUS

### Step 1: Bump to 1.12.0

- [ ] Update install so the lockfile resolves `@earendil-works/pi-coding-agent@1.12.0`
- [ ] Adjust `package.json` ranges only if needed for a clean install (keep peer `*`)
- [ ] Re-run `npm audit`; note the advisory delta in STATUS.md

### Step 2: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0
- [ ] `node bin/spine.mjs doctor` still reports a supported pi version (advisory PATH mismatch OK)

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md (before/after versions + audit)
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- None (CONTEXT release note is written at publish)

## Completion Criteria

- [ ] Lockfile resolves pi-coding-agent 1.12.0
- [ ] Contract verified; no new high/critical audit findings

## Git Commit Convention

- `chore(SP-997): complete Step N — description`

## Do NOT

- Bump typescript 7, `@types/node` 26, or typebox
- Use `npm audit fix --force`
- Change source code to adapt to pi API changes — if one is required, stop and record it in STATUS for a follow-up packet
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)

- 2026-12-26: Operator retargeted this packet from 1.11.0 to npm latest 1.12.0. 1.12.0 also updates `semver` to 7.8.6 (GHSA-rfgr-cjwv-66j6) and `minimatch` to 11.0.13.
