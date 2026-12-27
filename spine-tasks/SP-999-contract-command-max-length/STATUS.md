# SP-999: Configurable Contract command character limit — Status

**Current Step:** Done
**Status:** ✅ Complete (awaiting engine review)
**Last Updated:** 2026-12-26
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `parseContract` and `validateContractConfig` (upstream); record callers and risk in STATUS
- [x] Confirm `validatePrompt` already receives `options.contract` from `spine tasks validate`

---

### Step 1: Config key
**Status:** ✅ Complete

- [x] `contract.testCommandMaxLength` validated with documented bounds; unset keeps 500; invalid values fail closed with a suggested settings command
- [x] `spine settings` lists and round-trips the key

---

### Step 2: Parse and validate honor the limit
**Status:** ✅ Complete

- [x] Default parse still rejects a 501-character command; a raised limit accepts a command that default rejects
- [x] The same limit applies to `testCommand`, `runCommand`, and `reviewCommand`
- [x] Metacharacter rejection is unchanged

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] `tests/batch/contract-command-max-length.test.mjs`: default 500 rejects 501; raised limit accepts a command default rejects; invalid config fails validation; settings path parses
- [x] Run Contract `testCommand` — exit 0

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus impact `parseContract` upstream: MEDIUM, 8 direct callers (`validatePrompt` ×2, `readParentContract`, `commitLaneWorktree`, `runWorker`, `checkStubReleaseCritical`, `listPrelandedFileScopeStaleTasks`, `runContractVerifyGate`), 18 processes — matches authoring note; change is additive (new optional `options` param), default path unchanged | Accepted | GitNexus impact, main-repo index |
| GitNexus impact `validateContractConfig` upstream: LOW, 2 direct callers (`loadSpineConfig`, `validateSpineConfig`) — additive validation block only | Accepted | GitNexus impact |
| `loadTaskPacket(folderPath, options)` forwards options into `validatePrompt(promptMarkdown, options)`; `bin/spine-tasks.mjs:288` passes `{ contract: config.contract }` — no CLI change needed | Confirmed | `src/tasks/packet/index.mjs:63-66`, `bin/spine-tasks.mjs:287-288` |
| `tests/config/contract-mode.test.mjs:24` asserts `deepEqual(CONTRACT_DEFAULTS, {mode, legacyTaskIdPrefixes})` — adding `testCommandMaxLength` to `CONTRACT_DEFAULTS` would break that out-of-scope test; decided to keep the default as an exported constant `CONTRACT_TEST_COMMAND_MAX_LENGTH_DEFAULT = 500` in `src/config/contract.mjs` and resolve `options.contract?.testCommandMaxLength ?? 500` in `parseContract`. `src/config/defaults.mjs` stays untouched (in scope but needs no edit) | Accepted | `tests/config/contract-mode.test.mjs`, `src/config/defaults.mjs:48` |
| Bounds chosen: min 100, max 4000, default 500 — raises are the use case; a documented 4000 ceiling keeps packet size and review noise bounded (4× above default) | Accepted | `src/config/contract.mjs` |
| GitNexus `detect_changes` could not run for this lane: `.gitnexus/run.cjs` is absent in this worktree and the registered index covers other worktrees (impact calls against this lane path returned "Repository not found"); pre-edit upstream impact was run on the indexed main repo instead, and the diff is additive-only (new optional `options` param, new validation block, new settings field, new tests) | Accepted | This file |
| Known deferred gap (by design): engine call sites that parse packets without `validatePrompt` (`readParentContract`, `runContractVerifyGate`, etc.) still use the 500 default — SP-1001 threads the limit through them | Accepted | `spine-tasks/SP-1001` (per PROMPT Dependencies) |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-26 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-27 | Step 0 preflight | Impact on `parseContract` (MEDIUM, 8 direct callers) and `validateContractConfig` (LOW, 2 direct callers) recorded; `options.contract` pass-through confirmed |
| 2026-12-27 | Step 1 config key | Bounds MIN 100 / MAX 4000 / DEFAULT 500 exported; `validateContractConfig` fail-closed block; settings field registered; EXPECTED_PATHS updated |
| 2026-12-27 | Step 2 parse/validate | `parseContract(markdown, options)` + `applyContractField(..., maxCommandLength)`; `validatePrompt` forwards `options.contract`; metachar scanner untouched |
| 2026-12-27 | Step 3 verification | New test file green (11 tests); Contract `testCommand` (lint + typecheck + 3 test files) exit 0 |
| 2026-12-27 | Step 4 delivery | Documentation Requirements: None (SP-1000 documents the key); completion criteria all satisfied |

---

## Blockers

*None*
