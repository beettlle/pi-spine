# SP-955: init module split — Status

**Current Step:** Step 1
**Status:** 🟡 In Progress (Step 1: Extract modules)
**Last Updated:** 2026-12-18
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact recorded for runInit / cmdInit / PACKAGE_ROOT / TEMPLATE_PATHS
- [x] Export list and importers recorded

**Impact findings (repo indexed at main, 1 commit behind HEAD):**
- `runInit` upstream: 1 direct caller — `cmdInit` (same module). Risk LOW, epistemic exact.
- `cmdInit` upstream: graph UNKNOWN (unresolvable caller class); text search confirms caller `bin/spine.mjs:406` via `bin/spine-init.mjs` shim import.
- `PACKAGE_ROOT` upstream: graph AMBIGUOUS (17 same-named consts repo-wide); text search confirms 4 importers of this module's binding: `src/config/spine-preflight-lib.mjs`, `src/doctor/run-doctor-checks.mjs`, `src/cli/issue-draft.mjs`, `src/batch/reconcile-batch.mjs`.
- `TEMPLATE_PATHS` upstream: graph UNKNOWN; text search confirms 1 importer: `src/doctor/agent-template-drift.mjs` (also imports `AGENT_STUB_FILES`).
- Risk is LOW overall: all call sites resolve through the re-export shim, which keeps every import path unchanged.

**Export inventory (29 named exports, `writeFileIfAllowed` stays module-private):**
PACKAGE_ROOT, TEMPLATE_PATHS, DEFAULT_NEXT_TASK_ID, AGENT_STUB_FILES, DEFAULT_TASKS_ROOT, TASKPLANE_COMPAT_TASKS_ROOT, TASKPLANE_COMPAT_PRESET, LEGACY_TASKPLANE_PRESET_ALIASES, SPINE_INIT_BUILD_COMMAND, SPINE_INIT_TEST_COMMAND, SPINE_INIT_COVERAGE_COMMAND, SPINE_INIT_TESTING_COMMAND, SPINE_GITIGNORE_ENTRIES, getTemplatePaths, loadSpineConfigTemplate, loadRulesProfileTemplate, loadTasksContextTemplate, loadConstitutionTemplate, buildConstitutionMd, buildContextMd, normalizeTasksRoot, parseInitArgs, applySpineInitDefaults, applyTaskplaneCompatPreset, buildSpineConfig, ensureGitignoreEntries, runInitRulesDiscover, runInit, cmdInit

**Importers (17 files):** bin/spine-init.mjs, bin/spine-worker-runner.mjs, src/config/spine-preflight-lib.mjs, src/doctor/run-doctor-checks.mjs, src/doctor/agent-template-drift.mjs, src/cli/issue-draft.mjs, src/batch/resume.mjs, src/batch/resume-multi.mjs, src/batch/reconcile-batch.mjs, src/migrate/taskplane-config.mjs, src/batch/resume-common.mjs, src/batch/contract-stub-delivery.mjs, src/batch/contract-prelanded.mjs, tests/arch/ts-nocheck-guard.test.mjs, tests/cli/board-select.test.mjs, tests/init/worktree-setup-hook-template.test.mjs, tests/config/spine-init-gitignore.test.mjs

---

### Step 1: Extract modules
**Status:** 🟡 In Progress

- [ ] `src/init/args.mjs` created
- [ ] `src/init/templates.mjs` created
- [ ] `src/init/gitignore.mjs` created
- [ ] `src/init/scaffold.mjs` created
- [ ] `src/init/output.mjs` with pure `formatInitResult` created
- [ ] No `@ts-nocheck`; typecheck green

---

### Step 2: Compat shim
**Status:** ⬜ Not Started

- [ ] `spine-init-constants.mjs` is re-exports only
- [ ] `PACKAGE_ROOT` resolves correctly
- [ ] `tests/init/init-module-split.test.mjs` added

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Lint and typecheck green
- [ ] Contract testCommand exit 0
- [ ] Related tests covered or noted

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
