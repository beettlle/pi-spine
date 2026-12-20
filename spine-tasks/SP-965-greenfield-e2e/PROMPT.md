# Task: SP-965 — greenfield onboarding E2E test

**Created:** 2026-12-18
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** No test runs the real first-use path (init → first packet → commit → preflight). Each onboarding break this release fixes would have been caught by one.
**Score:** 2/8 — Blast radius: 0, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Closes #448 — Add an end-to-end test of greenfield onboarding using in-process APIs (no network, no pi). For two temp repos, run init (`runInit`), add one valid `SP-001` packet, commit everything, and run the preflight checks that do not need pi. Assert `config`, `tasks-root`, `dependencies-json`, `tasks-validate`, `git-clean`, and `worktree-setup-hook` all pass. The two repos are (a) an npm project whose `package.json` has `typecheck` and `test` scripts and (b) a Flutter-shaped project with `pubspec.yaml`. Also assert the npm repo got npm testing commands and no Flutter hook, and the Flutter repo got flutter commands and the hook.

## Dependencies

- **Task:** SP-958 (init writes `dependencies.json`)
- **Task:** SP-959 (preflight dependency handling)
- **Task:** SP-962 (testing-command detection)
- **Task:** SP-969 (Flutter hook only for Flutter repos; detected `baseBranch`)

## Context to Read First

- `src/init/scaffold.mjs` — `runInit`
- `src/config/spine-preflight-lib.mjs` and `src/config/preflight/*.mjs` — check functions and ids
- `tests/spine-preflight.test.mjs` — how existing tests build temp repos and call checks
- `tests/helpers/git-fixture.mjs` — `destroyGitRepo` (use for teardown; bare `rm` races the git-ai daemon, see SP-953)
- `tests/fixtures/adoption-repo/taskplane-tasks/AD-001-smoke/PROMPT.md` — minimal valid packet shape (adapt to `SP-001` with a Contract)

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `tests/init/greenfield-e2e.test.mjs`
- `tests/fixtures/greenfield/SP-001-hello/PROMPT.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/init/greenfield-e2e.test.mjs` |
| fileScopeMustChange | `tests/init/greenfield-e2e.test.mjs`, `tests/fixtures/greenfield/SP-001-hello/PROMPT.md` |
| fileScopeMustNotChange | `src/**`, `bin/**`, `templates/**` |
| artifactsMustExist | `tests/init/greenfield-e2e.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Identify the exported preflight check functions and their ids; record which checks need pi or network (excluded)
- [ ] Confirm SP-958, SP-959, SP-962, SP-969 landed

### Step 1: Fixture packet

- [ ] `tests/fixtures/greenfield/SP-001-hello/PROMPT.md` passes `validatePrompt` with `contract.mode: "required"` (Contract table, Testing step, Do NOT)

### Step 2: E2E test

- [ ] Helper builds a temp git repo (`git init -b main`, local user.name/email), writes ecosystem marker files, runs `runInit`, copies the fixture packet into the tasks root, adds `"SP-001": []` to `dependencies.json`, commits
- [ ] Asserts the six checks pass for both ecosystems and the ecosystem-specific config/hook expectations
- [ ] Negative case: skip the commit → `git-clean` fails (proves the check is live)
- [ ] Teardown uses `destroyGitRepo`

### Step 3: Testing & Verification

- [ ] Run lint
- [ ] Run Contract `testCommand` 3 times — exit 0 each (flake check)

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md (any check that unexpectedly fails on a fresh init → Blocker with exact message, do not patch `src/` here)
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- None

## Completion Criteria

- [ ] E2E test green for npm and Flutter greenfield repos
- [ ] Negative git-clean case proves the assertion
- [ ] Stable across 3 runs

## Git Commit Convention

- `test(SP-965): complete Step N — description`

## Do NOT

- Change product code to make the test pass — log a Blocker instead
- Spawn pi, hit the network, or run a batch
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
