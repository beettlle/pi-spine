# SP-908: Advisory overlap severity in the analyzer — Status

**Current Step:** Step 1
**Status:** 🟡 In Execution
**Last Updated:** 2026-12-04
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Read overlap collector and `analyzeTasksScope`
- [x] Reuse existing `src/tasks` config loader
- [x] List `parallel_file_scope_overlap` test hits

---

### Step 1: Mode-aware severity
**Status:** 🟡 In Progress

- [ ] Advisory → warning; strict unchanged

---

### Step 2: Tests
**Status:** ⬜ Not Started

- [ ] `tests/tasks/file-scope-advisory-overlap.test.mjs` green

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Lint, Contract `testCommand`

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
| 2026-12-04 | Task staged | PROMPT.md and STATUS.md created (split from prior SP-908) |
| 2026-12-04 | Step 0 preflight | `collectParallelFileScopeOverlapFindings` (analyze/index.mjs:75) only caller `analyzeTasksScope` (:418); its only external caller `bin/spine-tasks.mjs:347` (untouched). GitNexus impact: LOW. `analyzeTasksScope` already loads config via `loadSpineConfig(projectRoot)` — reusing that; `resolveFileScopeMode(config)` from SP-906. Test hits for `parallel_file_scope_overlap`: `tests/tasks/analyze-cli.test.mjs` only. `initGitRepo` runs `spine init` so fixtures have `.spine/spine-config.json` to flip to advisory. |

---

## Blockers

*None*

---

## Notes

Release v2.37.0 — Partial #399.
