# Release manifest — v2.36.1

**Created:** 2026-12-02
**Current version:** 2.36.0
**Target version:** v2.36.1
**Bump type:** patch
**Profile:** patch
**Operator approved scope:** yes (2026-12-02, operator request: quick patch release addressing #397)
**Worker model pin:** not applicable (fix applied directly on `main`; no spine batch run)
**Agent pin override:** none

---

## Regression analysis (#397)

- **Symptom:** `spine batch retry <taskId>` rejects with `lane 2 lists task SP-056 not assigned to that lane`.
- **Validator:** `src/batch/state-guards.mjs` (unchanged since v2.35.0). It requires each `lanes[].taskIds` entry to match a task whose `laneNumber` equals that lane.
- **Trigger (new in v2.36.0):** SP-899 (`376bfd75`) moved resume onto the slot pool. `src/batch/resume-multi-queue.mjs` rebinds `task.laneNumber` to the dispatch slot but never updates `lane.taskIds`. The fresh-start path (SP-898, `49318208`) already moved both sides via `applyVlSlotLaneBinding`.
- **Reproduced:** setting `task.laneNumber` alone on a plan-time lane-2 task yields the exact #397 error from `validateBatchState`.

## Composition audit

| Bucket | Selected | Profile limit | Status |
|--------|----------|---------------|--------|
| Documentation | 0 | 1–2 | WARN: #395, #389 deferred (operator scoped this release to #397) |
| Bug fixes | 1 (#397) | 3–5 | WARN: below band; operator scoped the patch |
| Enhancements | 0 | 0 | PASS |
| **Total changes** | 1 fix | 5–8 | PASS |

**Profile audit:** PASS with operator override (scope set by operator request)

---

## Dependency drift

| Check | Result |
|-------|--------|
| `npm outdated` | `@earendil-works/pi-coding-agent` 1.5.2 → 1.7.0 (wanted = latest); `@types/node` 22.20.4 → 22.20.7; `eslint` 10.15.0 → 10.16.0; `globals`, `typebox`, `typescript` (6.0.3 → 7.0.2 major) |
| `npm audit` highs/criticals | 3 critical, 1 high (transitive: `@earendil-works/pi-coding-agent`/`pi-mcp`, `cross-spawn` 7.0.0–7.0.6, `minimatch` 7.4.0–11.0.7) |
| Action | **deferred:** only audit-suggested fix is `npm audit fix --force`, a semver-major downgrade of `pi-coding-agent` to 1.4.0. Not S-sized. Needs operator decision and separate verification. |

---

## Selected tasks

| Task | Issue | Bucket | Size | Title | Notes |
|------|-------|--------|------|-------|-------|
| direct fix (no SP-*) | #397 | bug | S | Keep lane `taskIds` in sync on resume slot rebind | Partial: no `Closes` keyword; close after publish sweep |

**Deferred:** #395 (docs), #389 (docs), dependency audit findings above.

---

## Changes

- `src/batch/engine-scope.mjs`: new exported `rebindTasksToLane`; `applyVlSlotLaneBinding` delegates to it (running-task guard and journal/save unchanged).
- `src/batch/resume-multi-queue.mjs`: resume slot bind calls `rebindTasksToLane`.
- `tests/batch/lane-rebind-task-ids.test.mjs`: new unit tests.
- `tests/batch/resume-concurrent.test.mjs`: resume test now asserts lane `taskIds` and `validateBatchState` after rebind. Fails on v2.36.0 code.

## Publish checklist

- [x] Release-scoped change on `main` committed
- [x] `npm run release:check` exit 0 (3498 tests pass, 0 fail; line coverage 91.47% vs 77% minimum)
- [x] `git push origin main` (`e2c745b7`)
- [x] CI workflow green on `HEAD` ([46978049852](https://github.com/beettlle/pi-spine/actions/runs/46978049852))
- [x] Operator approves publish (bump to 2.36.1 + tag `v2.36.1` @ `0521ed48`)
- [x] `release.yml` stage green ([46988135884](https://github.com/beettlle/pi-spine/actions/runs/46988135884)); 2FA approve; `npm view pi-spine version` = 2.36.1
- [x] Post-publish smoke OK; global `spine` v2.36.1
- [ ] Close #397 (final sweep)
