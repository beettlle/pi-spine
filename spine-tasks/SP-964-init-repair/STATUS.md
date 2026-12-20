# SP-964: spine init --repair — Status

**Current Step:** 1
**Status:** 🟡 In Execution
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
**Status:** ⬜ Not Started

- [ ] `planConfigRepair` add-only merge
- [ ] `runInitRepair` creates missing files, validates before write
- [ ] Invalid existing config errors without writing

---

### Step 2: Wire flags and output
**Status:** ⬜ Not Started

- [ ] `--repair` parsed; `--repair --force` rejected
- [ ] Already-initialized error suggests `--repair`
- [ ] Output lists added keys / created files / up to date
- [ ] Help text updated

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] Old-config upgrade keeps custom values
- [ ] User-edited files byte-identical
- [ ] Idempotent second run; dry-run; flag conflict

---

### Step 4: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Lint and typecheck green
- [ ] Contract testCommand exit 0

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
| Step 0: GitNexus impact — `runInit` upstream: 1 direct caller `cmdInit` (src/init/output.mjs), 1 process affected, risk LOW. `parseInitArgs` upstream: `runInit` (d1) → `cmdInit` (d2), risk LOW. | recorded | src/init/scaffold.mjs, src/init/args.mjs |
| Step 0: `applyConfigDefaults` (src/config/merge-defaults.mjs) mutates the config in place and returns the same reference; fills only missing/undefined keys from CONFIG_V2_SECTION_DEFAULTS (waves, review, handoff, metrics, contract, lanes extras, integrate, integrations, orchestrator); clones arrays/plain objects; never overwrites existing values. | recorded | src/config/merge-defaults.mjs |
| Design: repair template side = `applyConfigDefaults(stripTemplateOnlyKeys(loadSpineConfigTemplate()))` — NOT `applySpineInitDefaults` (that would rewrite testing/dashboard/gates values; repair must keep existing values). Fresh-project `--repair` delegation happens in `runInit` so repair.mjs stays a leaf (no scaffold↔repair import cycle). `AGENT_STUB_FILES` moves to templates.mjs with an explicit re-export from scaffold.mjs (shim/doctor compat kept; explicit re-export resolves the shim's star-export ambiguity). | recorded | src/init/repair.mjs (new) |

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
