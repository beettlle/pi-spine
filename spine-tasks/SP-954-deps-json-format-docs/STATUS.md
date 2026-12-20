# SP-954: dependencies.json format docs — Status

**Current Step:** Complete
**Status:** ✅ Done — all steps complete, `.DONE` created
**Last Updated:** 2026-12-18
**Review Level:** 0
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] All documented `dependencies.json` shapes listed in Discoveries
- [x] Accepted v1 shape confirmed from `checkDependenciesJson`

---

### Step 1: Fix the Cursor rule
**Status:** ✅ Complete

- [x] Rule shows the v1 `{ version, tasks }` example
- [x] Rule explains `[]` for no deps and that `spine deps --json` is a report
- [x] DoR checkbox uses `tasks` entries wording

---

### Step 2: Fix the skill
**Status:** ✅ Complete

- [x] Step C item 2 updated
- [x] Dependencies Format example uses v1 shape with bare IDs
- [x] prompt-template checked

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] Doc-referencing tests run (or none noted) — `rg -l 'spine-task-authoring|create-spine-tasks/SKILL.md' tests/` exit 1: **no tests reference these docs**
- [x] No `"edges"` file-format examples remain in scope — `rg -n '"edges"' .cursor/rules/spine-task-authoring.mdc skills/create-spine-tasks/SKILL.md` exit 1; `references/prompt-template.md` also clean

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
| Canonical v1 shape confirmed: `version === 1` (`DEPENDENCIES_SCHEMA_VERSION`), `tasks` must be a plain object, keys are bare task IDs matching `TASK_ID_RE` = `^[A-Z][A-Z0-9]*-\d{3,}$` (e.g. `SP-042`, NOT folder slugs), keys must equal discovered task folders, values are arrays of dependency IDs. Real file also carries optional `generatedAt`/`source` metadata. | Reference | `src/config/preflight/discovery.mjs:114-183`, `src/tasks/packet/merge-deps.mjs:59`, `spine-tasks/dependencies.json` |
| Wrong shape in scope: `{ "edges": [{ "from": "SP-042", "to": "SP-041" }] }` under "Dependencies (dual-write)"; DoR checkbox says "edges match PROMPT Dependencies" (line ~133); workflow step 7 and packet-layout comment use "Edges" wording | Fix in Step 1 | `.cursor/rules/spine-task-authoring.mdc` lines ~47, 65, 119-123, 133, 156 |
| Wrong shape in scope: bare `{ "SP-011-api-handlers": ["SP-010-api-schema"] }` (no `version`/`tasks` wrapper) + "folder slug ... or bare ID" keying advice in Dependencies Format; Step C item 2 says "add edges" | Fix in Step 2 | `skills/create-spine-tasks/SKILL.md` lines ~249, 470-474 |
| `references/prompt-template.md` contains no `dependencies.json` shape (rg exit 1) — no edit needed per Step 2 conditional | No action | `skills/create-spine-tasks/references/prompt-template.md` |
| Out-of-scope prose mentions of "edges"/`dependencies.json` (no JSON shapes shown): `docs/adoption/upstream-execution-workflow.md:70`, `docs/adoption/spec-persistence.md:48`, `skills/spine-release-operator/SKILL.md:269`, `skills/spine-autonomous-operator/SKILL.md:85`, `.cursor/rules/spine-worker-cursor.mdc:33` | Defer to SP-960/SP-966 (PROMPT Do NOT blocks docs/ and skills outside File Scope) | docs/adoption/, other skills |
| No `dependencies.json` shape matches in `templates/` | No action | `templates/` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-20 | Step 0 preflight scan (`rg -n '"edges"|dependencies.json' .cursor/rules skills templates docs/adoption`) | Shapes catalogued; canonical v1 shape confirmed; discoveries logged |
| 2026-12-20 | Step 1 edits to `.cursor/rules/spine-task-authoring.mdc` (5 blocks: layout comment, workflow step 7, dual-write example, DoR checkbox, anti-pattern prose) | `rg -n '"edges"' .cursor/rules/spine-task-authoring.mdc` → exit 1 (no matches) |
| 2026-12-20 | Step 2 edits to `skills/create-spine-tasks/SKILL.md` (3 blocks: Step C item 2 + link, Dependencies Format v1 example + bare-ID paragraph, scaffold table row) | v1 shape shown; folder-slug keying advice removed |
| 2026-12-20 | Step 3 verification: tests grep + edges grep + Contract `testCommand` (`true`) | 0 test hits noted; edges grep exit 1; testCommand exit 0 |
| 2026-12-20 | Step 4 final sweep: v1 shape in both surfaces, edges grep clean, src/bin untouched, worktree clean | All completion criteria met; `.DONE` created |

---

## Blockers

*None*

## Completion Criteria

- [x] Both surfaces show only the v1 `{ version, tasks }` shape
- [x] No `"edges"` file-format example remains in File Scope paths
- [x] Scoped doc tests (if any) green — none reference these docs

---

## Notes

*Reserved for execution notes*
