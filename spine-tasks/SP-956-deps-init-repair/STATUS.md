# SP-956: spine deps init and repair — Status

**Current Step:** Not Started
**Status:** 🔵 Ready for Execution
**Last Updated:** 2026-12-18
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** M

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact recorded for loadDependenciesJson / runSpineDeps
- [ ] Current `spine deps` argv handling confirmed

---

### Step 1: Pure deps-file module
**Status:** ⬜ Not Started

- [ ] `deps-file.mjs` exports schema version, empty file, shape detection, repair
- [ ] Edges → v1 conversion sorted and deduped
- [ ] Missing keys filled from PROMPT; unknown IDs dropped and reported
- [ ] No invented edges

---

### Step 2: CLI subcommands
**Status:** ⬜ Not Started

- [ ] `spine deps init` creates or refuses
- [ ] `spine deps repair` previews; `--write` writes; `--json` supported
- [ ] Existing report unchanged; help text updated

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] `tests/tasks/deps-file.test.mjs` cases added
- [ ] `tests/cli/spine-deps.test.mjs` init/repair cases added

---

### Step 4: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Lint and typecheck green
- [ ] Contract testCommand exit 0

---

### Step 5: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] QUICK-REFERENCE updated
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
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
