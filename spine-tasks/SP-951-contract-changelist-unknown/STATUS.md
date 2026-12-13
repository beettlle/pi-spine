# SP-951: contract change-list unknown — Status

**Current Step:** Complete
**Status:** ✅ Complete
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
**Status:** ✅ Complete

- [x] npm run lint — exit 0
- [x] npm run typecheck — exit 0
- [x] Scoped contract tests run
- [x] New failing-diff tests assert unknown
- [x] Contract testCommand — exit 0
- [x] Failures fixed

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Journal event name recorded in Discoveries
- [x] Check If Affected docs reviewed (operator-runbook deferred to SP-949 per PROMPT; no contradictions — #309 wording stays accurate)
- [x] Discoveries logged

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
| 2026-12-13 | Step 2 verified | lint exit 0; typecheck exit 0 (fixed TS1016/TS2345/TS8032 in probe helpers); rg scoped hits both test files, both run in Contract command; Contract testCommand exit 0 (24 tests); detect-changes: 1 file/1 symbol/0 processes, risk LOW |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
