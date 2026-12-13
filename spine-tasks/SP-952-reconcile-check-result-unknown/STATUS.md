# SP-952: reconcile CheckResult unknown — Status

**Current Step:** Step 1
**Status:** 🟡 In Progress — Step 1 Surface unknown vs definitive no
**Last Updated:** 2026-12-12
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Fatal probe failures still return conservative false/[] after gitInspectionError
- [x] Diagnosis already returns git_unavailable when gitInspectionError is set
- [x] Exit 1/128 remains a definitive git no

---

### Step 1: Surface unknown vs definitive no
**Status:** ⬜ Not Started

- [ ] Fatal helper failures produce CheckResult unknown
- [ ] Definitive git no is not unknown
- [ ] Diagnosis still fail-closes to git_unavailable
- [ ] check.unknown journaled when batch context exists

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] npm run lint — exit 0
- [ ] npm run typecheck — exit 0
- [ ] Scoped reconcile tests run
- [ ] New fatal-probe tests assert unknown
- [ ] Contract testCommand — exit 0
- [ ] Failures fixed

---

### Step 3: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Journal event name and helper API recorded in Discoveries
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
