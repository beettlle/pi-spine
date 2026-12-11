# Task: SP-935 — dashboard empty Worker log reasons

**Created:** 2026-12-11
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Operators cannot tell disabled live streaming from missing files vs not-yet-emitted output.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1
**Problem theory:** `buildLaneLogTail` collapses every no-file case into a generic empty tail; UI always prints "No log output".

## Mission

Closes #347 — Discriminate empty Worker log states in the dashboard lane detail panel: (1) live streaming disabled (`lanes.streamWorkerOutputLive` unset/false), (2) streaming enabled but no output yet, (3) expected log file missing / not retained. Thread a reason code or message from `buildLaneLogTail` through `buildLaneDetailModel` to `renderLaneDetailPanel`. Leave expected path + `spine lane logs --follow` hint to SP-936.

## Dependencies

- **Task:** SP-934 (dashboard occupancy lands first; shared `src/dashboard/**`)

## Context to Read First

- GitHub #347 — three empty-state cases
- `src/dashboard/snapshot-lanes.mjs` — `buildLaneLogTail`
- `src/dashboard/view.mjs` — `buildLaneDetailModel`
- `src/dashboard/public/dashboard.js` — `renderLaneDetailPanel`
- `src/batch/worker-output.mjs` — live writer gate / `workerLiveLogRef`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/dashboard/snapshot-lanes.mjs`
- `src/dashboard/view.mjs`
- `src/dashboard/public/dashboard.js`
- `tests/dashboard/snapshot-lanes.test.mjs`
- `tests/dashboard/ui-contract.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/dashboard/snapshot-lanes.test.mjs tests/dashboard/ui-contract.test.mjs` |
| fileScopeMustChange | `src/dashboard/public/dashboard.js`, `tests/dashboard/ui-contract.test.mjs` |
| fileScopeMustNotChange | `src/batch/**`, `bin/**` |

## Steps

### Step 0: Preflight

- [ ] Map the three empty-state causes to current helpers
- [ ] Confirm SP-934 occupancy changes already on the shared files (or on main via dep)

### Step 1: Empty-log discrimination

- [ ] Return a distinct empty reason from `buildLaneLogTail` (or adjacent helper)
- [ ] Plumb through view model into `renderLaneDetailPanel` copy
- [ ] Add unit/UI-contract tests for the three messages

### Step 2: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] Run Contract `testCommand` — exit 0
- [ ] Fix all failures

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- None

## Completion Criteria

- [ ] Three empty-log reasons are distinguishable in the UI model/copy
- [ ] Contract verified; #347 ready to close after land

## Git Commit Convention

- `fix(SP-935): complete Step N — description`
- `test(SP-935): description`

## Do NOT

- Add log-path / `spine lane logs --follow` UI (SP-936)
- Change occupancy phase logic beyond what is needed to pass through empty reasons
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

### Amendment 1 — 2026-12-11

**Issue:** Preflight prelanded-file-scope warn — `src/dashboard/snapshot-lanes.mjs` already changed on main by SP-934 (occupancy), so listing it in `fileScopeMustChange` risks a false prelanded contract path.
**Resolution:** Keep `snapshot-lanes.mjs` in File Scope (worker still edits empty-reason plumbing there). Drop it from `fileScopeMustChange`; prove delivery via `dashboard.js` + `ui-contract.test.mjs` which still need empty-log reason copy/tests.
