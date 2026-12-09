# SP-922: Reviewer usage survives bounded JSONL capture — Status

**Current Step:** Step 2: artifact_ready drain + regression test
**Status:** 🟡 In Progress
**Last Updated:** 2026-12-07
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Required files and paths exist
- [x] Shared capture budget / finish() usage path confirmed

---

### Step 1: Incremental (or separate-budget) usage capture
**Status:** ✅ Complete

- [x] Usage survives human-tail truncation
- [x] No invented usage when pi reported none

---

### Step 2: artifact_ready drain + regression test
**Status:** 🟡 In Progress

- [ ] Drain wait before artifact_ready finish
- [ ] Oversized NDJSON regression test

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Contract `testCommand` passing
- [ ] All failures fixed

---

### Step 4: Documentation & Delivery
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
| 2026-12-07 | Task staged | PROMPT.md and STATUS.md created |

---

## Blockers

*None*

---

## Notes

Release v2.38.0 amend — Closes #423 (customer cost-tracking / metrics integrity). Distinct from #422.
