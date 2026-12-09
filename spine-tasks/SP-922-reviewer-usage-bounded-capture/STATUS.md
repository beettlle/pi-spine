# SP-922: Reviewer usage survives bounded JSONL capture — Status

**Current Step:** Step 4: Documentation & Delivery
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
**Status:** ✅ Complete

- [x] Drain wait before artifact_ready finish
- [x] Oversized NDJSON regression test

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] Contract `testCommand` passing
- [x] All failures fixed

---

### Step 4: Documentation & Delivery
**Status:** 🟡 In Progress

- [x] Discoveries logged
- [ ] `.DONE` created

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Usage was lost because the raw JSONL parser read only the shared bounded tail, and `artifact_ready` could finish before trailing stdout arrived. | Fixed with complete-line incremental totals and close-based early-honor completion; human tails remain bounded and partial records are ignored. | `src/batch/pi-json-usage.mjs`, `src/batch/review-spawn.mjs` |
| Existing operator-runbook reviewer metrics wording remains accurate, including optional usage and no invented costs. | Checked; no documentation update required. | `docs/adoption/operator-runbook.md` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-07 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-08 | Contract verification | Lint, typecheck, and 37 targeted tests passed; full coverage passed 3,599/3,599 tests at 91.57% lines. |

---

## Blockers

*None*

---

## Notes

Release v2.38.0 amend — Closes #423 (customer cost-tracking / metrics integrity). Distinct from #422.
