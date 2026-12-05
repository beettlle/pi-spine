# SP-911: Docs — release hygiene for colocated installs — Status

**Current Step:** Complete
**Status:** ✅ Complete
**Last Updated:** 2026-12-04
**Review Level:** 0
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Read checklist install and gitignore sections
- [x] Read runbook release sections
- [x] Read `SPINE_GITIGNORE_ENTRIES` (reference)

---

### Step 1: Bootstrap checklist section
**Status:** ✅ Complete

- [x] Release hygiene section with `export-ignore` and `files` guidance

---

### Step 2: Operator runbook cross-link
**Status:** ✅ Complete

- [x] Cross-link added or confirmed unnecessary

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] `rg -l` hits run or noted none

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
| pi-spine itself has no `.gitattributes`/`.npmignore`; ships via `package.json` `files` allowlist (`bin/`, `extensions/`, `skills/`, `scripts/coverage-parse.mjs`, `src/`, `templates/`) — `npm pack --dry-run` shows no `.spine/`/`spine-tasks/` leakage. Cited as the example in the new checklist section. | Noted (repo-level `export-ignore` for git archives stays with #389 apply command) | `docs/adoption/bootstrap-checklist.md` § npm publish |
| Tests reference the docs by path only (`adoption-doc-merge`, `spine-init` assert on `operator-runbook.md` string; registry/fixtures list doc paths) — no content coupling to the new section. | Verified: 14/14 targeted tests pass | `tests/batch/adoption-doc-merge.test.mjs`, `tests/spine-init.test.mjs` |
| GitNexus `detect_changes` scope all: 0 changed symbols, risk none (docs-only batch). | Clean | — |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-04 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-04 | Step 0 preflight | Checklist §Tasks root decision + Greenfield bootstrap read; runbook §Release cycles (L662) + §9 Troubleshooting release:check (L2579) read; `SPINE_GITIGNORE_ENTRIES` confirmed (`.pi/`, `.spine/runtime/`, `.spine/batch-state.json`, `.spine/batch-history.json`, `.spine/run-metrics.jsonl`, `.worktrees/`) — read-only, no change; #389 docs AC fetched; pi-spine package.json uses `files` allowlist, no `.npmignore`/`.gitattributes` |
| 2026-12-04 | Step 1 | Added "Release hygiene for colocated installs" section to `docs/adoption/bootstrap-checklist.md` (before §Verification): export-ignore patterns for `.spine/`, `{tasksRoot}/`, `.worktrees/`, `.review/`; `files` allowlist preferred over `.npmignore`; Phase A note with #389/#390 links |
| 2026-12-04 | Step 2 | Cross-link added to runbook §Release cycles → `bootstrap-checklist.md#release-hygiene-for-colocated-installs` |
| 2026-12-04 | Step 3 | `rg` hits are path references only; ran `adoption-doc-merge` + `spine-init` tests — 14/14 pass; anchors resolve (`#tasks-root-decision`, `#release-hygiene-for-colocated-installs`); fences balanced |
| 2026-12-04 | Step 4 | Contract `testCommand` (`true`) exit 0; `git diff` vs merge-base: 0 `src/`/`bin/` files; `.DONE` created |

---

## Blockers

*None*

---

## Notes

Release v2.37.0 — Partial #389.
