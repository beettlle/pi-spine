# SP-984: `**Blocked Until Closed:**` packet header — Status

**Current Step:** Step 0
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-24
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `parsePrompt` and the prompt validator (upstream); record risk in STATUS

---

### Step 1: Parse and validate
**Status:** ⬜ Not Started

- [ ] `blockedUntilClosed` parsed as specified (bare, prefixed, `provider:#N`, duplicates, absent)
- [ ] Malformed refs produce one validation error each

---

### Step 2: Plan input and tests
**Status:** ⬜ Not Started

- [ ] `tasksById[id].blockedUntilClosed` populated in `buildPlan`; plan output otherwise unchanged
- [ ] `tests/tasks/blocked-until-closed.test.mjs` covers each syntax form, malformed refs (`#0`, `#abc`, `GitLab:1`, `foo`), duplicates, absent header, and the `tasksById` copy

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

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
