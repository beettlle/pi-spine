# Task: SP-977 — batch complete works right after integrate

**Created:** 2026-12-24
**Size:** M
**Type:** llm

## Review Level: 2 (Plan + Code)

**Risk:** Touches batch lifecycle (`batch complete` terminal write) and possibly the engine land loop. A wrong fix can archive a batch the engine is still writing, which is the #371/#379 race in reverse.
**Score:** 5/8 — Blast radius: 2, Pattern novelty: 1, Security: 0, Reversibility: 2 (hot lifecycle module → Level 2)

## Mission

Closes #463 — After `spine integrate` landed the merge commit (batch `20261220T194843-f45e`, v2.43.0 wave 2), `spine batch complete` refused with `engine_finishing_land_loop` for 30+ minutes. `spine status --diagnose` showed `Phase: running` / `Diagnosis: running`, the detached engine PID was alive, and its log ended at `task.completed SP-968` with no land-loop lines. Operators now run `spine wait --until completed` between `integrate` and `batch complete` every time.

1. **Find what the engine is doing.** Trace the detached engine after the last `task.completed` when the operator runs `spine gate approve` + `spine integrate` externally. Candidates: gate evidence collection (full test suite into `evidence/test-output.txt`), a post-wave step, or a gate/integrate poll interval. Record the answer with file and line in STATUS.
2. **Fix the hand-off.** Once `integrate.completed` is journaled and the orch branch is an ancestor of the base branch, either:
   - the engine notices promptly (bounded poll, ≤ 60 s) and finalizes the batch, or
   - `spine batch complete` finishes the land loop itself: it stops or skips the engine's now-redundant work and archives, without racing a live terminal write (#371/#379 protections stay).
   Pick the smaller safe option and justify it in STATUS.
3. **Diagnosis says what it waits on.** After a successful integrate, `spine status --diagnose` must not report plain `running`. When the engine is genuinely still busy, the headline names the activity (for example "engine collecting gate evidence (full test suite)") and the suggested command stays a bounded `spine wait`.

## Dependencies

- **None**

## Context to Read First

- `src/batch/lifecycle-archive.mjs` — `reloadStateForTerminalWrite`, `journalHasIntegrateProgressSignals`, the `engine_finishing_land_loop` refusal
- `src/batch/post-merge-limbo.mjs` — `integrate.completed` detection, `engine_land_loop` source
- `src/batch/integrate.mjs` — where `integrate.completed` is journaled (around L408)
- `src/batch/diagnosis-tail-state.mjs` — `isPostIntegrateEngineLimbo`, `buildRunningTailHeadline`
- Closed regressions for history: #371, #379

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/lifecycle-archive.mjs`
- `src/batch/post-merge-limbo.mjs`
- `src/batch/diagnosis-tail-state.mjs`
- `src/batch/engine-lanes/**/*.mjs`
- `tests/batch/complete-after-integrate.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/batch/complete-after-integrate.test.mjs` |
| fileScopeMustChange | `tests/batch/complete-after-integrate.test.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/integrations/**` |
| artifactsMustExist | `tests/batch/complete-after-integrate.test.mjs` |

## Steps

### Step 0: Investigate

- [ ] Reproduce or trace the post-`task.completed` engine path when gate approve + integrate run externally; record the blocking activity with file:line in STATUS
- [ ] GitNexus impact (upstream) on every function you plan to change; record risk in STATUS and stop to amend this PROMPT if any is HIGH/CRITICAL
- [ ] `rg -l 'engine_finishing_land_loop|batch_state_changed_during_terminal_write|isPostIntegrateEngineLimbo' tests/` — list hits; each one that asserts behavior you change joins the Contract run (amend `testCommand` in Amendments)

### Step 1: Fix the hand-off

- [ ] Detached mode: `integrate` → `batch complete` succeeds without an intervening `spine wait`, or completes within a bounded wait that the command performs itself (≤ 60 s)
- [ ] #371/#379 protections remain: a live engine mid terminal write is never archived over

### Step 2: Diagnosis headline

- [ ] After `integrate.completed`, diagnosis is not plain `running`; a busy engine is named with its activity and a bounded wait command

### Step 3: Tests

- [ ] `tests/batch/complete-after-integrate.test.mjs`: integrate journaled + orch ancestor of base + live engine busy → `batch complete` succeeds (or the bounded path) and diagnosis names the activity
- [ ] Negative case: engine mid terminal write still yields the pending refusal

### Step 4: Testing & Verification

- [ ] Run Contract `testCommand` (plus any amended test files) — exit 0
- [ ] Touched `src/batch/*.mjs` files stay ≤ 500 lines (`wc -l`)

### Step 5: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — land-loop section, if it tells operators to `spine wait` between integrate and complete

## Completion Criteria

- [ ] `integrate` → `batch complete` works without an intervening `wait` in detached mode
- [ ] When the engine is genuinely slow, diagnosis says what it is waiting on
- [ ] Scoped tests green

## Git Commit Convention

- `fix(SP-977): complete Step N — description`
- `test(SP-977): description`

## Do NOT

- Remove the #371/#379 refusal paths without an equivalent guard
- Edit `src/batch/engine.mjs` unless Step 0 proves the fix belongs there (record why in STATUS)
- Push any `src/batch/*.mjs` file over the 500-line LOC cap
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)

**Contract `testCommand` amended (Step 0, test-hit list):** two existing regression tests assert the superseded #379 pending behavior for the land-complete state and were updated; per the Step 0 rule they join the Contract run:

```
npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/batch/complete-after-integrate.test.mjs tests/batch/batch-complete-engine.test.mjs tests/batch/late-finalize-after-complete.test.mjs
```

(`tests/batch/abort.test.mjs`, `tests/batch/lifecycle.test.mjs` also matched the `rg` but assert dismiss/abort behavior that is unchanged — the new path is opt-in via `allowIntegrateLandedFinalize`, passed only by `completeBatch` — so they are not added.)

**Do NOT amendment:** `src/batch/engine.mjs` untouched — Step 0 proved the blocking activity is gate evidence collection inside `openIntegrateGate`, and the safe fix lives in the terminal-write module (`lifecycle-archive.mjs`), not the engine.
