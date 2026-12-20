# Task: SP-954 — dependencies.json format docs

**Created:** 2026-12-18
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** Docs-only. Three authoring surfaces document `dependencies.json` shapes the engine rejects, so agents write files that fail preflight with "tasks must be an object".
**Score:** 1/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Closes #437 — Make every authoring surface document the one `dependencies.json` shape the engine accepts: `{ "version": 1, "tasks": { "SP-042": ["SP-041"] } }`, where each key is a task ID and its array lists the IDs it depends on. Today the Cursor rule shows `{ "edges": [{ "from", "to" }] }` and the skill shows a bare `{ "SP-011-api-handlers": [...] }` map with no `version` or `tasks` wrapper. Both fail `checkDependenciesJson` in `src/config/preflight/discovery.mjs`. Clarify that `spine deps --json` prints an edges report and is not the file format.

## Dependencies

- **None**

## Context to Read First

- `src/config/preflight/discovery.mjs` — `checkDependenciesJson` (canonical validation: `version === 1`, `tasks` object, IDs match `TASK_ID_RE`, IDs must be discovered folders)
- `src/tasks/packet/merge-deps.mjs` — `loadDependenciesJson`
- `spine-tasks/dependencies.json` — real example
- `.cursor/rules/spine-task-authoring.mdc` lines ~115–135
- `skills/create-spine-tasks/SKILL.md` — Step C (~line 249) and "Dependencies Format" (~line 458)

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `.cursor/rules/spine-task-authoring.mdc`
- `skills/create-spine-tasks/SKILL.md`
- `skills/create-spine-tasks/references/prompt-template.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `.cursor/rules/spine-task-authoring.mdc`, `skills/create-spine-tasks/SKILL.md` |
| fileScopeMustNotChange | `src/**`, `bin/**` |

## Steps

### Step 0: Preflight

- [ ] `rg -n '"edges"|dependencies.json' .cursor/rules skills templates docs/adoption` — list every place that shows a `dependencies.json` shape; record in STATUS Discoveries
- [ ] Confirm the accepted shape from `checkDependenciesJson` (version 1, `tasks` object keyed by bare task ID)

### Step 1: Fix the Cursor rule

- [ ] `.cursor/rules/spine-task-authoring.mdc` "Dependencies (dual-write)" shows `{ "version": 1, "tasks": { "SP-042": ["SP-041"] } }` and says "key depends on every ID in its array"
- [ ] Rule states every task folder should have a key (use `[]` for none) and that `spine deps --json` output is a report, not the file format
- [ ] Definition-of-ready checkbox says "`dependencies.json` `tasks` entries match PROMPT Dependencies" (no "edges" wording)

### Step 2: Fix the skill

- [ ] `skills/create-spine-tasks/SKILL.md` Step C item 2 says "add a `tasks` entry for each new task" and links to the Dependencies Format section
- [ ] "Dependencies Format" JSON example replaced with the full v1 shape; remove the "folder slug" keying advice (keys are bare IDs like `SP-011`, enforced by `TASK_ID_RE`)
- [ ] `references/prompt-template.md` updated only if it shows a `dependencies.json` shape

### Step 3: Testing & Verification

- [ ] `rg -l 'spine-task-authoring|create-spine-tasks/SKILL.md' tests/` — run every hit with `node --test --test-reporter=dot <files>` (none → note "no tests reference these docs")
- [ ] `rg -n '"edges"' .cursor/rules/spine-task-authoring.mdc skills/create-spine-tasks/SKILL.md` returns no file-format examples

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md (other docs with wrong shapes outside File Scope → defer to SP-960/SP-966)
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `.cursor/rules/spine-task-authoring.mdc`
- `skills/create-spine-tasks/SKILL.md`

**Check If Affected:**
- `skills/create-spine-tasks/references/prompt-template.md`

## Completion Criteria

- [ ] Both surfaces show only the v1 `{ version, tasks }` shape
- [ ] No "edges" file-format example remains in File Scope paths
- [ ] Scoped doc tests (if any) green

## Git Commit Convention

- `docs(SP-954): complete Step N — description`

## Do NOT

- Change validation code in `src/**` — this task only fixes docs
- Edit `templates/**` — SP-957 packages the rule after this lands
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
