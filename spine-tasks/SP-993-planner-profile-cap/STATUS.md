# SP-993: Planner per-profile concurrency cap — Status

**Current Step:** Step 1
**Status:** 🔄 In Progress (Step 0 done)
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
**Status:** ⬜ Not Started

- [ ] `lanes.maxConcurrentByProfile` validates as specified; unset is valid
- [ ] Cap splits violating ready-sets with `policy:profile:<name>`; unprofiled tasks uncapped

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `tests/planner/policy-caps-profile.test.mjs`: `{ budget: 2 }` with three budget tasks → split with `policy:profile:budget`; unprofiled tasks uncapped; combined with `maxReviewLevel2`; no cap → baseline deep-equal; schema rejections (bad name, zero, non-integer); human output prints the reason
- [ ] Run Contract `testCommand` — exit 0

---

### Step 3: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus impact `partitionReadySets` upstream (main-repo index; worktree not indexed): risk **LOW**, epistemic `exact`. Direct caller `buildPlan` (d1); `startBatch`, `buildSequencePlan`, `runPreflightPlanCheck` (d2); `runSpineSequence`, `runBatchPreflight` (d3). Deny-listed files (`src/batch/engine.mjs`, `src/batch/sequence-plan.mjs`) are indirect callers only — new `partitionReadySets` param defaults to null, so no caller changes needed. | Informational | GitNexus impact output, Step 0 |
| SP-980 predicate shape confirmed: `PolicyCap { reason, fits(chunkTaskIds, taskId, tasksById) }`; caps list built per `partitionReadySets` call by `buildReviewLevel2PolicyCaps`; `splitIntoPolicyGroups` closes a run on the first failing cap and the run's final chunk inherits `closedBy`. Profile cap plugs in as one `PolicyCap` per configured profile (`reason: 'policy:profile:<name>'`, `fits` counts chunk members with that profile), appended after the L2 caps; keys walked in sorted order for deterministic reason precedence. | Informational | `src/planner/waves.mjs` |
| `formatPlanHuman` already prints any chunk reason generically (`split: ${wave.chunkReason}` in `formatWaveSummaryLine`), so `policy:profile:<name>` renders readably with **no format-plan.mjs edit needed** — file-scope entry stays zero-diff. | Informational | `src/planner/format-plan.mjs` |
| Out-of-file-scope edit (advisory mode): `src/config/spine-config-load.mjs` — wire the new `validateLanesMaxConcurrentByProfileConfig` into `validateSpineConfig` (next to the existing lanes checks) so a malformed map fails at config load with a `suggestedCommand`, matching SP-980's load-time behavior. Not deny-listed; `fileScopeMustChange` trio still all change. | Accepted, noted per advisory scope | `src/config/spine-config-load.mjs` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
