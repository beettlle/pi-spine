# SP-956: deps-file module — Status

**Current Step:** Complete
**Status:** ✅ Done (awaiting engine review)
**Last Updated:** 2026-12-18
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact recorded for loadDependenciesJson
- [x] PROMPT dependency parser to reuse identified

---

### Step 1: Module
**Status:** ✅ Complete

- [x] Four exports added with JSDoc types
- [x] Edges → v1 conversion sorted and deduped
- [x] Missing keys filled from PROMPT; unknown IDs dropped and reported
- [x] No invented edges, no disk writes, no `@ts-nocheck`

---

### Step 2: Tests
**Status:** ✅ Complete

- [x] Shape and repair cases covered
- [x] Repaired output matches `checkDependenciesJson` rules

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
| GitNexus impact on `loadDependenciesJson` (upstream): risk LOW, epistemic exact; direct callers `collectSharedScopeSatisfiedDeps`, `buildDepsReport`, `buildPlan`, `analyzeTasksScope` (7 processes affected, all read-only consumers of the `{version, tasks}` shape) | Preflight recorded; new module is leaf-only, repair preserves the `{version, tasks}` read shape so no consumer changes are needed | Step 0 |
| Parser to reuse: `parsePromptDependencies` from `src/tasks/packet/parse-prompt.mjs` (handles `- **None**`, bullets, `**Requires:**`; any `**None**` in the section yields `[]`) | Reused for PROMPT fills via `dependenciesSection`; callers may also pass pre-parsed `dependencies` | Step 0 |
| v1 repair preserves existing entries and extra top-level fields (`generatedAt`, `source`) verbatim — JSON wins over PROMPT (FR-TASK-05), which makes an already-valid file an exact no-op with empty `changes` | Documented in module JSDoc | Step 1 |
| `compareTaskIds` orders prefix-first (`SP-… < TP-…`), then numerically (`SP-999 < SP-1000`) — used for deterministic key and dep-array ordering | Covered by dedicated test | Step 2 |
| Uniform safety rule: dep values/edge endpoints that do not match `TASK_ID_RE` or have no discovered folder are dropped AND reported in `changes` (`dropped-dependency` / `dropped-edge` / `dropped-task` with `reason`) — drops are never silent, satisfying the "never invent or lose valid edges" risk constraint | Documented in module JSDoc | Step 1 |
| Invalid shapes are rebuilt from discovered tasks' PROMPT deps only (no recoverable edges → none invented) and reported as `invalid-shape`, so repair "always yields a valid v1 file" | Documented in module JSDoc; covered by test | Step 1 |
| tsconfig main checks only `extensions/**/*.ts`; `tsconfig.batch.json` has a fixed include list — new `.mjs` files are not type-checked, JSDoc types written soundly regardless | Note | Step 3 |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-18 | Split | Narrowed to pure module; CLI moved to SP-967 |
| 2026-12-20 | Step 0 complete | Impact + parser identified (fc915967 parent work) |
| 2026-12-20 | Step 1 complete | `deps-file.mjs` module committed (fc915967) |
| 2026-12-20 | Step 2 complete | 12 scoped tests green (5f5302e9) |
| 2026-12-20 | Step 3 complete | lint clean, typecheck clean, Contract testCommand exit 0 |
| 2026-12-20 | Step 4 complete | Discoveries logged; `.DONE` created; GitNexus detect-changes clean |

---

## Blockers

*None*

---

## Notes

Verification evidence (Step 3, run in foreground): `npm run lint` → clean (`eslint --max-warnings 0`); `npm run typecheck` → both tsc projects clean; Contract `testCommand` → 12/12 tests pass, exit 0. GitNexus: impact LOW (exact), detect-changes "No changes detected" after lane commits.
