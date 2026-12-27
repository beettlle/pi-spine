# SP-987: Honor external gates and holds in `spine plan` — Status

**Current Step:** Complete
**Status:** ✅ All Steps Complete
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
**Status:** ✅ Complete

- [x] `tests/planner/external-gates-plan.test.mjs` (injected resolver): open issue held, dependent held, closed issue planned, manual hold, refs without resolver held, no-gates baseline deep-equal, human section text — plus holdsError, loadExternalGates disk cases, and a `runSpinePlan` e2e (gitlab ref — never spawns `gh`)
- [x] Run Contract `testCommand` — exit 0 (lint ✓, typecheck ✓, scoped tests 38→40 pass)

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| D1: `buildPlan` upstream impact — LOW risk. Direct callers: `startBatch` (src/batch/engine.mjs), `buildSequencePlan` (src/batch/sequence-plan.mjs), `runPreflightPlanCheck` (src/config/preflight/integrate-plan.mjs), `runSpinePlan` (bin/spine-plan.mjs). Depth 2–3: runSpineSequence, runBatchPreflight, runDetachedStartPreflight, runSequence. | No amend needed | GitNexus impact, Step 0 |
| D2: PROMPT names gate wiring for `bin/spine-plan.mjs` (here) and SP-996 (startBatch, buildSequencePlan), but a 4th source caller exists: `runPreflightPlanCheck` (integrate-plan.mjs). It gets no `externalGates`, so fail-closed `no_resolver` applies there too — acceptable: it is a plan-read check, not dispatch; ref-declaring tasks were never dispatched by preflight. | Recorded; not wired here (out of SP-987 mission) | Step 0 census |
| D3: No PROMPT.md in repo `spine-tasks/` declares the literal `**Blocked Until Closed:**` header (rg exit 1), so repo plans/sequence runs are byte-identical before and after this change. | Confirms byte-identical guarantee | Step 0 |
| D4: `plan.held` is present iff gates were evaluated (any declared ref, hold, or holdsError); empty array = evaluated, nothing held. `scope.taskIds`/`plan.tasks` keep held tasks; only waves exclude them. Soft-edge block intentionally untouched — prefer edges naming a held task already report honored when an endpoint has no wave position (pre-existing semantics). | Design decision | Step 1 |
| D5: `bin/spine-plan.mjs` does not forward `projectRoot` into `buildPlan` — only the gates loader uses it (holds file + `gh` cwd), so loc-capstone preflight root derivation from `tasksRoot` is unchanged. | Design decision | Step 1 |
| D6: Contract `typecheck` failed at base HEAD — pre-existing SP-986 JSDoc bug in `src/planner/external-gates.mjs` (flat `@param` names against a destructured `params` object). Fixed with dotted `params.*` names. File is not deny-listed; advisory-scope edit. | Fixed (required for Contract exit 0) | Step 3 |
| D7: `tests/tasks/blocked-until-closed.test.mjs` (SP-984 file, outside the File Scope list) asserted pre-SP-987 behavior for a ref-declaring fixture; updated to the Mission's fail-closed semantics (task held `no_resolver`, waves empty, `scope.taskIds`/`plan.tasks` unchanged). | Out-of-scope edit, required by Mission AC | Step 3 |
| D8: 6 test failures are pre-existing at base commit 4d12901e (verified by restoring base src/bin/tests in-worktree and re-running): 4× batch-start-wave dry-run, 1× sequence-preflight, 1× sequence land-loop. Unrelated to SP-987 — dispatch wiring is SP-996 and `src/batch/engine.mjs` is deny-listed. | Pre-existing; not introduced here | Step 3 |
| D9: GitNexus tooling rewrote `AGENTS.md`/`CLAUDE.md` index-stats mid-session (automated artifact, issue #149); reverted via `git checkout`. Final tree leaves both untouched. | Reverted | Step 3 |
| D10: The `runSpinePlan` e2e test uses a `gitlab:7` ref because SP-995 fails closed on unsupported providers without spawning `gh`, honoring the "Do NOT call real `gh` from tests" rule. | Test design | Step 3 |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0: GitNexus impact buildPlan/formatPlanHuman upstream; caller census via rg | LOW/LOW risk; callers D1/D2; no CRITICAL — proceed |
| 2026-12-27 | Step 1: externalGates param in buildPlan; held removed from waves; external-gates-load.mjs; bin wiring | 28 planner tests pass (external-gates, integration, soft-edges-plan, pending-scope) |
| 2026-12-27 | Step 2: formatPlanHuman "Held (external gate)" section, omitted when nothing held | format-plan + plan-output-weights tests pass (9/9) |
| 2026-12-27 | Step 3: external-gates-plan.test.mjs (10 tests); SP-984 test updated to fail-closed; typecheck JSDoc fix | Contract testCommand exit 0; planner/tasks/issues suites 304/304; 6 batch failures pre-exist at base (D8) |
| 2026-12-27 | Step 4: completion criteria verified; .DONE | All steps complete |
