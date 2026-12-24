# SP-990: `spine wait --until` group aliases — Status

**Current Step:** Step 0
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-24
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `parseUntilDiagnoses` and `parseWaitArgs` (upstream); record callers in STATUS
- [ ] Check each group member against `VALID_UNTIL_DIAGNOSES`; record any missing names in STATUS

---

### Step 1: Group expansion
**Status:** ⬜ Not Started

- [ ] `WAIT_UNTIL_GROUPS` and `WAIT_UNTIL_STEADY_STATES` exported; `@any` computed by subtraction
- [ ] `parseUntilDiagnoses` expands `@` tokens, rejects unknown groups with the list of valid groups, and keeps plain-name validation unchanged
- [ ] `formatValidWaitUntilDiagnoses` and the `bin/spine-cli/wait.mjs` usage string mention the groups

---

### Step 2: Raw-token display
**Status:** ⬜ Not Started

- [ ] `parseWaitArgs` returns the raw tokens; banner, timeout, and interrupt lines show them (for example `Waiting for @any`)

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `tests/cli/spine-wait-groups.test.mjs`: every `VALID_UNTIL_DIAGNOSES` entry is in `@any` or `WAIT_UNTIL_STEADY_STATES`; each group expands to exactly its members; groups and plain names mix and dedupe; unknown `@foo` is rejected with the valid-group list; `@any` does not match `running` or `engine_still_running`; `@recovery` still holds `needs_retry` while a sibling lane is live; the banner shows the raw tokens
- [ ] Run Contract `testCommand` — exit 0

---

### Step 4: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
