# Task: SP-918 — Automation sequence uses ready-set caps

**Created:** 2026-12-05
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Leaving pending automation on mega-waves keeps the anti-product of hand-picked mini-waves; wrongly changing the release fail-closed profile would break release land loops.
**Score:** 3/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Partial #402 / Closes #405 — Wire pending/automation sequence (and orchestrate outer-loop docs) to planner ready-set chunking so `spine run sequence pending` lands one chunk at a time without hand-picked task ID lists. Add or extend a non-release `automation` sequence profile that relies on planner `waves.mode: split` / `maxTasks: 4`. Leave release profile / `validateReleaseSequenceWaveCaps` behavior unchanged. Update `skills/spine-orchestrate-waves/SKILL.md` and `docs/adoption/agent-orchestrated-waves.md` so the primary mitigation is “run next plan wave,” not warn-and-proceed or manual ID picking.

## Dependencies

- **Task:** SP-916 (planner chunking)
- **Task:** SP-917 (post-chunk `--wave` indices)

## Context to Read First

- GitHub #405 — acceptance criteria
- `src/batch/sequence-plan.mjs` — `SEQUENCE_RELEASE_PROFILE` / wave caps
- `src/cli/sequence.mjs` / sequence dry-run emission
- `skills/spine-orchestrate-waves/SKILL.md`
- `docs/adoption/agent-orchestrated-waves.md`
- `tests/batch/sequence-release-profile.test.mjs`, `tests/cli/sequence.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/sequence-plan.mjs`
- `src/cli/sequence.mjs`
- `skills/spine-orchestrate-waves/SKILL.md`
- `docs/adoption/agent-orchestrated-waves.md`
- `tests/batch/sequence-release-profile.test.mjs`
- `tests/cli/sequence.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/sequence-release-profile.test.mjs tests/cli/sequence.test.mjs` |
| fileScopeMustChange | `src/batch/sequence-plan.mjs`, `docs/adoption/agent-orchestrated-waves.md`, `skills/spine-orchestrate-waves/SKILL.md` |
| fileScopeMustNotChange | `src/planner/waves.mjs`, `src/batch/diagnosis-task-done.mjs` |
| artifactsMustExist | `docs/adoption/agent-orchestrated-waves.md` |

## Steps

### Step 0: Preflight

- [ ] Confirm SP-916/SP-917 chunked plan indices are available to sequence dry-run
- [ ] Inventory release vs pending sequence profile entry points

### Step 1: Automation profile + dry-run

- [ ] Add/extend non-release automation sequence path that relies on planner split caps (not release fail-closed alone)
- [ ] `spine run sequence pending --dry-run` emits one land-loop command block per **chunked** plan wave
- [ ] Assert release profile / `validateReleaseSequenceWaveCaps` unchanged via tests

### Step 2: Orchestrate + adoption docs

- [ ] Update orchestrate skill + `docs/adoption/agent-orchestrated-waves.md`: primary mitigation is next plan wave; manual ID picking is last resort
- [ ] Remove or demote “note stall risk but proceed” as the primary mega-wave guidance

### Step 3: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 4: Documentation & Delivery

- [ ] "Must Update" docs modified
- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/adoption/agent-orchestrated-waves.md` — chunked ready-set land loop as primary path *(also in File Scope)*
- `skills/spine-orchestrate-waves/SKILL.md` — same guidance *(also in File Scope)*

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — sequence / pending automation mentions

## Completion Criteria

- [ ] Pending sequence dry-run emits one land-loop block per chunk for oversized ready-sets
- [ ] Release wave-cap fail-closed behavior unchanged
- [ ] Orchestrate + adoption docs no longer treat warn-and-proceed / ID picking as primary mitigation
- [ ] Lint, typecheck, and Contract `testCommand` pass

## Git Commit Convention

- `feat(SP-918): complete Step N — description`
- `docs(SP-918): description`

## Do NOT

- Change planner chunk algorithms (SP-916) or weight packing (SP-919)
- Implement wave failure strategies (#124 / SP-921)
- Weaken release `maxTasksPerWave` fail-closed validation
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
