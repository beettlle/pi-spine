# Task: SP-988 — Operator docs for planner controls and external gates

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** Docs only.
**Score:** 1/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Partial #453 — Document the v2.44.0 planner controls for operators, matching the shipped code (read the code; do not invent flags):

- **Policy caps** (#453, SP-980 + SP-993): `waves.maxReviewLevel2`, `waves.reviewLevel2MaxPartners`, `lanes.maxConcurrentByProfile`; they split in every `waves.mode`; `policy:*` split reasons in `spine plan`.
- **Heavy verify weight** (#471, SP-979): the default non-JS full-suite commands and `waves.heavyVerifyPatterns`.
- **Soft edges** (#470, SP-981–SP-983 + SP-994): `prefer` in `dependencies.json`, `waves.honorSoftEdges` (`tiebreak` | `strict` | `off`), the "Unhonored soft edges" plan section and its reasons.
- **External gates and holds** (#469, SP-984–SP-987 + SP-995, SP-996): `**Blocked Until Closed:**`, `spine tasks hold|release|holds`, the "Held (external gate)" plan section, codes `external_gate_open` / `manual_hold` / `held_by_dependency`, `all_tasks_held`, and fail-closed behavior when `gh` or the provider is unavailable (GitLab refs stay held until #468).

Add one new runbook subsection, "Planner controls (v2.44.0)", near "Planner wave sequences" in `docs/adoption/operator-runbook.md`, with a short example config block and a sample `spine plan` excerpt. Add a two-line pointer to it from `docs/adoption/agent-orchestrated-waves.md` and one row per new command/key in `docs/QUICK-REFERENCE.md`.

## Dependencies

- **Task:** SP-979 (heavy verify patterns)
- **Task:** SP-993 (policy caps final; builds on SP-980)
- **Task:** SP-983 (soft-edge deferral and config)
- **Task:** SP-996 (external gates in dispatch; builds on SP-987)

## Context to Read First

- `src/config/spine-config-schema.mjs` — the new keys and their validation messages
- `src/planner/format-plan.mjs` — exact human output wording
- `bin/spine-tasks.mjs` — `hold` / `release` / `holds` usage text
- `docs/adoption/operator-runbook.md` — "Planner wave sequences" (around L1229)

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `docs/adoption/operator-runbook.md`
- `docs/adoption/agent-orchestrated-waves.md`
- `docs/QUICK-REFERENCE.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `docs/adoption/operator-runbook.md`, `docs/adoption/agent-orchestrated-waves.md`, `docs/QUICK-REFERENCE.md` |
| fileScopeMustNotChange | `src/**`, `bin/**`, `templates/**` |

## Steps

### Step 0: Preflight

- [ ] Read the shipped code paths above; note in STATUS any behavior that differs from this Mission (document the code, not the Mission)

### Step 1: Runbook subsection

- [ ] "Planner controls (v2.44.0)" covers all four features with config keys, defaults, an example, and a plan excerpt

### Step 2: Pointers

- [ ] `docs/adoption/agent-orchestrated-waves.md` links the new subsection
- [ ] `docs/QUICK-REFERENCE.md` lists the new keys and `spine tasks hold|release|holds`

### Step 3: Testing & Verification

- [ ] `rg -l 'operator-runbook.md|QUICK-REFERENCE.md|agent-orchestrated-waves.md' tests/` — run each hit with `node --test --test-reporter=dot <files>`; exit 0 (none → note "no tests reference these docs")
- [ ] If any new block is a `dependencies.json` example: `node --test --test-reporter=dot tests/arch/docs-dependencies-json-examples.test.mjs` exits 0

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/adoption/operator-runbook.md`
- `docs/adoption/agent-orchestrated-waves.md`
- `docs/QUICK-REFERENCE.md`

**Check If Affected:**
- `README.md` — only if it lists planner config keys (do not edit; note in STATUS)

## Completion Criteria

- [ ] All four features documented with keys and defaults that match the code
- [ ] Pointers and quick-reference rows added
- [ ] Doc-referencing tests green

## Git Commit Convention

- `docs(SP-988): complete Step N — description`

## Do NOT

- Change code, templates, or skills (authoring docs are SP-989)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
