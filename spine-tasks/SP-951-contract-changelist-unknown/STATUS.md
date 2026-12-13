# SP-951: contract change-list unknown — Status

**Current Step:** Step 2
**Status:** 🔵 In Progress — Step 2
**Last Updated:** 2026-12-13
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Failed git diff still maps to empty uncommitted file list
- [x] #309 must-not-change fail-closed checks confirmed
- [x] CheckResult helpers and gate.check_unknown confirmed

---

### Step 1: Type the failed change list
**Status:** ✅ Complete

- [x] Failed or timed-out change-list probe is CheckResult unknown
- [x] File Scope checks cannot pass on that unknown list
- [x] Existing #309 fail-closed tests remain green
- [x] check.unknown journaled when batch context exists

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] npm run lint — exit 0
- [ ] npm run typecheck — exit 0
- [ ] Scoped contract tests run
- [ ] New failing-diff tests assert unknown
- [ ] Contract testCommand — exit 0
- [ ] Failures fixed

---

### Step 3: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Journal event name recorded in Discoveries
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
| 2026-12-13 | Step 0 preflight | Confirmed: failed diff maps [] (exitCode ternary in contract-exec.mjs); #309 fail-closed gate + 3 tests green; check-result.mjs helpers + gate.check_unknown (gate-auto-approve-checks.mjs:93) exist |
| 2026-12-13 | Step 1 complete | probeChangeList types probes (pass carries files / unknown carries git error, #309 copy verbatim); must-change unmatched fails closed unknown-typed (#361); check.unknown journaled {check: contract_change_list, site: uncommitted|committed, error} when projectRoot+batchId present; 18/18 #309 tests + 5 new #361 tests green |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
