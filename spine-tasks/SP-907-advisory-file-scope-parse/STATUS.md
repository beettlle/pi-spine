# SP-907: Advisory File Scope — parse, size, rule match, salvage — Status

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

- [ ] Read File Scope handling in `parse-prompt.mjs`
- [ ] Read `task-packet-size.mjs` count checks
- [ ] Read `salvage.mjs` and `match-globs.mjs` File Scope use

---

### Step 1: Parse and size checks
**Status:** ⬜ Not Started

- [ ] `parsePrompt` `{ fileScopeMode }` option (default strict)
- [ ] Advisory: empty scope parses
- [ ] Advisory: size warning skipped

---

### Step 2: Rule matching and salvage
**Status:** ⬜ Not Started

- [ ] Coarse globs feed rule probes
- [ ] Salvage does not reject out-of-scope WIP in advisory

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] `tests/tasks/file-scope-advisory-parse.test.mjs` green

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
