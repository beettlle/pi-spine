# SP-1014: Branch coverage threshold and recovery-module floors — Status

**Current Step:** Not Started
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** M

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `parseAggregateLineCoverage` (upstream); record callers and risk
- [ ] Measure current aggregate branch coverage and the six recovery-module rows; record numbers in STATUS
- [ ] Confirm `git ls-files coverage` is empty

---

### Step 1: Enforce branch and file floors
**Status:** ⬜ Not Started

- [ ] `coverage:check` fails when aggregate branch coverage is below the threshold
- [ ] Per-file floors exist for the recovery modules
- [ ] Existing 77% line gate still applies

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Unit tests parse branch columns and report floor failures without running the full suite
- [ ] Run Contract `testCommand` — exit 0
- [ ] `git ls-files coverage` returns nothing

---

### Step 3: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
