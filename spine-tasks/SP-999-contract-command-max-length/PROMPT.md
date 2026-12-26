# Task: SP-999 — Configurable Contract command character limit

**Created:** 2026-12-26
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** `parseContract` and `validatePrompt` gate every packet. A raised limit that is not passed through those functions would still reject commands at 500. An unbounded configured value would make packet size and review noise unbounded. Default 500 must stay unless the operator sets the key.
**Score:** 4/8 — Blast radius: 2, Pattern novelty: 1, Security: 1, Reversibility: 0

## Mission

Partial #472 — Make the Contract command character cap configurable as `contract.testCommandMaxLength`, default **500**, with a documented upper bound. Follow the #369 shape (`contract.testTimeoutMs` in `src/config/contract.mjs` + `spine settings`).

- Add validated bounds, for example `CONTRACT_TEST_COMMAND_MAX_LENGTH_MIN` / `_MAX`, default 500. Operators may raise the cap; they cannot set it unbounded.
- `validateContractConfig` rejects a non-integer, out-of-range, or otherwise invalid value with a suggested `spine settings set contract.testCommandMaxLength …` command.
- Register the key in `src/config/settings-fields.mjs` next to the other `contract.*` keys.
- `parseContract(markdown, options?)` and `validatePrompt(..., { contract })` use the configured limit for `testCommand`, `runCommand`, and `reviewCommand`. Omitting the option keeps today's 500-character rejection (`Contract ${field} exceeds ${limit} characters`).
- `spine tasks validate` already passes `contract: config.contract` into `loadTaskPacket`; once `validatePrompt` honors that object, validate uses the configured limit.
- Keep the #268 metacharacter scanner unchanged.
- SP-1001 threads the same limit through remaining `parseContract` call sites that do not go through `validatePrompt`. Do not edit those call sites in this task.

## Dependencies

- **None**

## Context to Read First

- `src/tasks/packet/parse-prompt.mjs` — `TEST_COMMAND_MAX_LENGTH`, `applyContractField`, `parseContract`
- `src/config/contract.mjs` — `validateContractConfig` and `contract.testTimeoutMs` (#369)
- `src/config/settings-fields.mjs` — `contract.testTimeoutMs` field
- `src/tasks/packet/validate-prompt.mjs` — `validatePrompt` options (`contract`)
- `bin/spine-tasks.mjs` — `loadTaskPacket(..., { contract: config.contract })`
- `tests/batch/contract-timeout-config.test.mjs` — #369 test shape

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/tasks/packet/parse-prompt.mjs`
- `src/tasks/packet/validate-prompt.mjs`
- `src/config/contract.mjs`
- `src/config/settings-fields.mjs`
- `src/config/defaults.mjs`
- `tests/batch/contract-command-max-length.test.mjs`
- `tests/config/settings-fields.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/batch/contract-command-max-length.test.mjs tests/batch/contract-timeout-config.test.mjs tests/config/settings-fields.test.mjs` |
| fileScopeMustChange | `src/tasks/packet/parse-prompt.mjs`, `src/config/contract.mjs`, `src/config/settings-fields.mjs`, `tests/batch/contract-command-max-length.test.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/batch/engine.mjs`, `docs/**` |
| artifactsMustExist | `tests/batch/contract-command-max-length.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `parseContract` and `validateContractConfig` (upstream); record callers and risk in STATUS. Authoring-time: `parseContract` MEDIUM (8 direct callers); `TEST_COMMAND_MAX_LENGTH` UNKNOWN with text-search uses only at `parse-prompt.mjs` lines 41, 483, 484; `validateContractConfig` LOW
- [ ] Confirm `validatePrompt` already receives `options.contract` from `spine tasks validate`

### Step 1: Config key

- [ ] `contract.testCommandMaxLength` validated with documented bounds; unset keeps 500; invalid values fail closed with a suggested settings command
- [ ] `spine settings` lists and round-trips the key

### Step 2: Parse and validate honor the limit

- [ ] Default parse still rejects a 501-character command; a raised limit accepts a command that default rejects
- [ ] The same limit applies to `testCommand`, `runCommand`, and `reviewCommand`
- [ ] Metacharacter rejection is unchanged

### Step 3: Testing & Verification

- [ ] `tests/batch/contract-command-max-length.test.mjs`: default 500 rejects 501; raised limit accepts a command default rejects; invalid config fails validation; settings path parses
- [ ] Run Contract `testCommand` — exit 0

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (SP-1000 documents the key)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Unset config still rejects a 501-character Contract command
- [ ] A raised `contract.testCommandMaxLength` is honored by `parseContract` / `validatePrompt`
- [ ] Invalid values fail config validation
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-999): complete Step N — description`
- `test(SP-999): description`

## Do NOT

- Change the #268 metacharacter scanner
- Remove the length check
- Document the key (SP-1000)
- Thread remaining `parseContract` call sites (SP-1001)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
