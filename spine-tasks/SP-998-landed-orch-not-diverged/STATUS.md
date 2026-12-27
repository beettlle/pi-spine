# SP-998: Post-land fix commits are not human_base_diverged — Status

**Current Step:** Complete
**Status:** ✅ Done
**Last Updated:** 2026-12-24
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `inspectHumanBaseSync` (upstream); record callers and risk in STATUS
- [x] Read the L118 overlap test in `tests/batch/integrate-sync-base.test.mjs`; record whether its orch ref is an ancestor of `HEAD` (it must not be, or the test shape needs discussion in STATUS before changing it)

---

### Step 1: Landed-orch short-circuit
**Status:** ✅ Complete

- [x] Orch ref ancestor of human `HEAD` → no `human_base_diverged`; landed-state logic decides; pre-land overlap unchanged

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] `tests/batch/human-base-post-land-fix.test.mjs` (temp git repo): orch merged into `main`, then a human commit on `main` changes an orch-touched path → not `human_base_diverged`, and `reconcileBatch` diagnosis is `completed` or suggests `spine batch complete`; pre-land overlap → still `human_base_diverged`
- [x] Run Contract `testCommand` — exit 0
- [x] `src/batch/reconcile-classify.mjs` stays ≤ 500 lines (`wc -l`)

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus impact `inspectHumanBaseSync` upstream: risk LOW (epistemic exact), 31 impacted symbols; depth-1 callers exactly `reconcileBatch` (src/batch/reconcile-batch.mjs) and `syncHumanCheckoutWithBase` (src/cli/sync-base.mjs); 12 processes / 5 modules affected indirectly | Recorded — matches PROMPT expectation | Step 0 |
| L118 overlap test (`"inspectHumanBaseSync reports human_base_diverged when human commits overlap orch paths"`): orch branch commits `shared.txt` from `snapshotHead`, then `main` gets an independent human commit — branches diverged, `orchMergedToBase: false`, `journalEvents: []`, `baseTip === snapshot` → orch ref is NOT an ancestor of `HEAD`. Test shape compatible with the landed-orch short-circuit; no change needed | Recorded — test must stay green unchanged | Step 0 |
| `.gitnexus/run.cjs` not present in lane worktree; MCP impact run against registered repo `/Users/cdelgado/Documents/github/pi-spine` (same file/symbol) | Note | Step 0 |
| Short-circuit implemented as one condition change in `inspectHumanBaseSync`: overlap guard now requires `!gitIsAncestor(projectRoot, orchContentRef, humanHead, git)` where `orchContentRef = resolvedOrch ?? baseTip`. Fail-closed: ancestry probe failure → divergence still reported. No helper module needed; file is 493 lines (≤ 500) | Done | Step 1 |
| New test file: post-land fix scenario asserts `inspectHumanBaseSync` returns `null` and `reconcileBatch` diagnosis stays `completed`; pre-land scenario asserts divergence + `spine sync-base` suggestion. Initial draft wrongly asserted `preIntegrate === true` in the pre-land case — human commits advance `main` past the snapshot, so `landSucceeded` is trivially true and `preIntegrate` is `false` (same shape as the L118 test, which does not assert it); assertion removed | Done | Step 2 |
| Contract `testCommand` (lint + typecheck + 3 test files, 14 tests) exit 0, run in foreground | Verified | Step 2 |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0: GitNexus impact + L118 test shape review | Callers `reconcileBatch`, `syncHumanCheckoutWithBase`; risk LOW; L118 orch not ancestor of HEAD — shape compatible |
| 2026-12-27 | Step 1: overlap guard gated on `!gitIsAncestor(orchContentRef, humanHead)` in `inspectHumanBaseSync` | `src/batch/reconcile-classify.mjs` 493 lines; committed b6e12372 |
| 2026-12-27 | Step 2: new `tests/batch/human-base-post-land-fix.test.mjs` (2 tests); Contract `testCommand` foreground | exit 0 (lint + typecheck + 14 tests); committed 9319f898 |
| 2026-12-27 | Step 3: `.DONE` created | All completion criteria met |
