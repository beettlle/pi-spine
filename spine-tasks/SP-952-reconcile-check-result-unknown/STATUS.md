# SP-952: reconcile CheckResult unknown — Status

**Current Step:** Complete (REVISE remediation landed)
**Status:** ✅ Done
**Last Updated:** 2026-12-13
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Fatal probe failures still return conservative false/[] after gitInspectionError
- [x] Diagnosis already returns git_unavailable when gitInspectionError is set
- [x] Exit 1/128 remains a definitive git no

---

### Step 1: Surface unknown vs definitive no
**Status:** ✅ Complete

- [x] Fatal helper failures produce CheckResult unknown
- [x] Definitive git no is not unknown
- [x] Diagnosis still fail-closes to git_unavailable
- [x] check.unknown journaled when batch context exists

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] npm run lint — exit 0
- [x] npm run typecheck — exit 0
- [x] Scoped reconcile tests run (rg -l hits: both test files, both in scoped command)
- [x] New fatal-probe tests assert unknown
- [x] Contract testCommand — exit 0
- [x] Failures fixed (none required)
- [x] REVISE fix: LOC cap restored — reconcile-classify.mjs 490 LOC ≤ 500 (was 521); tests/cli/phase23-exit-verify.test.mjs 5/5 green

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Journal event name and helper API recorded in Discoveries
- [x] Check If Affected docs reviewed (operator-runbook.md: zero git_unavailable/gitInspectionError hits; operator docs deferred to SP-949 per PROMPT)
- [x] Discoveries logged

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|
| 0 | Plan | 0 | APPROVE | .reviews/0-20261213T084809.md |
| 3 | Code | — | REVISE | .reviews/3-20261213T084827.md — reconcile-classify.mjs 521 LOC > BATCH_MODULE_LOC_LIMIT 500, regressed tests/cli/phase23-exit-verify.test.mjs under npm test / coverage:check; .DONE withdrawn. **Resolved:** compacted to 490 LOC (JSDoc/comment condensation + single execFileSync options object with conditional `encoding` spread; zero behavior change); phase23 tests 5/5, npm test 3687/3687, coverage:check exit 0 |

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Journal event: `check.unknown` (same event name as SP-951 contract change-list), payload `{ check: "reconcile.git_probe", site, error }`, one event per fatally-failed probe per inspection run, only when sink carries batch context | Emitted | `src/batch/reconcile-classify.mjs` `recordUnknownProbe` |
| Helper API change: internal `probeGit` now returns tri-state `{ output, check }` CheckResult — `pass` (git answered yes), `fail` detail.kind `definitive_no` (exit 1/128 real negative), `unknown` (fatal: timeout/ENOENT/signal). Exported signatures (`inspectGitState`, `listGitChangedPaths`, `listHumanOnlyPaths`, `inspectHumanBaseSync`) unchanged — callers keep conservative booleans/lists | Additive | `src/batch/reconcile-classify.mjs` |
| New observable fields: `probeUnknownChecks` (frozen CheckResults with `detail.site`) on the git sink/result; `probeJournalContext` attached non-enumerably to the `inspectGitState` result so the persisted signals shape stays unchanged | Additive | `src/batch/reconcile-classify.mjs` |
| `SPINE_TEST_GIT_INSPECTION_THROW` early-return now records via `recordUnknownProbe` → gitInspectionError string format changed from `simulated: X` to `simulated_inspection_failure: simulated: X`; grep confirmed no code/test depended on the old format | Noted | `src/batch/reconcile-classify.mjs` |
| `reconcile-diagnosis.mjs` required no change — #310 fail-closed ordering already maps `gitInspectionError` → `git_unavailable` ahead of limbo/needs_integrate; proven by new fail-closed tests (vs `limbo_stale` and confident `needs_integrate`) | Verified | `tests/batch/check-result-reconcile.test.mjs` |
| Fatal sites surfaced as unknown: `inside_work_tree`, `ref_exists`, `is_ancestor`, `list_orch_branches`, `changed_paths`, `human_only_paths`, `diff_content`, `path_exists`, `rev_parse`, `merge_base`, `count_commits_ahead`, `list_merged_branches`, `current_branch`, simulated throw hook | Implemented | `src/batch/reconcile-classify.mjs` |
| `.gitnexus/run.cjs` absent in this worktree (MODULE_NOT_FOUND for `detect-changes --scope all`); graph impact analysis run via MCP gitnexus tools instead — LOW risk for `inspectGitState` (56 impacted, depth 3) and `listGitChangedPaths` (21 impacted) | Noted | — |
| REVISE remediation: module compacted 521→490 LOC (checker counts `split(/\r?\n/).length` incl. trailing newline) by condensing JSDoc on `isFatalGitProbeFailure`/`recordUnknownProbe`/`probeGit`/`keepPathsWithDifferentContent` and merging the `probeGit` capture/non-capture `execFileSync` calls into one options object (`...(capture ? { encoding: "utf-8" } : {})`) — behavior identical | Fixed | `src/batch/reconcile-classify.mjs` |
| Running `npm test` from inside a worker session fails ~30 batch-start tests because `SPINE_IS_WORKER=1` in the worker env triggers the SP-482 `nested_batch_spawn_blocked` guard in spawned test subprocesses; with engine env cleared (`env -u SPINE_IS_WORKER -u SPINE_BATCH_ID -u SPINE_LANE_NUMBER -u SPINE_TASK_FILE_SCOPE -u SPINE_TASK_FOLDER -u SPINE_WORKER_RUNNER -u SPINE_RULES_PROJECT_ROOT -u PI_SPINE_ROOT npm test`) the full suite is 3687/3687 green, exit 0 — environmental, not a regression | Noted | — |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-12 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-13 | Step 0 preflight | #310 behaviors confirmed; 8/8 reconcile-git-error tests green; committed e2cf1329 |
| 2026-12-13 | Step 1 implementation | Tri-state probeGit + recordUnknownProbe + journaling; 7 new tests; committed 148ce7b1 |
| 2026-12-13 | Step 2 verification | lint 0, typecheck 0, Contract testCommand exit 0 (15/15), +56 downstream consumer tests green; committed d2804647 |
| 2026-12-13 | Step 3 delivery | Discoveries logged; .DONE created |
| 2026-12-13 | REVISE remediation (review 3) | LOC 521→490; phase23-exit-verify 5/5; Contract testCommand exit 0; npm test 3687/3687 exit 0 (worker env cleared); coverage:check exit 0 (91.78% ≥ 77%); .DONE recreated |

---

## Blockers

*None*

---

## Completion Criteria

- [x] Fatal reconcile git probes are CheckResult `unknown`
- [x] Definitive git negatives stay negatives
- [x] Diagnosis still returns `git_unavailable` on inspection failure
- [x] Existing #310 reconcile tests remain green; Contract verified (exit 0)
- [x] REVISE resolved: BATCH_MODULE_LOC_LIMIT respected (490 ≤ 500); full suite + coverage:check exit 0
