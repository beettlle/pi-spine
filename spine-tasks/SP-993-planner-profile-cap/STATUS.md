# SP-993: Planner per-profile concurrency cap — Status

**Current Step:** Complete
**Status:** ✅ All steps complete
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `partitionReadySets` (upstream); record risk in STATUS
- [x] Confirm SP-980's policy predicate shape in `waves.mjs`; record how the profile cap plugs in

---

### Step 1: Config and enforcement
**Status:** ✅ Complete

- [x] `lanes.maxConcurrentByProfile` validates as specified; unset is valid
- [x] Cap splits violating ready-sets with `policy:profile:<name>`; unprofiled tasks uncapped

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] `tests/planner/policy-caps-profile.test.mjs`: `{ budget: 2 }` with three budget tasks → split with `policy:profile:budget`; unprofiled tasks uncapped; combined with `maxReviewLevel2`; no cap → baseline deep-equal; schema rejections (bad name, zero, non-integer); human output prints the reason
- [x] Run Contract `testCommand` — exit 0

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus impact `partitionReadySets` upstream (main-repo index; worktree not indexed): risk **LOW**, epistemic `exact`. Direct caller `buildPlan` (d1); `startBatch`, `buildSequencePlan`, `runPreflightPlanCheck` (d2); `runSpineSequence`, `runBatchPreflight` (d3). Deny-listed files (`src/batch/engine.mjs`, `src/batch/sequence-plan.mjs`) are indirect callers only — new `partitionReadySets` param defaults to null, so no caller changes needed. | Informational | GitNexus impact output, Step 0 |
| SP-980 predicate shape confirmed: `PolicyCap { reason, fits(chunkTaskIds, taskId, tasksById) }`; caps list built per `partitionReadySets` call by `buildReviewLevel2PolicyCaps`; `splitIntoPolicyGroups` closes a run on the first failing cap and the run's final chunk inherits `closedBy`. Profile cap plugs in as one `PolicyCap` per configured profile (`reason: 'policy:profile:<name>'`, `fits` counts chunk members with that profile), appended after the L2 caps; keys walked in sorted order for deterministic reason precedence. | Informational | `src/planner/waves.mjs` |
| `formatPlanHuman` already prints any chunk reason generically (`split: ${wave.chunkReason}` in `formatWaveSummaryLine`), so `policy:profile:<name>` renders readably with **no format-plan.mjs edit needed** — file-scope entry stays zero-diff. | Informational | `src/planner/format-plan.mjs` |
| Out-of-file-scope edit (advisory mode): `src/config/spine-config-load.mjs` — wire the new `validateLanesMaxConcurrentByProfileConfig` into `validateSpineConfig` (next to the existing lanes checks) so a malformed map fails at config load with a `suggestedCommand`, matching SP-980's load-time behavior. Not deny-listed; `fileScopeMustChange` trio still all change. | Accepted, noted per advisory scope | `src/config/spine-config-load.mjs` |
| GitNexus `detect_changes` (scope all, main-repo index) reports zero changes — the lane worktree is not indexed, so per AGENTS.md the zero means "unseen, not unaffected". Treated as unresolved, mitigated by: pre-edit LOW/exact upstream impact, `node --check` on all four edited modules, and the Contract suite (lint + typecheck + 59 planner tests) exiting 0 in the foreground. | Accepted with mitigation | Step 3 verification |
| Combined-cap test expectation corrected during Step 2: `splitIntoPolicyGroups` starts a fresh run at the first breaching task, so the next run's first L2 task always fits — waves are `[PA-a], [PA-b, PC-c], [PC-d]`, not one wave per task. Implementation behavior confirmed correct; only the test's expected array was fixed. | Fixed test expectation | `tests/planner/policy-caps-profile.test.mjs` |
| Documentation Requirements are "None" (operator docs land in SP-988), so no docs updated. | Per PROMPT | — |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight: impact on `partitionReadySets` (LOW/exact), SP-980 shape confirmed | Committed 4bc7b29a |
| 2026-12-27 | Step 1: schema validator + load wiring + profile caps in waves.mjs + buildPlan plumbing | Committed f701bbdb |
| 2026-12-27 | Step 2: policy-caps-profile.test.mjs (17 tests) | Committed d4790452 |
| 2026-12-27 | Contract testCommand foreground: lint + typecheck + 6 planner test files | exit 0, 0 failures |
| 2026-12-27 | Step 3: STATUS finalized, `.DONE` created | Batch handoff |
