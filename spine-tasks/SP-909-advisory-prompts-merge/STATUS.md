# SP-909: Advisory File Scope — worker and reviewer prompts, merge guidance — Status

**Current Step:** Step 2 — Agent templates and merge guidance
**Status:** 🟡 In Execution
**Last Updated:** 2026-12-05
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Read worker and reviewer context assembly
- [x] Read FR-WORK-06 and reviewer scope text
- [x] Read `MergeConflict` messages
- [x] Note template drift test hits

---

### Step 1: Mode-aware worker and reviewer context
**Status:** ✅ Complete

- [x] Worker advisory block
- [x] Reviewer advisory note

---

### Step 2: Agent templates and merge guidance
**Status:** ✅ Complete

- [x] `templates/agents/worker.md` advisory branch
- [x] `templates/agents/reviewer.md` advisory branch
- [x] `merge.mjs` advisory guidance; real conflicts fail closed

---

### Step 3: Tests
**Status:** ✅ Complete

- [x] `tests/config/file-scope-mode-prompts.test.mjs` green (9 tests pass; worker/reviewer/lane-merge suites stay green)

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
| 2026-12-04 | Task staged | PROMPT.md and STATUS.md created (narrowed on second pass; skill docs moved to SP-914) |

---

## Blockers

*None*

---

## Notes

Release v2.37.0 — Partial #399.
