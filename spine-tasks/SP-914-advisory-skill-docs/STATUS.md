# SP-914: Docs — advisory File Scope for create-spine-tasks — Status

**Current Step:** Done
**Status:** 🟡 In Progress
**Last Updated:** 2026-12-04
**Review Level:** 0
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Read landed advisory text in templates
- [x] Read File Scope and Contract sections of SKILL.md

---

### Step 1: Authoring guidance
**Status:** ✅ Complete

- [x] SKILL.md advisory section

---

### Step 2: Reference templates
**Status:** ✅ Complete

- [x] contract-template and prompt-template notes

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] `rg` hits checked; docs match landed wording

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Must Update docs modified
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
| `rg -l 'fileScopeMode\|advisory' tests/` hits 16 files — all exercise shipped advisory **code**; none reference the SKILL.md/template doc files (`tests/planner/wave-size-warn.test.mjs` matches only the skill *name* in engine warnings) | Noted | Step 3 |
| Ran 6 advisory behavior test files (file-scope-mode, prompts, salvage, multitask, parse, overlap): 61/61 pass; wave-size-warn 4/4 pass — documented behavior matches shipped code | Verified | Step 3 |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-04 | Task staged | PROMPT.md and STATUS.md created (split from prior SP-909 docs scope) |
| 2026-12-04 | Step 0 | Preflight: read landed wording in `templates/agents/{worker,reviewer}.md`, salvage rule in `src/batch/salvage.mjs` (`advisory_scope_unbounded`), sidecar exclusion (#394), config resolver (`src/config/file-scope-mode.mjs`) |
| 2026-12-04 | Step 1 | `SKILL.md`: added Advisory File Scope + salvage/sidecar bullets in File Scope and parallel batches section |
| 2026-12-04 | Step 2 | `contract-template.md`: boundary-only advisory note; `prompt-template.md`: advisory note in File Scope blockquote |
| 2026-12-04 | Step 3 | 61/61 + 4/4 advisory tests pass; docs wording grep-matched to landed templates; `git diff main...HEAD -- src/ bin/ templates/` empty |

---

## Blockers

*None*

---

## Notes

Release v2.37.0 — Closes #399 (runs last, after SP-909).
