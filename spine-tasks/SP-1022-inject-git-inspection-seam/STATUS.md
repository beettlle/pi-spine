# SP-1022: Inject git inspection failure seam — Status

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

- [ ] GitNexus impact on `inspectGitState` (upstream); record callers and risk in STATUS
- [ ] `rg -n 'SPINE_TEST_GIT_INSPECTION_THROW' src tests`
- [ ] `wc -l src/batch/reconcile-classify.mjs`

---

### Step 1: Inject inspection seam
**Status:** ⬜ Not Started

- [ ] No `SPINE_TEST_GIT_INSPECTION_THROW` references remain in `src/`
- [ ] The two affected tests pass using injected dependencies

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/reconcile-classify.mjs` stays ≤ 500 lines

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
