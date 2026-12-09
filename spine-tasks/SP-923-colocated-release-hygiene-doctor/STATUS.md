# SP-923: Status

**Current Step:** 2
**Status:** 🔄 In Progress
**Last Updated:** 2026-12-09
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Read #389 remaining AC and SP-911 docs section (read-only)
- [x] Find how other advisory doctor checks register in `run-doctor-checks.mjs`
- [x] Decide detection: tracked paths + missing root-anchored `export-ignore` (warn, never fail)

---

### Step 1: Doctor advisory
**Status:** ✅ Complete

- [x] Implement `buildColocatedReleaseHygieneDoctorCheck` returning `ok: true` with `warning: true` when tracked spine surfaces lack matching `export-ignore`
- [x] Include `suggestedCommand` or detail with sample `.gitattributes` lines and checklist link
- [x] Register in `run-doctor-checks.mjs`; skip when no colocated spine surfaces are tracked
- [x] Add unit tests for warn / no-warn cases

---

### Step 2: Testing & Verification
**Status:** 🔄 In Progress

- [x] Run lint: `npm run lint`
- [x] Run typecheck: `npm run typecheck`
- [x] Run Contract `testCommand` and confirm exit 0
- [x] Fix all failures

---

### Step 3: Documentation & Delivery
**Status:** ⏳ Pending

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
| 2026-12-09 | Task staged | PROMPT.md and STATUS.md created |

---

## Blockers

*None*

---

## Notes

Release v2.39.0.
