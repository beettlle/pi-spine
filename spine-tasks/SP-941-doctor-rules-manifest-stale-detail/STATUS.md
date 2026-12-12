# SP-941: doctor stale rules-manifest detail — Status

**Current Step:** Step 2 — Testing & Verification
**Status:** 🟡 In Progress (Step 2)
**Last Updated:** 2026-12-11
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Count-preserving stale case reproduced
- [x] Current count-only detail confirmed

---

### Step 1: Name the drift
**Status:** ✅ Complete

- [x] Stale detail names drifted relPath/field
- [x] Warning code and suggested command unchanged
- [x] Unit test added

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] lint
- [ ] typecheck
- [ ] `rg -l` hits for the old stale-count detail string covered or recorded
- [ ] Contract testCommand
- [ ] Failures fixed

---

### Step 3: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged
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
| 2026-12-11 | Task staged | PROMPT.md and STATUS.md created |

---

## Blockers

*None*

---

## Notes

Impact (authoring): `buildRulesManifestDoctorCheck` upstream risk LOW; direct caller `runDoctorChecks`.
