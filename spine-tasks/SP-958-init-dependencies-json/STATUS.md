# SP-958: init scaffolds dependencies.json — Status

**Current Step:** Complete
**Status:** ✅ Done — awaiting engine review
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
**Status:** ✅ Complete

- [x] Greenfield shape test
- [x] `--force` preserves user file
- [x] Dry-run and custom tasks root tests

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
| Importing `emptyDependenciesFile` in `src/init/scaffold.mjs` pulled `src/tasks/packet/deps-file.mjs` into the `tsconfig.batch.json` program for the first time, surfacing two latent TS18046 errors (property access on `unknown`, landed with SP-956). | Fixed (out-of-scope edit, advisory mode): cast `raw` to `Record<string, unknown>` before accessing `.tasks`/`.edges`; behavior unchanged, `tests/tasks/deps-file.test.mjs` green. Not deny-listed. | `src/tasks/packet/deps-file.mjs` |
| `docs/adoption/bootstrap-checklist.md` not updated here — SP-966 owns onboarding docs per PROMPT Documentation Requirements. | Deferred to SP-966 | — |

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
