# SP-958: init scaffolds dependencies.json — Status

**Current Step:** Step 2
**Status:** 🟡 In Progress — Step 2
**Last Updated:** 2026-12-18
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Init creates no dependencies.json on main (confirmed — `runInit` action list: config, rules profile, agent stubs, tasks root dir, CONTEXT.md, constitution, gitignore, worktree hook, rules manifest)
- [x] SP-955 and SP-956 landed (`src/init/scaffold.mjs` and `src/tasks/packet/deps-file.mjs` exist; `emptyDependenciesFile()` exported)

---

### Step 1: Scaffold the file
**Status:** ✅ Complete

- [x] Init writes v1 file when absent
- [x] Existing file skipped even with `--force`
- [x] Dry-run lists without writing
- [x] Uses `emptyDependenciesFile()`

---

### Step 2: Tests
**Status:** 🟡 In Progress

- [ ] Greenfield shape test
- [ ] `--force` preserves user file
- [ ] Dry-run and custom tasks root tests

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Lint and typecheck green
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
