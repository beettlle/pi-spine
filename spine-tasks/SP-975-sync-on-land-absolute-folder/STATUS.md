# SP-975: Sync on land resolves absolute taskFolder — Status

**Current Step:** Done
**Status:** 🔄 In Progress
**Last Updated:** 2026-12-24
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `collectIssueLinksFromTasks` (upstream); record callers in STATUS
- [x] Confirm from `src/batch/` code (or a real `.spine/runtime/*/archive/batch-state.json`) that `taskFolder` is absolute; record the evidence in STATUS

**Impact (upstream, risk LOW):** depth 1 `syncIssuesOnLand` (same file) → depth 2 `syncIssuesAfterIntegrate` (same file) → depth 3 `integrateOrchToBase` (`src/batch/integrate.mjs`). Modules affected: Issues (direct), Batch (indirect).

**taskFolder is absolute — evidence:**
- `src/tasks/packet/discover.mjs` L81: `folderPath = path.join(tasksRoot, entry.name)`; `tasksRoot` comes from `resolveTasksRootPath` (`src/config/env-overrides.mjs` L108–117) which returns `path.normalize(tasksRoot)` for absolute config values or `path.join(projectRoot, tasksRoot)` — absolute either way.
- `src/batch/engine-lanes/queue.mjs` `buildTasksAndLanesFromPlan`: batch state tasks are stamped `taskFolder: entry?.folderPath ?? null` (folderPath from discovery, absolute).
- Real archive: `~pi-spine/.spine/runtime/20260725T213740/archive/batch-state.json` → `taskFolder: "/Users/cdelgado/Documents/github/pi-spine/spine-tasks/SP-687-quota-probe-cli-wiring"` (absolute).

---

### Step 1: Fix path resolution
**Status:** ✅ Complete

- [x] PROMPT path resolves correctly for absolute `taskFolder`, relative `taskFolder`, and missing `taskFolder` (falls back to `taskId`)

`collectIssueLinksFromTasks` now builds the PROMPT path with `path.resolve(tasksRoot, folder, "PROMPT.md")` — absolute `folder` wins, relative resolves against tasksRoot, and missing `taskFolder` still falls back to `taskId`.

---

### Step 2: Tests
**Status:** ✅ Complete

- [x] Unit tests for all three `taskFolder` shapes
- [x] End-to-end test: absolute `taskFolder` + `Closes #N` Mission + stubbed `gh` runner → comment and close calls for `#N`, no `issues.sync_failed`

Regression check: reverting to `path.join` makes exactly the two new `#460` tests fail (unit + e2e); with `path.resolve` all 26 tests in the file pass.

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] Run Contract `testCommand` — exit 0

Foreground run: `npm run lint` clean, `npm run typecheck` clean, `SPINE_WORKER_STUB=1 node --test --test-reporter=dot` over the three scoped issue test files — 53 tests, all pass, EXIT=0.

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

Runbook check: `docs/adoption/operator-runbook.md` documents `syncOnLand` setup/validation but not the `prompt_unreadable` failure — per PROMPT, no doc update required.

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Engine batch state stores `taskFolder` as an absolute path (`discoverTasks.folderPath` ← absolute `resolveTasksRootPath`); confirmed in archived `batch-state.json` | Resolved by the fix | `STATUS.md` Step 0 evidence |
| `path.resolve(tasksRoot, folder, "PROMPT.md")` handles absolute, relative, and missing (taskId fallback) shapes | Fix applied | `src/integrations/issues/sync-on-land.mjs` L99 |
| Old `path.join` doubled absolute `taskFolder` → `prompt_unreadable` skip + `issues.sync_failed`; reverting the fix reproduces exactly the two new `#460` test failures | Regression-verified | `tests/integrations/issues/sync-on-land.test.mjs` |
| Upstream impact of `collectIssueLinksFromTasks` is LOW: `syncIssuesOnLand` → `syncIssuesAfterIntegrate` → `integrateOrchToBase` (`src/batch/integrate.mjs`, untouched) | Noted | GitNexus impact, Step 0 |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight (impact + absolute taskFolder evidence) | Committed 8b3b945c |
| 2026-12-27 | Step 1 path-resolution fix | Committed 1b7b281b |
| 2026-12-27 | Step 2 tests + regression check | Committed 5a1bb23f |
| 2026-12-27 | Step 3 Contract testCommand | exit 0, 53 tests pass |
| 2026-12-27 | Step 4 delivery | `.DONE` created |
