# SP-908: Advisory overlap warning and single-lane multi-task — Status

**Current Step:** Not Started
**Status:** 🔵 Ready for Execution
**Last Updated:** 2026-12-04
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** M

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] Read overlap loop in `analyze/index.mjs`
- [ ] Read `canStartMultiTaskBatch`
- [ ] Read `engine.mjs` call site
- [ ] List test hits for overlap and multi-task codes

---

### Step 1: Analyzer warning downgrade
**Status:** ⬜ Not Started

- [ ] `fileScopeMode` option; advisory → warning

---

### Step 2: Single-lane multi-task start
**Status:** ⬜ Not Started

- [ ] `canStartMultiTaskBatch` advisory single-lane ok
- [ ] `engine.mjs` passes mode

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] `tests/batch/file-scope-advisory-multitask.test.mjs` green

---

### Step 4: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Lint, Contract `testCommand`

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
| 2026-12-04 | Task staged | PROMPT.md and STATUS.md created |

---

## Blockers

*None*

---

## Notes

Release v2.37.0 — Partial #399.
