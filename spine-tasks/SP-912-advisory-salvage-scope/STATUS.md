# SP-912: Advisory salvage — bounded WIP auto-commit — Status

**Current Step:** Not Started
**Status:** 🔵 Ready for Execution
**Last Updated:** 2026-12-04
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight (required before any edit)
**Status:** ⬜ Not Started

- [ ] Read salvage functions
- [ ] Record `resolveScopedDirtyPaths` result for empty list in Discoveries
- [ ] Read existing salvage tests

---

### Step 1: Bounded advisory auto-commit
**Status:** ⬜ Not Started

- [ ] `resolveSalvageConfig` carries `fileScopeMode`
- [ ] Advisory + empty scope → `advisory_scope_unbounded`, no staging

---

### Step 2: Advisory inspection with empty scope
**Status:** ⬜ Not Started

- [ ] Dirty paths reported; `review_unbounded_wip` recommended

---

### Step 3: Journal and evidence
**Status:** ⬜ Not Started

- [ ] Refusal through existing `lane.salvage_commit` event

---

### Step 4: Tests
**Status:** ⬜ Not Started

- [ ] `tests/batch/file-scope-advisory-salvage.test.mjs` green
- [ ] Existing salvage tests green

---

### Step 5: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Lint, Contract `testCommand`

---

### Step 6: Documentation & Delivery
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
| 2026-12-04 | Task staged | PROMPT.md and STATUS.md created; Review Level raised 1 → 2 on plan review |

---

## Blockers

*None*

---

## Notes

Release v2.37.0 — Partial #399. Level 2 requires cross-model reviewer support (#150); verify the environment before Phase 4.
