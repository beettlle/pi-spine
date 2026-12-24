# Task: SP-990 — `spine wait --until` group aliases

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** `parseUntilDiagnoses` gates every operator and agent wait loop. Groups must expand to concrete diagnosis names before matching, so the sibling-lane hold (#375) and the `failed` phase alias (#252) keep working unchanged.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 0

## Mission

Closes #458 — Let `spine wait --until` accept `@group` tokens that expand to sets of diagnoses and mix with plain names (`--until @gate,@done`, `--until @any,state_drift`).

- **Groups** (in `src/cli/spine-wait.mjs`): export `WAIT_UNTIL_GROUPS` (a frozen map) and `WAIT_UNTIL_STEADY_STATES` (`running`, `engine_still_running`):

| Group | Expands to |
|---|---|
| `@done` | `completed`, `completed_manual`, `failed`, `aborted`, `limbo_stale` |
| `@recovery` | `needs_retry`, `worker_orphaned`, `worker_done_missing`, `engine_orphaned`, `needs_replan`, `human_base_diverged`, `state_drift`, `failed` |
| `@gate` | `needs_merge`, `needs_integrate`, `integrate_isolated_ok`, `pending_lane_land`, `gate_open`, `needs_approval`, `post_merge_limbo` |
| `@paused` | `paused`, `aborted` |
| `@any` | every `VALID_UNTIL_DIAGNOSES` entry minus `WAIT_UNTIL_STEADY_STATES` (computed by subtraction, so new diagnoses are included automatically) |

  If a listed member is not in `VALID_UNTIL_DIAGNOSES` on current `main`, drop it from the group and record that in STATUS. Do not add new diagnoses.
- **Parsing:** `parseUntilDiagnoses` expands tokens that start with `@`. An unknown group throws an error that lists the valid groups. Plain tokens keep their current validation. The result is still a `Set` of concrete names, so overlapping groups dedupe.
- **Display:** the start banner, timeout line, and interrupt line in `src/cli/wait.mjs` show the raw tokens the operator typed (`Waiting for @any`), not the ~20-name expansion. `parseWaitArgs` returns the raw tokens alongside the expanded set (for example `untilTokens`), and `runSpineWait` accepts them as an optional display label, falling back to the sorted set.
- **Help:** mention groups in the usage string in `bin/spine-cli/wait.mjs` and in `formatValidWaitUntilDiagnoses` (for example, append `; groups: @done, @recovery, @gate, @paused, @any`).

## Dependencies

- **None**

## Context to Read First

- `src/cli/spine-wait.mjs` — `VALID_UNTIL_DIAGNOSES`, `parseUntilDiagnoses`, `WAIT_LIVE_SIBLING_GATED_DIAGNOSES`, `matchReconciliationUntil`
- `src/cli/wait.mjs` — `parseWaitArgs`, `formatUntilList`, `formatWaitBanner`, `runSpineWait`
- `bin/spine-cli/wait.mjs` — usage string
- `tests/cli/wait.test.mjs`, `tests/cli/spine-wait-failed-match.test.mjs`, `tests/cli/spine-wait-diagnosis.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/cli/spine-wait.mjs`
- `src/cli/wait.mjs`
- `bin/spine-cli/wait.mjs`
- `tests/cli/spine-wait-groups.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/cli/spine-wait-groups.test.mjs tests/cli/wait.test.mjs tests/cli/spine-wait-failed-match.test.mjs tests/cli/spine-wait-diagnosis.test.mjs` |
| fileScopeMustChange | `src/cli/spine-wait.mjs`, `src/cli/wait.mjs`, `tests/cli/spine-wait-groups.test.mjs` |
| fileScopeMustNotChange | `src/batch/diagnosis.mjs`, `src/batch/diagnosis-suggested-command.mjs` |
| artifactsMustExist | `tests/cli/spine-wait-groups.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `parseUntilDiagnoses` and `parseWaitArgs` (upstream); record callers in STATUS
- [ ] Check each group member against `VALID_UNTIL_DIAGNOSES`; record any missing names in STATUS

### Step 1: Group expansion

- [ ] `WAIT_UNTIL_GROUPS` and `WAIT_UNTIL_STEADY_STATES` exported; `@any` computed by subtraction
- [ ] `parseUntilDiagnoses` expands `@` tokens, rejects unknown groups with the list of valid groups, and keeps plain-name validation unchanged
- [ ] `formatValidWaitUntilDiagnoses` and the `bin/spine-cli/wait.mjs` usage string mention the groups

### Step 2: Raw-token display

- [ ] `parseWaitArgs` returns the raw tokens; banner, timeout, and interrupt lines show them (for example `Waiting for @any`)

### Step 3: Testing & Verification

- [ ] `tests/cli/spine-wait-groups.test.mjs`: every `VALID_UNTIL_DIAGNOSES` entry is in `@any` or `WAIT_UNTIL_STEADY_STATES`; each group expands to exactly its members; groups and plain names mix and dedupe; unknown `@foo` is rejected with the valid-group list; `@any` does not match `running` or `engine_still_running`; `@recovery` still holds `needs_retry` while a sibling lane is live; the banner shows the raw tokens
- [ ] Run Contract `testCommand` — exit 0

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (SP-991 / #459 updates docs and skills)

**Check If Affected:**
- None

## Completion Criteria

- [ ] `spine wait --until @any` wakes on every non-steady-state diagnosis
- [ ] Groups mix with plain names; unknown groups fail with a clear message
- [ ] Human output shows the tokens the operator typed
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-990): complete Step N — description`
- `test(SP-990): description`

## Do NOT

- Add a literal `all` token or unprefixed group names
- Add or rename diagnoses in the taxonomy
- Change suggested-command strings, docs, or skills (SP-991 / #459)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
