# Task: SP-945 — Reviewer five-gate rubric

**Created:** 2026-12-12
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Reviewers that improvise “looks fine” can PASS work that failed Contract, scope, Do NOT, or tests. A rubric that still treats Review Level 3 as extra scrutiny contradicts the engine, which treats Level 3 like Level 2.
**Score:** 3/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 0

## Mission

Add a fixed five-gate rubric to `templates/agents/reviewer.md`: Contract, then Scope, then Do NOT and Completion Criteria, then Tests, then Packet. Plan, code, and final reviews share the gates; review type only changes which gate is required. APPROVE or PASS only when every required gate is true. Line coverage alone is not PASS. Suggestions stay non-blocking and must not flip the verdict. Each blocking item cites path, lines, one sentence, and a missing test name when the gate is tests. Final review must cite Contract results from the request; if Contract failed, PASS is forbidden. Keep the JSON verdict contract: plan/code use APPROVE or REVISE; final uses PASS, REVISE, or REPLAN. Treat Review Level 3 as the same engine review set as Level 2, or delete extra “Full” scrutiny language. Keep the advisory File Scope branch: judge Mission, Acceptance Criteria, and deny-lists. Copy the same body to `.spine/agents/reviewer.md`. Update `tests/agents/template-drift.test.mjs` so it still requires PASS/REVISE/REPLAN and now requires the five-gate order.

## Dependencies

- **Task:** SP-944 (worker standing orders and shared drift-test file land first)

## Context to Read First

- `templates/agents/reviewer.md` — current reviewer rubric
- `.spine/agents/reviewer.md` — dogfood copy
- `tests/agents/template-drift.test.mjs` — final-verdict assertions (SP-944 may have already edited this file)
- `templates/agents/worker.md` — landed standing orders from SP-944 (read only)
- `.spine/spine-config.json` — `lanes.fileScopeMode` and `testing.*`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `templates/agents/reviewer.md`
- `.spine/agents/reviewer.md`
- `tests/agents/template-drift.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/agents/template-drift.test.mjs tests/doctor/agent-template-drift.test.mjs && node -e "const fs=require('fs');for(const p of['templates/agents/reviewer.md','.spine/agents/reviewer.md']){if(!fs.readFileSync(p,'utf8').includes('five-gate'))process.exit(1)}if(!fs.readFileSync('tests/agents/template-drift.test.mjs','utf8').includes('five-gate'))process.exit(1)"` |
| fileScopeMustChange | `templates/agents/reviewer.md`, `.spine/agents/reviewer.md`, `tests/agents/template-drift.test.mjs` |
| fileScopeMustNotChange | `templates/agents/worker.md`, `src/**` |

## Steps

### Step 0: Preflight

- [ ] Confirm SP-944 landed: worker template rewritten; drift tests green
- [ ] Read the current reviewer template, dogfood copy, and drift tests

### Step 1: Add the five-gate rubric

- [ ] Insert the gate table: Contract, Scope, Do NOT/Completion, Tests, Packet
- [ ] APPROVE/PASS only if every required gate is true
- [ ] Final PASS forbidden when Contract failed; cite Contract results
- [ ] Blocking items cite path, lines, one sentence, and missing test name when relevant
- [ ] Suggestions stay under non-blocking and do not change the verdict
- [ ] Level 3 does not invent an extra review type beyond Level 2
- [ ] Keep advisory File Scope judgment against Mission, Acceptance Criteria, and deny-lists
- [ ] Keep JSON verdict shapes the engine already parses

### Step 2: Sync dogfood copy and tests

- [ ] Make `.spine/agents/reviewer.md` start with the packaged template text
- [ ] Update drift tests so they require PASS/REVISE/REPLAN and the five-gate order

### Step 3: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] `rg -l 'templates/agents/reviewer.md|Verdict: PASS' tests/` — include every product-template hit in the scoped run, or record none besides this task’s files
- [ ] Run Contract `testCommand` — exit 0
- [ ] Fix all failures

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (skill and PRD alignment is SP-946)

**Check If Affected:**
- `docs/PRD.md` — SP-946 owns Appendix C wording
- `docs/adoption/operator-runbook.md` — only if it quotes the old reviewer rubric

## Completion Criteria

- [ ] Reviewer standing orders include the five-gate rubric
- [ ] Dogfood reviewer copy matches the packaged template
- [ ] Drift tests pass; Contract verified

## Git Commit Convention

- `feat(SP-945): complete Step N — description`
- `test(SP-945): description`

## Do NOT

- Rewrite `templates/agents/worker.md` or `.spine/agents/worker.md` (SP-944)
- Edit `skills/create-spine-tasks/SKILL.md`, `docs/PRD.md`, or `.cursor/rules/spine-task-authoring.mdc` (SP-946)
- Modify `.spine/` except `.spine/agents/reviewer.md`
- Modify `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))
- Weaken fail-closed build/typecheck or coverage gates
- Expand task scope

## Amendments (Added During Execution)

### Amendment 1 — 2026-12-12
**Issue:** SP-944 already changed `tests/agents/template-drift.test.mjs` on `main`, so preflight warned `prelanded-file-scope`. That must-change path could pass as pre-landed even if the worker never added the five-gate assertions.
**Resolution:** Keep the original lint/typecheck/scoped tests. Append a Node check that both reviewer templates and the drift test file contain the `five-gate` lock string so a pre-landed test file cannot satisfy the contract.
