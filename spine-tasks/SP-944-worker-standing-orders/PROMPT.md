# Task: SP-944 — Tighten worker standing orders

**Created:** 2026-12-12
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Ambiguous or contradictory worker standing orders cause scope drift, false `.DONE`, and review rework on every later task. Changing the packaged template without the dogfood copy leaves this repo on stale orders and fails doctor template-drift.
**Score:** 3/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 0

## Mission

Rewrite `templates/agents/worker.md` as a short standing-order algorithm. The worker reads PROMPT, STATUS, File Scope, and Contract; resumes from the first incomplete STATUS step; follows a strict or advisory File Scope branch from `lanes.fileScopeMode`; marks each outcome checkbox when that outcome is true; commits at step boundaries; runs Contract `testCommand` before `.DONE`; persists STATUS and commits on context limit without `.DONE`; on REVISE reads `.reviews/`, fixes, commits, recreates `.DONE`, and exits. Keep YAML front matter and the FR-WORK-08 extend-do-not-replace comment. Keep strict File Scope as the default and advisory as an explicit branch. Drop repeated `spine_review_step` tables, the Level 3 “Full” worker table, hardcoded `./scripts/worker-verify.sh`, issue-ticket lore, and duplicate order-of-operations vs checkpoint sections. The worker must not call `spine_review_step`. The engine reviews after `.DONE`. Copy the same body to `.spine/agents/worker.md` so this repo’s injected standing orders match the packaged template. Update `tests/agents/template-drift.test.mjs` so it still locks engine-owned review, progress reporting, stall checkpoint, and coverage policy without requiring deleted wording.

## Dependencies

- **None**

## Context to Read First

- `templates/agents/worker.md` — current standing orders
- `.spine/agents/worker.md` — dogfood copy injected for this repo
- `tests/agents/template-drift.test.mjs` — string contracts on the template
- `src/batch/worker-prompt.mjs` — tail hints that must stay consistent
- `tests/doctor/agent-template-drift.test.mjs` — dogfood copy must start with the packaged template
- `.spine/spine-config.json` — `lanes.fileScopeMode` is `advisory` on this repo

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `templates/agents/worker.md`
- `.spine/agents/worker.md`
- `tests/agents/template-drift.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/agents/template-drift.test.mjs tests/doctor/agent-template-drift.test.mjs tests/batch/worker-prompt.test.mjs` |
| fileScopeMustChange | `templates/agents/worker.md`, `.spine/agents/worker.md`, `tests/agents/template-drift.test.mjs` |
| fileScopeMustNotChange | `templates/agents/reviewer.md`, `src/**`, `bin/**` |

## Steps

### Step 0: Preflight

- [ ] Read the current worker template, dogfood copy, and drift tests
- [ ] Note which strings the drift tests currently require (`spine_review_step`, `77%`, engine after `.DONE`, stall grace)

### Step 1: Rewrite packaged worker standing orders

- [ ] Replace the body with the 7-step algorithm: read once; resume; File Scope branch; step loop; before `.DONE`; context limit; REVISE then exit
- [ ] Keep front matter and the project-customization comment
- [ ] State that the worker does not call `spine_review_step` and that the engine reviews after `.DONE`
- [ ] Drive coverage and verify commands from Contract `testCommand` and Testing-step commands; do not hardcode `scripts/worker-verify.sh`
- [ ] Keep one mention of `spine_report_progress` after a step is marked complete
- [ ] Keep stall-grace / `lane.checkpoint_warning` discipline in short form
- [ ] Keep ≥77% line coverage as a fail-closed rule when Contract or the Testing step requires it

### Step 2: Sync dogfood copy and tests

- [ ] Make `.spine/agents/worker.md` start with the packaged template text
- [ ] Update `tests/agents/template-drift.test.mjs` so assertions match the rewritten template and still fail if workers are told to run in-worker review or to skip `.DONE` exit

### Step 3: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] `rg -l 'templates/agents/worker.md|engine runs|spine_review_step' tests/` — include every product-template hit in the scoped run, or record none besides this task’s files
- [ ] Run Contract `testCommand` — exit 0
- [ ] Fix all failures

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (skill and PRD alignment is SP-946)

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — only if it quotes the old worker standing-order wording

## Completion Criteria

- [ ] Packaged and dogfood worker standing orders match the 7-step algorithm
- [ ] Worker is not instructed to call `spine_review_step`
- [ ] Drift and worker-prompt tests pass; Contract verified

## Git Commit Convention

- `feat(SP-944): complete Step N — description`
- `test(SP-944): description`

## Do NOT

- Edit `templates/agents/reviewer.md` or `.spine/agents/reviewer.md` (SP-945)
- Edit `skills/create-spine-tasks/SKILL.md`, `docs/PRD.md`, or `.cursor/rules/spine-task-authoring.mdc` (SP-946)
- Modify `.spine/` except `.spine/agents/worker.md`
- Modify `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))
- Expand task scope

## Amendments (Added During Execution)
