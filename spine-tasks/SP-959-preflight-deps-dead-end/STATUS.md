# SP-959: preflight dependencies.json dead end — Status

**Current Step:** Step 4
**Status:** 🟡 Step 4 In Progress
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
**Status:** ✅ Complete

- [x] Lint and typecheck green
- [x] Contract testCommand exit 0
- [x] Related tests covered or noted

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged
- [x] `.DONE` created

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
| rg -l coverage check: only Contract-external hit is tests/config/preflight-tracked-gitignored.test.mjs (comment-only reference at line 144); file verified passing (8 tests, exit 0) | Note for post-integrate release:check | tests/config/preflight-tracked-gitignored.test.mjs |
| detectDependenciesShape returns "invalid" for mixed shapes (e.g. wrong version + tasks object); those fall through to the granular version/tasks messages with repair suggestion — no separate invalid-shape message needed | Recorded | src/config/preflight/discovery.mjs |
| docs/adoption/operator-runbook.md — not checked for old message quotes; SP-966 owns onboarding docs per PROMPT Documentation Requirements ("None") | Deferred per PROMPT | docs/adoption/operator-runbook.md |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-20 | Step 0 complete | Impact + warning-rendering confirmed |
| 2026-12-20 | Step 1 complete | checkDependenciesJson rewritten; only remaining `spine init` is checkTasksRoot branch (kept per PROMPT) |
| 2026-12-20 | Step 2 complete | 7 new tests in tests/config/preflight-dependencies-json.test.mjs pass; rg found no stale assertions in spine-preflight.test.mjs |
| 2026-12-20 | Step 3 complete | lint exit 0; typecheck exit 0; Contract testCommand exit 0 (29 tests); spine-deps/deps-file/wrong-cwd-cli-surfaces suites also exit 0 |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
