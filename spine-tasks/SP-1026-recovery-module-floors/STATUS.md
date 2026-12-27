# SP-1026: Recovery-module coverage floors — Status

**Current Step:** Not Started
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `findFileCoverageFailures` (upstream); record callers and risk
- [ ] Measure the six recovery-module rows; record numbers in STATUS
- [ ] Confirm `git ls-files coverage` is empty

---

### Step 1: Enforce recovery-module floors
**Status:** ⬜ Not Started

- [ ] Per-file floors exist for the recovery modules
- [ ] Existing 77% line gate and SP-1025 branch threshold still apply

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Unit tests report floor failures without running the full suite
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
