# SP-961: release notes and repo hygiene — Status

**Current Step:** Not Started
**Status:** 🔵 Ready for Execution
**Last Updated:** 2026-12-18
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] v2.42.0 release body confirmed empty
- [ ] `test.txt` tracked and unreferenced

---

### Step 1: Notes generator
**Status:** ⬜ Not Started

- [ ] Pure `buildReleaseNotes` + git CLI (argv, no shell)
- [ ] Grouping and task-ID collapse
- [ ] Markdown output; missing tag errors

---

### Step 2: Wire workflow + hygiene
**Status:** ⬜ Not Started

- [ ] `release.yml` uses `--notes-file`
- [ ] `test.txt` removed
- [ ] `npm-publish.md` updated
- [ ] Lint covers new script

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `tests/release-notes.test.mjs` cases
- [ ] Lint green
- [ ] Contract testCommand exit 0

---

### Step 4: Documentation & Delivery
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
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
