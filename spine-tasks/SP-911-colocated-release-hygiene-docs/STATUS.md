# SP-911: Docs — release hygiene for colocated installs — Status

**Current Step:** Step 1 — Bootstrap checklist section
**Status:** 🟡 In Progress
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
**Status:** ⬜ Not Started

- [ ] Release hygiene section with `export-ignore` and `files` guidance

---

### Step 2: Operator runbook cross-link
**Status:** ⬜ Not Started

- [ ] Cross-link added or confirmed unnecessary

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `rg -l` hits run or noted none

---

### Step 4: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Must Update docs modified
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
| 2026-12-04 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-04 | Step 0 preflight | Checklist §Tasks root decision + Greenfield bootstrap read; runbook §Release cycles (L662) + §9 Troubleshooting release:check (L2579) read; `SPINE_GITIGNORE_ENTRIES` confirmed (`.pi/`, `.spine/runtime/`, `.spine/batch-state.json`, `.spine/batch-history.json`, `.spine/run-metrics.jsonl`, `.worktrees/`) — read-only, no change; #389 docs AC fetched; pi-spine package.json uses `files` allowlist, no `.npmignore`/`.gitattributes` |

---

## Blockers

*None*

---

## Notes

Release v2.37.0 — Partial #389.
