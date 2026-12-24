# SP-979: Non-JS full-suite commands in packing weight — Status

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

- [ ] GitNexus impact on `resolveTaskWeight` and `buildPlan` (upstream); record risk in STATUS

---

### Step 1: Default pattern
**Status:** ⬜ Not Started

- [ ] Each listed ecosystem command matches; `-only-testing:` and single-package `go test` stay light; every existing JS match still matches

---

### Step 2: Config override
**Status:** ⬜ Not Started

- [ ] `waves.heavyVerifyPatterns` validated in the config schema (array of non-empty, compilable strings) with a `suggestedCommand` on error
- [ ] `buildPlan` precomputes `heavyVerify` per task; `resolveTaskWeight` honors it and falls back to the default regex

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] `tests/planner/heavy-verify-patterns.test.mjs`: positive case per ecosystem, the negative cases above, a custom pattern via `buildPlan` config raising weight, and schema rejection of a non-array, an empty string, and an invalid regex

---

### Step 4: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Run Contract `testCommand` — exit 0

---

### Step 5: Documentation & Delivery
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
