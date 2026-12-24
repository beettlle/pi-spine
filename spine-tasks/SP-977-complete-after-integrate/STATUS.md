# SP-977: batch complete works right after integrate — Status

**Current Step:** Done
**Status:** ✅ All steps complete
**Last Updated:** 2026-12-24
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** M

---

### Step 0: Investigate
**Status:** ✅ Complete

- [x] Reproduce or trace the post-`task.completed` engine path when gate approve + integrate run externally; record the blocking activity with file:line in STATUS
- [x] GitNexus impact (upstream) on every function you plan to change; record risk in STATUS and stop to amend this PROMPT if any is HIGH/CRITICAL
- [x] `rg -l 'engine_finishing_land_loop|batch_state_changed_during_terminal_write|isPostIntegrateEngineLimbo' tests/` — list hits; each one that asserts behavior you change joins the Contract run (amend `testCommand` in Amendments)

**Blocking activity trace (what the engine is doing after the last `task.completed`):**

1. The engine reaches its land-loop finalize: `finalizeBatchForIntegrate` (`src/batch/post-merge-limbo.mjs:296-311`) clears the engine PID and saves state **while phase is still `running`**, then calls `openIntegrateGateAfterBatchComplete` → `openIntegrateGate` (`src/batch/gate.mjs:105`).
2. `openIntegrateGate` saves the pending gate record and journals `gate.opened` (`src/batch/gate.mjs:126-135`), then synchronously runs `collectExtendedEvidenceBundle` (`src/batch/gate.mjs:148` → `src/batch/gate-evidence-collect.mjs:118-155`): the full test suite plus optional build/coverage/review commands via `runEvidenceCommand`. For a real suite this is the 30+ minute #463 window.
3. During the whole window the on-disk state stays `phase: "running"` with **no recorded engine PID** (cleared in step 1 per #198) while the engine process is alive — exactly the state operators saw (`Phase: running`, engine PID alive via ps, log ends at `task.completed`).
4. Host `spine gate approve` journals `gate.approved`; host `spine integrate` fast-forwards/plumbs orch into base and journals `integrate.completed` (`src/batch/integrate.mjs:381-389`).
5. `spine batch complete` → `completeBatch` (`src/batch/lifecycle.mjs:280`): the pre-lock `readAliveBatchEnginePid` check passes (PID cleared), reconcile passes `allowed` (all tasks succeeded + orch merged), then the in-lock `reloadStateForTerminalWrite` active-phase branch (`src/batch/lifecycle-archive.mjs:155-186`) sees phase `running` ∈ `ACTIVE_RESUME_PHASES`, no recorded PID, and `journalHasIntegrateProgressSignals` true → `landLoopPending()` → `engine_finishing_land_loop` refusal (`src/batch/lifecycle-archive.mjs:163-172`). Repeated for the whole evidence window.
6. Diagnosis misses too: `reconcile-batch.mjs:381-384` derives `engineStillRunning` **only** from the recorded PID, which is cleared, so `isPostIntegrateEngineLimbo` (`src/batch/diagnosis-tail-state.mjs:52`) returns false and the `running` headline falls through to plain "Batch … is running".

**Fix choice (Mission item 2): `spine batch complete` finishes the land loop itself** (the second, smaller-safe option). Rationale:

- Option A (engine polls and skips evidence) cannot meet the ≤ 60 s bound: the long pole is a single synchronous `runEvidenceCommand` (full test suite) inside `collectExtendedEvidenceBundle`; skipping can only happen between commands, and editing the gate/evidence flow reaches outside the scoped lifecycle modules.
- Option B is contained in `reloadStateForTerminalWrite` (already scoped), is opt-in per action (`allowIntegrateLandedFinalize`, passed only by `completeBatch`), and is safe because the engine's redundant post-archive work is already guarded: `evaluateBatchStateWriteGuard` rejects post-archive writes (`archived_batch_resurrection`, `src/batch/state-guards.mjs:77-117`) and `finalizeBatchForIntegrate` journals `batch.late_finalize_skipped` instead of resurrecting (#293 / SP-790, `src/batch/post-merge-limbo.mjs:316-340`). `saveSpineBatchState` runs under the same global batch-state lock, so archive vs engine-save is serialized — no torn write.
- New-path safety conditions (all must hold, evaluated in-lock): `gate.opened` + `integrate.completed` journaled (engine reached finalize — no further waves/tasks; host landed the merge), no recorded engine PID (live or dead — #371/#379 handling untouched for recorded PIDs), every task terminal-success on the reloaded snapshot, and a fresh git probe `merge-base(orch, base) == rev-parse(base)` proving the merge is still on base right now.

**GitNexus impact (upstream, all LOW — no HIGH/CRITICAL, no PROMPT amendment needed):**

- `reloadStateForTerminalWrite` ← 3 callers: `completeBatch.inLock`, `dismissBatch.inLock` (lifecycle.mjs), `abortBatch.inLock` (abort.mjs). Change is opt-in (new `allowIntegrateLandedFinalize` flag, default false) → dismiss/abort behavior unchanged.
- `completeBatch` ← `runSequenceWaveLandLoop` (sequence-wait.mjs), `runBatchComplete` (cli/batch-complete.mjs).
- `buildRunningTailHeadline` ← `buildHeadline` (diagnosis.mjs); `buildSuggestedCommand` ← `buildDiagnosisOutput`; `buildReconcileDiagnosisContext` ← `reconcileBatch`. All additive ctx branches.

**Test hit list (`rg -l …`):** `tests/batch/abort.test.mjs`, `tests/batch/batch-complete-engine.test.mjs`, `tests/batch/late-finalize-after-complete.test.mjs`, `tests/batch/lifecycle.test.mjs`.

- `abort.test.mjs`, `lifecycle.test.mjs`: assert generic mid-write refusal / dismiss behavior — unchanged by the opt-in flag → not amended.
- `batch-complete-engine.test.mjs`: #371 live/dead-PID and PID-less-no-signals refusal tests keep passing (recorded PID / missing signals / no opt-in); **one test breaks**: "completeBatch reports pending … while finalize holds a PID-less active state (#379)" asserts the exact #463 state that now succeeds → updated + added to Contract run.
- `late-finalize-after-complete.test.mjs`: **test 1 breaks** ("first complete after integrate reports pending during the finalize window…") — asserts the same #463 state → updated + added to Contract run.

**Amendment:** Contract `testCommand` extended with the two updated regression files (see Amendments).

---

### Step 1: Fix the hand-off
**Status:** ✅ Complete

- [x] Detached mode: `integrate` → `batch complete` succeeds without an intervening `spine wait`, or completes within a bounded wait that the command performs itself (≤ 60 s)
- [x] #371/#379 protections remain: a live engine mid terminal write is never archived over

**Implementation:** `reloadStateForTerminalWrite` gained opt-in `allowIntegrateLandedFinalize` (`src/batch/lifecycle-archive.mjs`): when the in-lock reloaded state is active but `gate.opened` + `integrate.completed` are journaled, no engine PID is recorded (live or dead), all tasks are terminal-success, and `git merge-base orch base == rev-parse base` still holds, it stamps the snapshot terminal (`phase: completed`, `endedAt`), journals `batch.land_loop_finalized` once (`source: host_batch_complete`), and returns it for archiving. `completeBatch` passes the flag (`src/batch/lifecycle.mjs:440`). Verified: complete succeeds immediately (no bounded wait needed — 0 s, well under 60 s); recorded live PID → #371 pending; recorded dead PID → hard refusal; running task or unconfirmable ancestry → #379 fallback pending, nothing archived; engine's post-archive finalize stays `archived_batch_resurrection`-rejected + `batch.late_finalize_skipped` (#293).

---

### Step 2: Diagnosis headline
**Status:** ✅ Complete

- [x] After `integrate.completed`, diagnosis is not plain `running`; a busy engine is named with its activity and a bounded wait command

**Implementation:** `isPostIntegrateEvidenceTail` + `buildPostIntegrateEvidenceTailHeadline` in `src/batch/diagnosis-tail-state.mjs` (checked first in `buildRunningTailHeadline`, before the live-PID limbo). `buildReconcileDiagnosisContext` (`src/batch/reconcile-diagnosis-context.mjs`) derives `integrateCompleted` from the journal events reconcile already read. `buildSuggestedCommand` returns the bounded `spine wait --until completed --timeout 5m`; `buildAlternatives` offers `spine batch complete`. Verified end-to-end via `reconcileBatch`: headline `engine collecting gate evidence (full test suite) after integrate — land work is merged; complete the batch or wait for the engine`.

---

### Step 3: Tests
**Status:** ✅ Complete

- [x] `tests/batch/complete-after-integrate.test.mjs`: integrate journaled + orch ancestor of base + live engine busy → `batch complete` succeeds (or the bounded path) and diagnosis names the activity
- [x] Negative case: engine mid terminal write still yields the pending refusal

**Tests:** new `tests/batch/complete-after-integrate.test.mjs` (6 tests: E2E complete-after-integrate; #293 late-finalize guard on the new path; diagnosis naming + predicate pins; #371/#379 refusal preservation incl. live-PID, dead-PID, running-task, stale-ancestry; approve-only #379 pending; dismiss scope pin). Updated two regression tests that asserted the superseded #379 pending for the land-complete state (`batch-complete-engine.test.mjs`, `late-finalize-after-complete.test.mjs`) — both added to the amended Contract run. All preserved refusal tests still pass.

---

### Step 4: Testing & Verification
**Status:** ✅ Complete

- [x] Run Contract `testCommand` (plus any amended test files) — exit 0
- [x] Touched `src/batch/*.mjs` files stay ≤ 500 lines (`wc -l`)

**Contract run (amended, foreground):** `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/batch/complete-after-integrate.test.mjs tests/batch/batch-complete-engine.test.mjs tests/batch/late-finalize-after-complete.test.mjs` → **exit 0** (lint clean, both tsconfig projects clean, 27 tests pass).

**Adjacent regression sweep (all exit 0):** `lifecycle.test.mjs`, `abort.test.mjs`, `cli/spine-wait-diagnosis.test.mjs`, `diagnosis-suggested-command.test.mjs`, `reconcile-light-cache.test.mjs`, `evidence.test.mjs`, `diagnosis.test.mjs`, `reconcile.test.mjs`, `macro-phase-active.test.mjs`, `dashboard/ui-contract.test.mjs`, `cli/wait.test.mjs`, `quota-fallback-clear.test.mjs`, `status-json-progress.test.mjs`.

**LOC caps:** lifecycle-archive 418, lifecycle 496, diagnosis-tail-state 172, diagnosis-suggested-command 202, diagnosis-alternatives 92, diagnosis 340, reconcile-diagnosis-context 117 — all ≤ 500.

**Graph change analysis note:** this fresh lane worktree has no `.gitnexus` index and `detect-changes` requires a registered repo (MCP: repo not registered; registered sibling lanes fail `git ENOENT`; `npx gitnexus detect-changes` same). Substituted with (a) per-symbol upstream impact on all five changed functions (Step 0, all LOW) and (b) the closed change enumeration: 7 src files, +211/−1 (see Execution Log). Reviewers can re-run `analyze` + `detect-changes` on the merged branch.

---

### Step 5: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

**Completion criteria:** integrate → batch complete works without an intervening wait in detached mode (new E2E test); diagnosis names the activity + bounded wait when the engine is slow (E2E reconcile test); scoped + amended tests green (contract exit 0). Runbook land-loop section updated. `src/batch/engine.mjs`, `.spine/`, `AGENTS.md`, `CLAUDE.md`, `.gitnexus/` untouched.

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| `docs/adoption/operator-runbook.md` "First complete after integrate" section documented the superseded #379 pending window; rewritten for #463 per Documentation Requirements "Check If Affected" (out-of-File-Scope edit, directed by PROMPT) | Accepted | `docs/adoption/operator-runbook.md` |
| Engine PID is cleared BEFORE gate open (#198) while phase stays `running` through the whole evidence window — diagnosis `engineStillRunning` (derived only from the recorded PID) can never see this limbo | Traced (Step 0) | `src/batch/post-merge-limbo.mjs:307-311`, `src/batch/reconcile-batch.mjs:381-384` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-24 | Step 0 trace + impact + test-hit list | Commit ad074cd8 |
| 2026-12-24 | Step 1 land-complete close path | Commit 5e381862 |
| 2026-12-24 | Step 2 evidence-tail diagnosis | Commit db143b7b |
| 2026-12-24 | Step 3 tests (new + 2 updated regressions) | Commit a725e772 |
| 2026-12-24 | Step 4 contract + adjacent suites + LOC | Commits a2dbca35; contract exit 0 |
