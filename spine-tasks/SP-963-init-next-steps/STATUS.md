# SP-963: init next-steps output — Status

**Current Step:** Done
**Status:** ✅ Complete
**Last Updated:** 2026-12-18
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] `formatInitResult` and result shape confirmed

---

### Step 1: Next-steps block
**Status:** ✅ Complete

- [x] Hints and numbered steps appended
- [x] `git add` paths derived from actions
- [x] `cmdInit` passes `cursorDir`
- [x] Skip-only run prints "nothing to commit"

---

### Step 2: Tests
**Status:** ✅ Complete

- [x] `tests/init/init-output.test.mjs` cases
- [x] Split snapshot test updated

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] Lint and typecheck green
- [x] Contract testCommand exit 0

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged
- [x] `.DONE` created

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| `runInit` result has no `hints` field yet (SP-962 not landed); formatter reads it defensively via optional cast, absence covered by test | Accepted — forward-compatible | `src/init/output.mjs` `formatHints` |
| Commit paths: `.spine/**` and `<tasksRoot>/**` collapse to their top dir, all other paths verbatim — reproduces the Mission's `git add .spine spine-tasks docs/constitution.md .gitignore` | Accepted | `src/init/output.mjs` `collectCommitPaths` |
| Old tail `Next: spine doctor` replaced by numbered block; `formatInitResult(result)` without options stays valid (no rules-install step) so existing callers are unaffected | Accepted | `tests/init/init-module-split.test.mjs` snapshot |
| Split-test sample fixture extended with `spine-tasks/` create actions to exercise tasksRoot collapsing in the snapshot | Accepted | `tests/init/init-module-split.test.mjs` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-20 | Steps 1–3 complete | Next-steps block + tests; lint, typecheck, Contract testCommand exit 0; commit 1012f60d |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
