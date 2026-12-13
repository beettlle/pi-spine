# SP-951: contract change-list unknown — Status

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

- [ ] Failed git diff still maps to empty uncommitted file list
- [ ] #309 must-not-change fail-closed checks confirmed
- [ ] CheckResult helpers and gate.check_unknown confirmed

---

### Step 1: Type the failed change list
**Status:** ⬜ Not Started

- [ ] Failed or timed-out change-list probe is CheckResult unknown
- [ ] File Scope checks cannot pass on that unknown list
- [ ] Existing #309 fail-closed tests remain green
- [ ] check.unknown journaled when batch context exists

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

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
