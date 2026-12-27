# SP-1010: Replace SPINE_TEST production hooks with injection — Status

**Current Step:** Not Started
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-27
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** M

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `gitPorcelain` (upstream); record MEDIUM risk and 8 direct callers in STATUS
- [ ] `rg -n 'SPINE_TEST_' src bin tests` and record the three production hooks plus the four affected tests
- [ ] `wc -l src/batch/engine-lanes.mjs src/batch/reconcile-classify.mjs`

---

### Step 1: Inject seams and drop env hooks
**Status:** ⬜ Not Started

- [ ] No `SPINE_TEST_` references remain in `src/` or `bin/`
- [ ] The four affected tests pass using injected dependencies
- [ ] Arch guard fails if a `SPINE_TEST_` string is reintroduced under `src/` or `bin/`

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/engine-lanes.mjs` and `src/batch/reconcile-classify.mjs` stay ≤ 500 lines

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
