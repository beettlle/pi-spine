# SP-964: spine init --repair — Status

**Current Step:** Complete
**Status:** ✅ Done
**Last Updated:** 2026-12-18
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** M

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact recorded for runInit / parseInitArgs
- [x] `applyConfigDefaults` behavior recorded

---

### Step 1: Repair core
**Status:** ✅ Complete

- [x] `planConfigRepair` add-only merge
- [x] `runInitRepair` creates missing files, validates before write
- [x] Invalid existing config errors without writing

---

### Step 2: Wire flags and output
**Status:** ✅ Complete

- [x] `--repair` parsed; `--repair --force` rejected
- [x] Already-initialized error suggests `--repair`
- [x] Output lists added keys / created files / up to date
- [x] Help text updated

---

### Step 3: Tests
**Status:** ✅ Complete

- [x] Old-config upgrade keeps custom values
- [x] User-edited files byte-identical
- [x] Idempotent second run; dry-run; flag conflict

---

### Step 4: Testing & Verification
**Status:** ✅ Complete

- [x] Lint and typecheck green
- [x] Contract testCommand exit 0

---

### Step 5: Documentation & Delivery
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
| Step 0: GitNexus impact — `runInit` upstream: 1 direct caller `cmdInit` (src/init/output.mjs), 1 process affected, risk LOW. `parseInitArgs` upstream: `runInit` (d1) → `cmdInit` (d2), risk LOW. | recorded | src/init/scaffold.mjs, src/init/args.mjs |
| `AGENT_STUB_FILES` moved from scaffold.mjs to templates.mjs (advisory-scope edit outside the listed File Scope) with an explicit re-export from scaffold.mjs so the SP-955 shim surface and doctor keep resolving it; explicit re-export resolves the shim's star-export ambiguity. Verified green by tests/init/init-module-split.test.mjs + tests/doctor/*. | accepted (out-of-scope edit noted) | src/init/templates.mjs, src/init/scaffold.mjs |
| Fresh-init configs already carry the newer section keys (buildSpineConfig → applySpineInitDefaults → applyConfigDefaults), so repair right after plain init adds exactly `contract.legacyTaskIdPrefixes` — the key greenfield init deliberately deletes (#452). Runtime-identical: config load fills it from CONTRACT_DEFAULTS. Second repair run is a verified no-op (`upToDate`). | recorded | src/init/repair.mjs |
| `--tasks-root` is rejected with `--repair` (paths.tasksRoot from the existing config is authoritative) — beyond the PROMPT minimum, prevents a silently ignored flag. | accepted | src/init/args.mjs |
| Verification: Contract testCommand exit 0 (50 tests). Also ran tests/init/init-module-split.test.mjs, tests/doctor/*, tests/arch/import-cycles.test.mjs — exit 0. GitNexus detect-changes unavailable in this worktree (no .gitnexus/run.cjs; MCP index lacks this worktree path) — impact was run against the main-repo index instead. | recorded | — |
| SP-966 note: docs/QUICK-REFERENCE.md untouched (SP-966 owns it); `spine init --repair` CLI help + example line live in bin/spine.mjs. | recorded | bin/spine.mjs |
| Step 0: `applyConfigDefaults` (src/config/merge-defaults.mjs) mutates the config in place and returns the same reference; fills only missing/undefined keys from CONFIG_V2_SECTION_DEFAULTS (waves, review, handoff, metrics, contract, lanes extras, integrate, integrations, orchestrator); clones arrays/plain objects; never overwrites existing values. | recorded | src/config/merge-defaults.mjs |
| Design: repair template side = `applyConfigDefaults(stripTemplateOnlyKeys(loadSpineConfigTemplate()))` — NOT `applySpineInitDefaults` (that would rewrite testing/dashboard/gates values; repair must keep existing values). Fresh-project `--repair` delegation happens in `runInit` so repair.mjs stays a leaf (no scaffold↔repair import cycle). `AGENT_STUB_FILES` moves to templates.mjs with an explicit re-export from scaffold.mjs (shim/doctor compat kept; explicit re-export resolves the shim's star-export ambiguity). | recorded | src/init/repair.mjs (new) |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-20 | Step 0 preflight | Impact (runInit/parseInitArgs: LOW) + applyConfigDefaults findings recorded |
| 2026-12-20 | Step 1 repair core | src/init/repair.mjs (planConfigRepair + runInitRepair) |
| 2026-12-20 | Step 2 flags/output | --repair parsed, conflict rejected, formatter + help updated |
| 2026-12-20 | Step 3 tests | tests/init/init-repair.test.mjs (13) + init-output.test.mjs (+3) |
| 2026-12-20 | Step 4 verification | lint 0, typecheck 0, Contract testCommand exit 0 |
| 2026-12-20 | Step 5 delivery | Discoveries logged, .DONE created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
