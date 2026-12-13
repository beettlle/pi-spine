# SP-953: contract enforce File Scope — Status

**Current Step:** Not Started
**Status:** 🔵 Ready for Execution
**Last Updated:** 2026-12-12
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] enforceFileScope absent from validation and settings
- [ ] Verification does not fail on added files outside File Scope
- [ ] SP-951 unknown change-list handling present

---

### Step 1: Config option and enforcement
**Status:** ⬜ Not Started

- [ ] enforceFileScope accepts only warn or fail
- [ ] Settings expose the enum field
- [ ] Unset keeps current behavior; default is off
- [ ] warn records extras; fail fails the contract
- [ ] Modified existing files are not treated as newly added
- [ ] Deny-list and must-change checks still run
- [ ] Unknown change-list still fail-closes

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] npm run lint — exit 0
- [ ] npm run typecheck — exit 0
- [ ] Scoped config and enforcement tests run
- [ ] Contract testCommand — exit 0
- [ ] Failures fixed

---

### Step 3: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Must Update docs modified
- [ ] Check If Affected docs reviewed
- [ ] Discoveries logged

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
| 2026-12-12 | Task staged | PROMPT.md and STATUS.md created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
