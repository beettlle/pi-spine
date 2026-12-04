# SP-913: Advisory single-lane multi-task batch start — Status

**Current Step:** Not Started
**Status:** 🔵 Ready for Execution
**Last Updated:** 2026-12-04
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] Read `canStartMultiTaskBatch`
- [ ] Read `engine.mjs` call site
- [ ] List test hits

---

### Step 1: Mode-aware gate
**Status:** ⬜ Not Started

- [ ] Advisory single-wave → ok; multi-wave still rejected

---

### Step 2: Engine call site
**Status:** ⬜ Not Started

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
| 2026-12-04 | Task staged | PROMPT.md and STATUS.md created (split from prior SP-908) |

---

## Blockers

*None*

---

## Notes

Release v2.37.0 — Partial #399.
