# SP-964: spine init --repair — Status

**Current Step:** Not Started
**Status:** 🔵 Ready for Execution
**Last Updated:** 2026-12-18
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** M

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact recorded for runInit / parseInitArgs
- [ ] `applyConfigDefaults` behavior recorded

---

### Step 1: Repair core
**Status:** ⬜ Not Started

- [ ] `planConfigRepair` add-only merge
- [ ] `runInitRepair` creates missing files, validates before write
- [ ] Invalid existing config errors without writing

---

### Step 2: Wire flags and output
**Status:** ⬜ Not Started

- [ ] `--repair` parsed; `--repair --force` rejected
- [ ] Already-initialized error suggests `--repair`
- [ ] Output lists added keys / created files / up to date
- [ ] Help text updated

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] Old-config upgrade keeps custom values
- [ ] User-edited files byte-identical
- [ ] Idempotent second run; dry-run; flag conflict

---

### Step 4: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Lint and typecheck green
- [ ] Contract testCommand exit 0

---

### Step 5: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged
- [ ] `.DONE` created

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
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
