# SP-987: Honor external gates and holds in `spine plan` — Status

**Current Step:** Step 3
**Status:** 🔄 In Progress
**Last Updated:** 2026-12-24
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `buildPlan` and `formatPlanHuman` (upstream); record risk in STATUS and stop to amend if any is CRITICAL — both **LOW**, no CRITICAL
- [x] `rg -l 'buildPlan\(' tests/ src/ bin/` — callers recorded (see Discoveries D1/D2)

---

### Step 1: buildPlan and helper
**Status:** ✅ Complete

- [x] `externalGates` removes held tasks and emits `plan.held`; fail-closed `no_resolver`; plans without refs/holds unchanged
- [x] `loadExternalGates` used by `bin/spine-plan.mjs`

---

### Step 2: Output
**Status:** ✅ Complete

- [x] Human "Held (external gate)" section as specified

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `tests/planner/external-gates-plan.test.mjs` (injected resolver): open issue held, dependent held, closed issue planned, manual hold, refs without resolver held, no-gates baseline deep-equal, human section text
- [ ] Run Contract `testCommand` — exit 0

---

### Step 4: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| D1: `buildPlan` upstream impact — LOW risk. Direct callers: `startBatch` (src/batch/engine.mjs), `buildSequencePlan` (src/batch/sequence-plan.mjs), `runPreflightPlanCheck` (src/config/preflight/integrate-plan.mjs), `runSpinePlan` (bin/spine-plan.mjs). Depth 2–3: runSpineSequence, runBatchPreflight, runDetachedStartPreflight, runSequence. | No amend needed | GitNexus impact, Step 0 |
| D2: PROMPT names gate wiring for `bin/spine-plan.mjs` (here) and SP-996 (startBatch, buildSequencePlan), but a 4th source caller exists: `runPreflightPlanCheck` (integrate-plan.mjs). It gets no `externalGates`, so fail-closed `no_resolver` applies there too — acceptable: it is a plan-read check, not dispatch; ref-declaring tasks were never dispatched by preflight. | Recorded; not wired here (out of SP-987 mission) | Step 0 census |
| D3: No PROMPT.md in repo `spine-tasks/` declares the literal `**Blocked Until Closed:**` header (rg exit 1), so repo plans/sequence runs are byte-identical before and after this change. | Confirms byte-identical guarantee | Step 0 |
| D4: `plan.held` is present iff gates were evaluated (any declared ref, hold, or holdsError); empty array = evaluated, nothing held. `scope.taskIds`/`plan.tasks` keep held tasks; only waves exclude them. Soft-edge block intentionally untouched — prefer edges naming a held task already report honored when an endpoint has no wave position (pre-existing semantics). | Design decision | Step 1 |
| D5: `bin/spine-plan.mjs` does not forward `projectRoot` into `buildPlan` — only the gates loader uses it (holds file + `gh` cwd), so loc-capstone preflight root derivation from `tasksRoot` is unchanged. | Design decision | Step 1 |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0: GitNexus impact buildPlan/formatPlanHuman upstream; caller census via rg | LOW/LOW risk; callers D1/D2; no CRITICAL — proceed |
| 2026-12-27 | Step 1: externalGates param in buildPlan; held removed from waves; external-gates-load.mjs; bin wiring | 28 planner tests pass (external-gates, integration, soft-edges-plan, pending-scope) |
| 2026-12-27 | Step 2: formatPlanHuman "Held (external gate)" section, omitted when nothing held | format-plan + plan-output-weights tests pass (9/9) |
