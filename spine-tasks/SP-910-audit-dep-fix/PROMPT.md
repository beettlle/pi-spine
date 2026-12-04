# Task: SP-910 — Clear npm audit critical and high findings

**Created:** 2026-12-04
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** `@earendil-works/pi-coding-agent` is a peer and dev dependency. Moving it can change runtime behavior of the extension. Stop if the fix needs a major bump or `--force`.
**Score:** 3/8 — Blast radius: 2, Pattern novelty: 0, Security: 0, Reversibility: 1

## Mission

Security hygiene (no tracking issue) — Clear the 4 `npm audit` findings (3 critical, 1 high) using `npm audit fix` without `--force`. The findings are in `@earendil-works/pi-coding-agent` (0.75.4–1.7.0), `@earendil-works/pi-mcp` (0.99.0–1.7.0), `cross-spawn` (7.0.0–7.1.0), and `minimatch` (7.4.0–11.0.7). Expected lockfile move: `@earendil-works/pi-coding-agent` to 1.8.0 (latest). Do not change other dependency ranges.

## Dependencies

- **None**

## Context to Read First

- `package.json` — `devDependencies` and `peerDependencies` for `@earendil-works/pi-coding-agent`
- Release manifest: `spine-tasks/_authoring/release-v2.37.0/manifest.md` (Dependency drift section)

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `package-lock.json`
- `package.json`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/cli/*.test.mjs tests/config/load.test.mjs` |
| fileScopeMustChange | `package-lock.json` |
| fileScopeMustNotChange | `src/**`, `bin/**` |

## Steps

### Step 0: Preflight

- [ ] `npm audit --json` baseline: expect 4 findings (3 critical, 1 high)
- [ ] `npm outdated` baseline recorded in STATUS Discoveries
- [ ] `npm ls @earendil-works/pi-coding-agent @earendil-works/pi-mcp cross-spawn minimatch` baseline recorded

### Step 1: Apply audit fix

- [ ] Run `npm audit fix` (no `--force`)
- [ ] If any finding remains, or the fix needs `--force` or a major bump outside `@earendil-works/pi-coding-agent`, STOP: write the blocker in STATUS and do not continue
- [ ] Record before/after versions in STATUS Discoveries

### Step 2: Install check

- [ ] Run `npm install` and confirm no new install-script warnings beyond the existing `protobufjs` notice
- [ ] `git diff --stat -- package.json package-lock.json` recorded in STATUS

### Step 3: Testing & Verification

- [ ] Run `npm audit --audit-level=high` and confirm exit 0 (manual verification; not in Contract because it needs network)
- [ ] Run lint: `npm run lint`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- None

## Completion Criteria

- [ ] `npm audit --audit-level=high` exits 0
- [ ] `package.json` dependency ranges unchanged except `@earendil-works/pi-coding-agent` if required
- [ ] Lint and Contract `testCommand` pass

## Git Commit Convention

- `fix(SP-910): complete Step N — npm audit critical and high findings`

## Do NOT

- Run `npm audit fix --force`
- Bump TypeScript, `@types/node`, or ESLint majors
- Edit `src/**` or `bin/**`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
