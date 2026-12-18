# SP-957: spine rules install — Status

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

- [ ] Non-portable links in the three rules recorded in Discoveries
- [ ] SP-954 landed confirmed

---

### Step 1: Package templates
**Status:** ⬜ Not Started

- [ ] Three rules copied to `templates/cursor-rules/`
- [ ] `install.mjs` with `PACKAGED_CURSOR_RULES` and `installCursorRules`

---

### Step 2: CLI
**Status:** ⬜ Not Started

- [ ] `spine rules install` wired and refreshes manifest
- [ ] Help updated

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] Install create/skip/force/dry-run tests
- [ ] Repo-vs-template parity test

---

### Step 4: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Lint and typecheck green
- [ ] Contract testCommand exit 0

---

### Step 5: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] `cursor-rules-discovery.md` updated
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
| 2026-12-18 | Split | Narrowed to packaging + install; drift advisory moved to SP-968 |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
