# Task: SP-946 — Align authoring docs with engine-owned review

**Created:** 2026-12-12
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** Authors and workers still read PRD Appendix C, the create-spine-tasks skill, and the Cursor authoring rule. If those texts still tell workers to call `spine_review_step`, or if they map review levels differently, packets keep shipping contradictory contracts.
**Score:** 1/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Make `skills/create-spine-tasks/SKILL.md`, `docs/PRD.md` (FR-WORK-07 and Appendix C only), and `.cursor/rules/spine-task-authoring.mdc` match the landed worker and reviewer standing orders. The engine reviews after `.DONE`. Workers do not call `spine_review_step`. Use one review-level map from the skill: sum 0–1 → Level 0; 2–5 → Level 1; 6–8 → Level 2; Security = 2 or Reversibility = 2 → Level 2. Level 3 is unused; do not assign it. Remove authoring lines that tell authors to note `spine_review_step` in steps. Add definition-of-ready clarity checks: one deliverable Mission, Do NOT when adjacent to engine paths, File Scope disjoint for wave mates, Contract `testCommand` and must-change paths, one outcome per checkbox, and Completion Criteria that can be checked from disk and tests. Do not rewrite unrelated PRD chapters.

## Dependencies

- **Task:** SP-944 (worker standing orders landed)
- **Task:** SP-945 (reviewer five-gate rubric landed)

## Context to Read First

- `templates/agents/worker.md` — landed SP-944 wording
- `templates/agents/reviewer.md` — landed SP-945 wording
- `skills/create-spine-tasks/SKILL.md` — Review Levels, worker-tools note, scoring map
- `docs/PRD.md` — FR-WORK-07 table row and Appendix C
- `.cursor/rules/spine-task-authoring.mdc` — review-level rubric and definition of ready

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `skills/create-spine-tasks/SKILL.md`
- `docs/PRD.md`
- `.cursor/rules/spine-task-authoring.mdc`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `skills/create-spine-tasks/SKILL.md`, `docs/PRD.md`, `.cursor/rules/spine-task-authoring.mdc` |
| fileScopeMustNotChange | `templates/agents/worker.md`, `templates/agents/reviewer.md`, `src/**`, `bin/**` |
| artifactsMustExist | `skills/create-spine-tasks/SKILL.md`, `docs/PRD.md`, `.cursor/rules/spine-task-authoring.mdc` |

## Steps

### Step 0: Preflight

- [ ] Confirm SP-944 and SP-945 landed
- [ ] Read the three in-scope docs and note current review-level maps and `spine_review_step` authoring lines

### Step 1: Align review ownership and maps

- [ ] Skill, PRD FR-WORK-07 / Appendix C, and the authoring rule say the engine reviews after `.DONE`
- [ ] Those docs do not tell workers or authors to put `spine_review_step` calls in packets
- [ ] Authoring rule and PRD Appendix C use the skill score map; Level 3 is unused
- [ ] Definition of ready in the authoring rule includes the clarity checks in the Mission

### Step 2: Testing & Verification

- [ ] `rg -n 'spine_review_step' skills/create-spine-tasks/SKILL.md docs/PRD.md .cursor/rules/spine-task-authoring.mdc` — remaining hits describe the Pi tool or say workers must not call it; no authoring instruction to add per-step review calls
- [ ] `rg -l 'create-spine-tasks/SKILL.md|Appendix C|spine-task-authoring' tests/` — run only hits that assert these docs; if none, record "no tests reference this doc"
- [ ] Run Contract `testCommand` (`true`) — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `skills/create-spine-tasks/SKILL.md` — review ownership, unused Level 3, no per-step review-call authoring *(also in File Scope)*
- `docs/PRD.md` — FR-WORK-07 and Appendix C match engine-owned review and the skill score map *(also in File Scope)*
- `.cursor/rules/spine-task-authoring.mdc` — same map plus definition-of-ready clarity checks *(also in File Scope)*

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — only if it still says workers call review before `.DONE`
- `docs/QUICK-REFERENCE.md` — same check

## Completion Criteria

- [ ] The three in-scope docs match engine-owned review and one score map
- [ ] Authoring no longer requires per-step `spine_review_step` notes
- [ ] Contract verified

## Git Commit Convention

- `docs(SP-946): complete Step N — description`

## Do NOT

- Edit `templates/agents/worker.md` or `templates/agents/reviewer.md`
- Rewrite PRD chapters outside FR-WORK-07 and Appendix C
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))
- Expand task scope

## Amendments (Added During Execution)
