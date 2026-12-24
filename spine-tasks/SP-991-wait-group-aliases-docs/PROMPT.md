# Task: SP-991 — Use `spine wait --until` group aliases in docs and skills

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** Docs, skills, and one slash-command help string. No engine behavior changes.
**Score:** 1/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Closes #459 — Now that `spine wait --until` accepts `@done`, `@recovery`, `@gate`, `@paused`, and `@any` (SP-990 / #458), replace hand-written `--until` lists with the aliases wherever they mean the same thing, so operators and agents copying from docs stop missing diagnoses.

- **Docs:** `docs/adoption/operator-runbook.md`, `docs/QUICK-REFERENCE.md`, `docs/adoption/agent-orchestrated-waves.md`. Add a short group reference table to `QUICK-REFERENCE.md` (group → members, plus one line noting `@any` excludes `running` and `engine_still_running`).
- **Skills:** `skills/spine-autonomous-operator/**`, `skills/spine-orchestrate-waves/**`, `skills/spine-release-operator/**` — the `--until` lists listed in File Scope.
- **Slash command:** the example in `extensions/spine/slash-commands.ts` (`spine wait --until completed,needs_integrate,failed,aborted,needs_retry --timeout 4h`).
- **Rule for replacements:** a long "wake on anything not steady-state" list becomes `@any`. A list that is a union of whole groups becomes those groups. A narrow, intentional list (for example `--until completed` while the land loop finishes) stays as written. When unsure, keep the literal list.

The suggested-command strings in `src/` (`diagnosis-suggested-command.mjs`, `integrate.mjs`, `lifecycle.mjs`, `lifecycle-archive.mjs`, `doctor/attached-orphan-risk.mjs`) were reviewed at authoring time: none is exactly a group, so they stay unchanged.

## Dependencies

- **Task:** SP-990 (group aliases must exist before docs teach them)
- **Task:** SP-988 (same runbook, QUICK-REFERENCE, and agent-orchestrated-waves files)

## Context to Read First

- `src/cli/spine-wait.mjs` — `WAIT_UNTIL_GROUPS` after SP-990
- `rg -n 'wait --until' docs/adoption docs/QUICK-REFERENCE.md skills extensions/spine/slash-commands.ts`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `docs/adoption/operator-runbook.md`
- `docs/QUICK-REFERENCE.md`
- `docs/adoption/agent-orchestrated-waves.md`
- `skills/spine-autonomous-operator/SKILL.md`
- `skills/spine-autonomous-operator/references/agent-shell-batch-policy.md`
- `skills/spine-orchestrate-waves/SKILL.md`
- `skills/spine-orchestrate-waves/references/outer-loop.md`
- `skills/spine-release-operator/SKILL.md`
- `skills/spine-release-operator/references/pi-async-orchestration.md`
- `extensions/spine/slash-commands.ts`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && rg -q '@any' docs/QUICK-REFERENCE.md && node --test --test-reporter=dot tests/cli/release-workflow.test.mjs` |
| fileScopeMustChange | `docs/QUICK-REFERENCE.md`, `docs/adoption/operator-runbook.md`, `extensions/spine/slash-commands.ts` |
| fileScopeMustNotChange | `src/**`, `bin/**`, `spine-tasks/**`, `docs/release/**` |

## Steps

### Step 0: Preflight

- [ ] Confirm SP-990 landed: `rg -n 'WAIT_UNTIL_GROUPS' src/cli/spine-wait.mjs`
- [ ] List every `wait --until` occurrence in File Scope; record in STATUS which become groups and which stay literal

### Step 1: Docs

- [ ] QUICK-REFERENCE group table; runbook and agent-orchestrated-waves lists replaced per the Mission rule

### Step 2: Skills and slash command

- [ ] Skill `--until` lists replaced per the Mission rule; slash-command example uses groups

### Step 3: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/QUICK-REFERENCE.md`
- `docs/adoption/operator-runbook.md`

**Check If Affected:**
- `docs/adoption/agent-orchestrated-waves.md`

## Completion Criteria

- [ ] Docs and skills teach `@group` aliases where a list equals a group
- [ ] QUICK-REFERENCE has a group reference table
- [ ] Narrow intentional lists are unchanged

## Git Commit Convention

- `docs(SP-991): complete Step N — description`

## Do NOT

- Edit historical post-mortems or manifests under `docs/release/`
- Edit `spine-tasks/**` packets
- Change suggested-command strings in `src/`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
