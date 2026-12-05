# Task: SP-920 — Analyze mega ready-sets + create-spine-tasks guidance

**Created:** 2026-12-05
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Authors keep inventing fake deps or operators pick mini-wave ID lists if analyze/skill still speak only warn-and-proceed language.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Partial #402 / Closes #407 — Extend `spine tasks analyze` beyond `wave_m_count` to report ready-set size vs configured `waves.maxTasks` / `waves.mode`, stating whether `split` would rewrite the wave (or that `warn`/`fail` leaves operator action required). Update `skills/create-spine-tasks/SKILL.md` anti-pattern / parallel-waves guidance: engine/planner owns capacity splitting; do **not** invent fake deps for capacity; manual ID picking is a last resort. Optionally cross-link authoring evidence to Phase 13/15 + epic #402.

## Dependencies

- **Task:** SP-916 (config shape / chunking semantics required for accurate findings)

## Context to Read First

- GitHub #407 — acceptance criteria
- `src/tasks/analyze/index.mjs` — `collectWaveMCountFindings`
- `skills/create-spine-tasks/SKILL.md` — parallel waves / false deps guidance
- `skills/create-spine-tasks/references/authoring-evidence.md`
- `tests/tasks/analyze-cli.test.mjs`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/tasks/analyze/index.mjs`
- `skills/create-spine-tasks/SKILL.md`
- `skills/create-spine-tasks/references/authoring-evidence.md`
- `tests/tasks/analyze-cli.test.mjs`
- `tests/tasks/analyze-ready-set.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/tasks/analyze-cli.test.mjs tests/tasks/analyze-ready-set.test.mjs` |
| fileScopeMustChange | `src/tasks/analyze/index.mjs`, `skills/create-spine-tasks/SKILL.md`, `tests/tasks/analyze-ready-set.test.mjs` |
| fileScopeMustNotChange | `src/planner/waves.mjs`, `src/batch/sequence-plan.mjs` |
| artifactsMustExist | `tests/tasks/analyze-ready-set.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Read `collectWaveMCountFindings` and how analyze loads config
- [ ] Inventory create-spine-tasks anti-pattern / parallel-waves sections

### Step 1: Analyze ready-set finding

- [ ] Report ready-set size vs `waves.maxTasks` / mode
- [ ] Distinguish split (would rewrite) vs warn/fail (operator action required)
- [ ] Add unit/CLI tests for the new finding(s)

### Step 2: Skill guidance

- [ ] Update anti-pattern table: planner owns mini-wave splitting; ban fake deps for capacity; manual ID picking last resort
- [ ] Optional authoring-evidence cross-links to Phase 13/15 + #402

### Step 3: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 4: Documentation & Delivery

- [ ] "Must Update" skill docs modified
- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `skills/create-spine-tasks/SKILL.md` — capacity splitting anti-patterns *(also in File Scope)*

**Check If Affected:**
- `skills/create-spine-tasks/references/authoring-evidence.md` — optional cross-links *(also in File Scope)*

## Completion Criteria

- [ ] `spine tasks analyze` reports ready-set size vs configured cap with split/warn/fail implications
- [ ] Skill anti-pattern guidance updated
- [ ] Lint, typecheck, and Contract `testCommand` pass

## Git Commit Convention

- `feat(SP-920): complete Step N — description`
- `docs(SP-920): description`

## Do NOT

- Re-implement planner chunking (SP-916) or sequence automation (SP-918)
- Encourage fake deps or manual ID picking as the default path
- Implement wave failure strategies (#124 / SP-921)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
