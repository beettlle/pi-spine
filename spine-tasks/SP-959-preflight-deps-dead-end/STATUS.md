# SP-959: preflight dependencies.json dead end — Status

**Current Step:** Step 3
**Status:** 🟡 Step 3 In Progress
**Last Updated:** 2026-12-20
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact recorded for checkDependenciesJson
- [x] Warning-check rendering confirmed

---

### Step 1: Fix suggestions and missing-file handling
**Status:** ✅ Complete

- [x] Missing file is a passing warning suggesting `spine deps init`
- [x] Other failures suggest `spine deps repair`
- [x] Edges and bare-map shapes named in messages
- [x] No dependency branch suggests `spine init`

---

### Step 2: Tests
**Status:** ✅ Complete

- [x] New preflight dependencies test file
- [x] Old suggestion assertions updated

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Lint and typecheck green
- [ ] Contract testCommand exit 0
- [ ] Related tests covered or noted

---

### Step 4: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged
- [ ] `.DONE` created

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Impact upstream of checkDependenciesJson: direct caller runBatchPreflight only (spine-preflight-lib.mjs:381); indirect via startBatch/runSequence/startBatchDetached/runSpineSequence. Doctor does NOT call it (grep). Risk: LOW, epistemic: exact. | Recorded | GitNexus impact, Step 0 |
| Warning checks fully supported: formatPreflightHuman renders ⚠️ + `→ suggestedCommand` for warning:true (spine-preflight-lib.mjs:407-413); result.ok = checks.every(c => c.ok), so ok:true+warning:true passes preflight | Proceed with warning convention | spine-preflight-lib.mjs |
| loadDependenciesJson returns {tasks:{}} when file missing (merge-deps.mjs:59-63) — warning message "planner treats as no dependencies" is truthful | Recorded | src/tasks/packet/merge-deps.mjs |
| init now scaffolds dependencies.json (SP-958, scaffold.mjs:255-257); initGitRepo fixture creates it, so missing-file tests must delete the file after fixture setup | Recorded | src/init/scaffold.mjs |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-20 | Step 0 complete | Impact + warning-rendering confirmed |
| 2026-12-20 | Step 1 complete | checkDependenciesJson rewritten; only remaining `spine init` is checkTasksRoot branch (kept per PROMPT) |
| 2026-12-20 | Step 2 complete | 7 new tests in tests/config/preflight-dependencies-json.test.mjs pass; rg found no stale assertions in spine-preflight.test.mjs |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
