# SP-976: Worker usage sidecar never fails a done task — Status

**Current Step:** Complete
**Status:** ✅ Complete — awaiting engine review
**Last Updated:** 2026-12-24
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on the lane-commit function that returns `GitignoredDirtyWorktree` (upstream); record callers and risk in STATUS
- [x] Find out why the SP-881 sanitize re-clean did not remove the sidecar in SP-966 (it was rewritten after sanitize, or sanitize skips it); record the finding in STATUS

---

### Step 1: Sidecar filter in lane commit
**Status:** ✅ Complete

- [x] Sidecar-only gitignored dirt returns `ok: true, committed: false`; mixed sidecar plus a real ignored path still fails closed and lists only the real path

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] `tests/batch/lane-commit-worker-usage-sidecar.test.mjs`: temp git repo with a gitignored, untracked `spine-tasks/SP-1-x/worker-usage.json` → no failure; plus a real ignored path → fails and excludes the sidecar from the listed paths
- [x] Run Contract `testCommand` — exit 0
- [x] `src/batch/lane-commit.mjs` stays ≤ 500 lines (`wc -l`)

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus impact on `commitLaneWorktree` (upstream, depth 3): risk **LOW**, 11 impacted nodes. Direct callers: `commitLaneAndValidateWorktree` (src/batch/engine-lanes/commit.mjs), `markTaskCompleteFromDisk` + `runResumedTaskOnLane` (src/batch/resume-multi-lanes.mjs), `resumeBatch` (src/batch/resume.mjs). Depth 2: `runNonMatrixTaskOnLane`, `runMatrixTaskOnLane`, `makeResumableRun`, `run`. Depth 3: `runTaskOnLane`, `runMatrixTaskForResume`, `executeResumeWave`. All callers consume the structured result; filtering sidecars out of `gitignoredPaths` only converts a fail branch into an `ok, committed:false` branch — no caller inspects `gitignoredPaths` on success. | Recorded | src/batch/lane-commit.mjs |
| SP-966 root cause (why SP-881 re-clean missed the sidecar): two compounding factors. (1) `sanitizeGitignoredArtifactsBeforeLaneCommit` cleans only roots from `listGitignoredArtifactRoots`, but `gitignoredArtifactRootForPath` (src/batch/lane-dirty-check.mjs) has **no `worker-usage.json` branch** — it returns `null` for the sidecar, so `listGitignoredArtifactRoots` (requires non-null root) drops it and `git clean -fdX -- <root>` never targets it. The re-clean at src/batch/lane-commit.mjs L358 is therefore a no-op for the sidecar; re-list still contains it → fail-closed `GitignoredDirtyWorktree`. (2) Timing: the runner rewrites the sidecar **after** the worker exits (`bin/spine-worker-runner.mjs` L365–372), immediately before lane commit — so even a successful in-worker clean would be undone. Fix belongs in the lane-commit decision, as PROMPT specifies (SP-992 handles recovery commands). | Recorded | src/batch/lane-dirty-check.mjs, bin/spine-worker-runner.mjs |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight: impact analysis + sanitize root-cause investigation | Both findings recorded; Step 0 complete |
| 2026-12-27 | Step 1: filtered `isWorkerUsageSidecarPath` from `gitignoredPaths` (initial set + post-sanitize re-list) in `commitLaneWorktree`; sidecar-only dirt now returns `ok:true, committed:false`; sidecar retained in `skippedGitignoredPaths` for observability | GitNexus detect_changes: 1 changed symbol, 0 affected processes, low risk |
| 2026-12-27 | Step 2: added `tests/batch/lane-commit-worker-usage-sidecar.test.mjs` (sidecar-only → ok; sidecar + `scratch-notes.log` → fail-closed listing only the real path). Fixture note: task folder must be pre-committed (worker state) so porcelain stays empty and the sidecar appears only in `git ls-files -o -i` — mirrors SP-966 | Contract testCommand exit 0 (lint, both typechecks, 20 dot tests); lane-commit.mjs 438 ≤ 500 lines |
| 2026-12-27 | Step 3: delivery — documentation requirements None; all completion criteria met | `.DONE` created |
