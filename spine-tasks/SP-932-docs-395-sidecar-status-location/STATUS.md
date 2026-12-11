# SP-932: docs #395 Partial sidecar STATUS location — Status

**Current Step:** Complete
**Status:** ✅ Done — Ready for Review
**Last Updated:** 2026-12-11
**Review Level:** 0
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Confirm sidecar init still unshipped (#392 OPEN; `rg dataRoot src/ bin/` → 0 hits; init `--tasks-root` relative-only)
- [x] Locate runbook paths section (no existing paths/sidecar section → new §1.2 after Cursor rules; checklist note at L20-25 lacks runbook pointer)

---

### Step 1: Sidecar STATUS and override docs
**Status:** ✅ Complete

- [x] Document XDG STATUS/packet location (runbook new §1.2: `~/.local/share/spine/<projectId>/`, packets+STATUS+runtime state, #389 contrast)
- [x] Document absolute path overrides (shipped-today/planned table: tasksRoot abs ✅, env ✅, init flag relative-only ⚠️, dataRoot ❌ planned)
- [x] Keep init-not-shipped honesty (blockquote: `spine init --mode sidecar` does not exist; links #390/#392/#393/#389)
- [x] One-line checklist cross-link added (was missing → new paragraph after "Not shipped yet" note)

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Scoped rg / note no hits → `rg -l 'sidecar|tasksRoot|STATUS' tests/` hits are engine tests (init/settings/doctor), not doc-content assertions; ran the two referencing changed files (`adoption-doc-merge`, `colocated-release-hygiene`) → 10 pass / 0 fail
- [x] Contract testCommand passes (`true` → exit 0)

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged
- [x] Create .DONE

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| `paths.dataRoot` absent from shipped `src/`+`bin/` (0 rg hits) → documented as planned-only under #392, table marked ❌ not in schema | Documented honestly as planned | runbook §1.2 override table |
| `spine init --tasks-root` rejects absolute today (`normalizeTasksRoot`); absolute roots valid post-init via `paths.tasksRoot` config / `SPINE_TASKS_ROOT` env (`resolveTasksRootPath`) | Documented shipped-vs-planned split in table | runbook §1.2 override table |
| Checklist footprint note had no runbook pointer; runbook had no paths/sidecar section → new §1.2 + one-line checklist cross-link | Fixed | runbook L158, checklist L27 |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-11 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-11 | Step 0 preflight | #392 OPEN confirmed; runbook insertion point chosen |
| 2026-12-11 | Step 1 docs | runbook §1.2 added; checklist cross-link; committed a645a647 |
| 2026-12-11 | Step 2 verify | doc-adjacent tests 10/10 pass; contract exit 0 |
| 2026-12-11 | Step 3 done | Completion criteria met; `.DONE` created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
