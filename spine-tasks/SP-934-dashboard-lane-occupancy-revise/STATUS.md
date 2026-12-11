# SP-934: dashboard lane occupancy during REVISE — Status

**Current Step:** Complete
**Status:** ✅ Done — awaiting engine plan review (RL 1)
**Last Updated:** 2026-12-11
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Reproduce idle REVISE case
- [x] Locate occupancy drop path

---

### Step 1: Occupancy honesty
**Status:** ✅ Complete

- [x] Keep task id/title during REVISE/verify
- [x] Surface activity phase
- [x] Add tests

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] lint
- [x] typecheck
- [x] Contract testCommand

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged
- [x] Create .DONE

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Occupancy drop root cause: `computeRunningTaskIdForLane` required wave membership AND batch-state `status === "running"`. Mid-REVISE drift (batch-state `succeeded` after `task.completed` heal / resume fast-path, or task missing from wave slice) resolved `runningTaskId: null` → `resolveLaneActivityPhase` early-returned idle. Reproduced pre-fix: drifted-`succeeded` REVISE lane rendered `status: completed`, `runningTaskId: null`, `activityPhase: idle`. | Fixed | `src/dashboard/snapshot-lanes.mjs` |
| Journal REVISE timeline is the occupancy source of truth: newest lane-scoped decisive event `review.started` (open) / `review.completed` verdict REVISE / `lane.completed` phase `*_rework` → occupied; APPROVE/PASS verdict, `review.exhausted`, `review.failed`, `task.completed`, plain `lane.completed`, `lane.committed` → not occupied. Heartbeats/non-decisive events skipped during the backwards walk; task id must be lane-assigned to prevent cross-lane leaks. | Implemented | `resolveLaneReviseReworkTaskId` |
| `workerPhase: "subprocess"` (long gate subprocess, e.g. xcodebuild) was unmapped in `resolveLaneActivityPhase` and mislabeled `worker`. Now its own honest `subprocess` phase (label "subprocess"); command already surfaces in the heartbeat column via `enrichLaneRowsWithSubprocessHeartbeat`. | Fixed | `ACTIVITY_PHASE_LABELS` + phase resolution |
| Fallback order in `computeRunningTaskIdForLane`: wave-scoped → lane-assigned running-status task (covers empty/missed wave slice) → journal REVISE-rework occupancy. Terminal honesty preserved: closed pipelines stay `completed`/`idle` (regression test added); stall logic still reports `stale` when rework heartbeats stop. | Implemented | `src/dashboard/snapshot-lanes.mjs` |
| `dashboard.js` needed no change: Running cell renders `runningTaskId` from the lane-table VM and title lookup (`runningTitleById` from raw snapshot lanes) resolves the fallback id automatically. | No-op | `src/dashboard/public/dashboard.js` |
| Out of scope per PROMPT Do-NOTs, left to follow-ups: empty-log reason copy (#347, SP-935), log-path/`lane logs` hint (#348, SP-936), VL waiter callout + packing explainer (#400 items 2–4). Dispatch/VL packing untouched. | Deferred | — |
| Full suite: HEAD 3649 tests / 3589 pass / 60 fail vs base `54581193` 3637 / 3577 / 60 fail — identical 60 pre-existing failures (batch startBatch/quota/adoption/spine-run dispatch fixtures, verified failing at base via `git checkout HEAD~1 -- src/ tests/`); +12 new tests all pass. `tests/spine-run.test.mjs` failures confirmed pre-existing on base directly. Import graph: no module outside `src/dashboard` imports the changed files. | Evidence | STATUS Notes |
| Runbook: no dedicated dashboard REVISE/verify occupancy section exists (only the #327 conflict-wait note at `docs/adoption/operator-runbook.md` ~line 865) — per PROMPT "prefer STATUS note", no docs change made. | Deferred | — |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-11 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-11 | Step 0 preflight | Repro: drifted-`succeeded` REVISE lane → idle/completed; wave-slice miss → idle; subprocess → "worker" label. Root cause located |
| 2026-12-11 | Step 1 occupancy honesty | `resolveLaneReviseReworkTaskId` + fallbacks + subprocess phase; 12 tests added; 34 scoped tests green; committed `902ec066` |
| 2026-12-11 | Step 2 verification | lint ✓ · typecheck ✓ · Contract testCommand exit 0 · dashboard suite 147/147 ✓ · full-suite regression delta 0 (60 pre-existing on base and HEAD) |
| 2026-12-11 | Step 3 delivery | Discoveries logged; `.DONE` created |

---

## Blockers

*None*

---

## Notes

Verification evidence (all run in foreground, this session):

- `npm run lint` — exit 0 (`--max-warnings 0`).
- `npm run typecheck` — exit 0 (both tsconfig projects).
- Contract `testCommand` (`SPINE_WORKER_STUB=1 node --experimental-strip-types --test tests/dashboard/snapshot-lanes.test.mjs tests/dashboard/snapshot-lane-phase.test.mjs`) — exit 0, 34/34 pass (22 pre-existing + 12 new).
- Whole `tests/dashboard/` directory: 147/147 pass (covers server, view parity, ui-contract).
- Full suite `SPINE_WORKER_STUB=1 npm test`: HEAD 3649/3589/60-fail vs base `54581193` 3637/3577/60-fail (base run via temporary `git checkout HEAD~1 -- src/ tests/` in-lane, restored to HEAD `902ec066` after; both states committed, lane clean). The 60 failures are pre-existing batch dispatch/quota/adoption fixture failures unrelated to this change (zero regression delta; failing names include `startBatch`, quota-fallback hop, provider-quota classification, `spine-run` — the latter also verified failing on base in isolation).
- `scripts/worker-verify.sh` (typecheck + stub tests): typecheck passes; its test failures are the same pre-existing set above.
