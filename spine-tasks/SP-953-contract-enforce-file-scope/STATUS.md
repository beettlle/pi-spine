# SP-953: contract enforce File Scope — Status

**Current Step:** Step 1
**Status:** 🟡 In Progress (Step 1)
**Last Updated:** 2026-12-12
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] enforceFileScope absent from validation and settings (`rg enforceFileScope src/ tests/ bin/ docs/ .spine/` → no matches)
- [x] Verification does not fail on added files outside File Scope (code evidence: `verifyContract` in src/batch/contract-exec.mjs checks only testCommand/reviewCommand/mustChange/mustNotChange/coverage/artifacts — no added-path allow-list)
- [x] SP-951 unknown change-list handling present (`unknownProbeSites` + `check.unknown` journal + `unknownCheckResult` tri-state in contract-exec.mjs)

---

### Step 1: Config option and enforcement
**Status:** 🟡 In Progress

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
