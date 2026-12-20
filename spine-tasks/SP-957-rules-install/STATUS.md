# SP-957: spine rules install — Status

**Current Step:** Complete
**Status:** ✅ Complete
**Last Updated:** 2026-12-18
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Non-portable links in the three rules recorded in Discoveries
- [x] SP-954 landed confirmed

---

### Step 1: Package templates
**Status:** ✅ Complete

- [x] Three rules copied to `templates/cursor-rules/`
- [x] `install.mjs` with `PACKAGED_CURSOR_RULES` and `installCursorRules`

---

### Step 2: CLI
**Status:** ✅ Complete

- [x] `spine rules install` wired and refreshes manifest
- [x] Help updated

---

### Step 3: Tests
**Status:** ✅ Complete

- [x] Install create/skip/force/dry-run tests
- [x] Repo-vs-template parity test

---

### Step 4: Testing & Verification
**Status:** ✅ Complete

- [x] Lint and typecheck green
- [x] Contract testCommand exit 0

---

### Step 5: Documentation & Delivery
**Status:** ✅ Complete

- [x] `cursor-rules-discovery.md` updated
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
| SP-954 landed: no `"edges"` example in `.cursor/rules/spine-task-authoring.mdc` (grep clean) | confirmed | Step 0 |
| Non-portable repo-relative links in `spine-task-authoring.mdc`: `@taskplane-task-authoring.mdc`, `@.cursor/rules/taskplane/prompt-template.md`, `@.cursor/rules/taskplane/status-template.md`, `documentation-policy.mdc` — resolve only in repos that also carry those rules/templates | follow-up (do not rewrite here) | Step 0 |
| Non-portable links in `spine-worker-cursor.mdc`: `@taskplane-worker-cursor.mdc`, `general-llm-anti-patterns.mdc`, `general-llm-anti-patterns-07-09.mdc` (consumer repos without the universal pack will not resolve these) | follow-up | Step 0 |
| Non-portable links in `spine-operator-cursor.mdc`: `general-llm-anti-patterns.mdc`, `general-llm-anti-patterns-07-09.mdc` | follow-up | Step 0 |
| `docs/adoption/bootstrap-checklist.md` not updated — SP-966 owns it (per PROMPT "Check If Affected") | noted for SP-966 | Step 5 |
| GitNexus impact: `runSpineRules` UNKNOWN (no graph callers) — text search confirms callers are `bin/spine-rules.mjs` and `bin/spine.mjs cmdRules`, both consume `{exitCode, output}` unchanged; `printRulesHelp` LOW (1 caller). Change is additive (new `install` subcommand), no signature changes | noted | pre-edit |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-18 | Split | Narrowed to packaging + install; drift advisory moved to SP-968 |
| 2026-12-20 | Step 0 preflight | SP-954 confirmed landed; non-portable links logged as follow-up |
| 2026-12-20 | Step 1 | Rules packaged byte-for-byte (cmp-verified); `installCursorRules` + `PACKAGED_CURSOR_RULES` exported |
| 2026-12-20 | Step 2 | `spine rules install` wired (`--force/--dry-run/--json`); help updated in `src/cli/rules.mjs` + `bin/spine.mjs`; smoke-tested create/dry-run/manifest refresh in temp repo |
| 2026-12-20 | Step 3 | 8 tests in `tests/cli/spine-rules-install.test.mjs` (create/skip/force/dry-run, CLI json, manifest refresh, parity); fixed dry-run test — init pre-writes the manifest, assert unchanged instead of absent |
| 2026-12-20 | Step 4 | Contract testCommand run in foreground: lint ✅, typecheck ✅, 3 test files ✅, exit 0 |
| 2026-12-20 | Step 5 | Design doc: packaged-rules section, CLI table, files table; `.DONE` created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
