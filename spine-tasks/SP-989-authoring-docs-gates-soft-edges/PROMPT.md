# Task: SP-989 — Authoring docs for `Blocked Until Closed` and soft edges

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** Docs only. The packaged rule (`templates/cursor-rules/`) and the repo's installed copy (`.cursor/rules/`) must stay byte-identical, or `spine doctor` reports rule drift.
**Score:** 1/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Partial #470 — Teach packet authors the two new authoring surfaces, matching the shipped code:

- **`**Blocked Until Closed:**`** header (#469, SP-984): syntax (`#N`, `provider:N`), when to use it instead of a fake hard edge (the blocker is not a spine task), plus `spine tasks hold` for stages with no tracker signal.
- **`prefer` soft edges** (#470, SP-981–SP-983 + SP-994): shape, "prefers to land after" semantics, that soft edges never block, and that preference-order belongs in `prefer` — not in `tasks` (reinforces the existing "False deps" rule).

Targets:
- `skills/create-spine-tasks/SKILL.md` — Dependencies Format section (soft edges) and Step B "False deps" row (point to `prefer`); a short header-field note for `**Blocked Until Closed:**`.
- `skills/create-spine-tasks/references/prompt-template.md` — optional header line next to `**Profile:**`, with a one-line note.
- `templates/cursor-rules/spine-task-authoring.mdc` and `.cursor/rules/spine-task-authoring.mdc` — the same short additions in both files (keep them identical).

## Dependencies

- **Task:** SP-983 (soft-edge semantics final)
- **Task:** SP-996 (gate behavior final)

## Context to Read First

- `src/tasks/packet/parse-prompt.mjs` — `**Blocked Until Closed:**` syntax and validation message
- `src/planner/soft-edges.mjs` — soft-edge semantics and drop reasons
- `skills/create-spine-tasks/SKILL.md` — "Dependencies Format", Step B table

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `skills/create-spine-tasks/SKILL.md`
- `skills/create-spine-tasks/references/prompt-template.md`
- `templates/cursor-rules/spine-task-authoring.mdc`
- `.cursor/rules/spine-task-authoring.mdc`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `skills/create-spine-tasks/SKILL.md`, `skills/create-spine-tasks/references/prompt-template.md`, `templates/cursor-rules/spine-task-authoring.mdc`, `.cursor/rules/spine-task-authoring.mdc` |
| fileScopeMustNotChange | `src/**`, `bin/**` |

## Steps

### Step 0: Preflight

- [ ] Read the shipped code paths above; note in STATUS any behavior that differs from this Mission (document the code)

### Step 1: Skill and template

- [ ] SKILL.md documents `prefer` and `**Blocked Until Closed:**` in the sections named above
- [ ] prompt-template.md shows the optional header line

### Step 2: Rule files

- [ ] Both `spine-task-authoring.mdc` copies gain the same additions; `cmp templates/cursor-rules/spine-task-authoring.mdc .cursor/rules/spine-task-authoring.mdc` exits 0

### Step 3: Testing & Verification

- [ ] `rg -l 'create-spine-tasks/SKILL.md|prompt-template.md|spine-task-authoring.mdc' tests/` — run each hit with `node --test --test-reporter=dot <files>`; exit 0
- [ ] `node --test --test-reporter=dot tests/arch/docs-dependencies-json-examples.test.mjs` exits 0 (new `prefer` examples must pass the guard)

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `skills/create-spine-tasks/SKILL.md`
- `skills/create-spine-tasks/references/prompt-template.md`
- `templates/cursor-rules/spine-task-authoring.mdc`
- `.cursor/rules/spine-task-authoring.mdc`

**Check If Affected:**
- `skills/create-spine-tasks/references/contract-template.md` — only if it discusses dependency edges

## Completion Criteria

- [ ] Authors can find both features in the skill, template, and rule
- [ ] Rule copies identical (`cmp` exit 0)
- [ ] Doc-referencing tests green

## Git Commit Convention

- `docs(SP-989): complete Step N — description`

## Do NOT

- Change code or operator docs (SP-988)
- Edit other `.cursor/rules/*` files
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
