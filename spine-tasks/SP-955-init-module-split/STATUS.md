# SP-955: init module split — Status

**Current Step:** Complete
**Status:** ✅ Done — all steps complete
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
**Status:** ✅ Complete

- [x] `src/init/args.mjs` created
- [x] `src/init/templates.mjs` created
- [x] `src/init/gitignore.mjs` created
- [x] `src/init/scaffold.mjs` created
- [x] `src/init/output.mjs` with pure `formatInitResult` created
- [x] No `@ts-nocheck`; typecheck green

---

### Step 2: Compat shim
**Status:** ✅ Complete

- [x] `spine-init-constants.mjs` is re-exports only
- [x] `PACKAGE_ROOT` resolves correctly
- [x] `tests/init/init-module-split.test.mjs` added

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] Lint and typecheck green
- [x] Contract testCommand exit 0
- [x] Related tests covered or noted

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
| Removing `@ts-nocheck` from the shim required pruning its entry in `NOCHECK_ALLOWLIST` (guard's stale-entry test would fail) | Out-of-scope edit under advisory file scope — required by Contract testCommand guard; hygiene tests stay green (found == allowlist.size) | `tests/arch/ts-nocheck-guard.test.mjs` |
| Pre-existing lane failure: `startBatch refuses with skipPreflight when spine state is corrupt (quarantine message)` fails on baseline too (verified via `git stash`) | Not caused by this task; runs at post-integrate release:check | `tests/batch/batch-state-handoff.test.mjs` |
| Non-Contract test files referencing `runInit`/the shim verified green locally: board-select, config-defaults-v2, spine-config-testing, worker-context; `helpers/git-fixture.mjs` exercised transitively | Noted for post-integrate release:check per Step 3 | `tests/cli/`, `tests/config/`, `tests/batch/lifecycle.test.mjs` |
| `docs/PRD-v2.7.0-operator-ux-evidence-handoff.md` mentions the module only as the `SPINE_GITIGNORE_ENTRIES` source (historical component map); `docs/design/` has no hits | No docs change — Documentation Requirements say None / design-docs-only | `docs/` |
| Strict checkJs findings when typing the moved code: `structuredClone(any)` infers `unknown` (needed `@type {any}` on config), `copyFlutterWorktreeSetupHookTemplate` returns a non-discriminated union (needed a typed cast), `catch (err)` is `unknown` | Handled with explicit JSDoc; behavior unchanged | `src/init/scaffold.mjs` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-20 | Step 0 complete | GitNexus impact + export/importer inventory recorded; commit f929191d |
| 2026-12-20 | Step 1 complete | src/init/{args,templates,gitignore,scaffold,output}.mjs extracted, typed, no @ts-nocheck; commit 3555ef23 |
| 2026-12-20 | Step 2 complete | Shim is re-exports only; split guard tests added; ts-nocheck allowlist pruned; commit 78aacf15 |
| 2026-12-20 | Step 3 complete | lint exit 0, typecheck exit 0, Contract testCommand exit 0 (foreground); commit 95a5a810 |
| 2026-12-20 | Step 4 complete | Contract re-verified on committed state (exit 0); .DONE created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
