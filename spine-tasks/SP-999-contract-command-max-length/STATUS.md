# SP-999: Configurable Contract command character limit — Status

**Current Step:** Not Started
**Status:** 🔵 Ready for Execution
**Last Updated:** 2026-12-26
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `parseContract` and `validateContractConfig` (upstream); record callers and risk in STATUS
- [ ] Confirm `validatePrompt` already receives `options.contract` from `spine tasks validate`

---

### Step 1: Config key
**Status:** ⬜ Not Started

- [ ] `contract.testCommandMaxLength` validated with documented bounds; unset keeps 500; invalid values fail closed with a suggested settings command
- [ ] `spine settings` lists and round-trips the key

---

### Step 2: Parse and validate honor the limit
**Status:** ⬜ Not Started

- [ ] Default parse still rejects a 501-character command; a raised limit accepts a command that default rejects
- [ ] The same limit applies to `testCommand`, `runCommand`, and `reviewCommand`
- [ ] Metacharacter rejection is unchanged

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `tests/batch/contract-command-max-length.test.mjs`: default 500 rejects 501; raised limit accepts a command default rejects; invalid config fails validation; settings path parses
- [ ] Run Contract `testCommand` — exit 0

---

### Step 4: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-26 | Task staged | PROMPT.md and STATUS.md created |

---

## Blockers

*None*
