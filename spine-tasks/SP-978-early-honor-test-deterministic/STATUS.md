# SP-978: Deterministic early-honor reviewer test — Status

**Current Step:** Step 3
**Status:** 🔄 In Progress
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Read `runStepReview` → spawn path; confirm or refute the cleanup-race hypothesis and record file:line evidence in STATUS
- [x] If production code changes: GitNexus impact (upstream) on each changed function; record risk in STATUS

**Step 0 findings — cleanup-race hypothesis REFUTED; test-only fix, no production change:**

1. No artifact deletion exists in the review path. `rg 'unlink|rmSync'` over `src/batch/review*.mjs`, `src/batch/review-step*.mjs`, `src/batch/review-artifacts.mjs`, `src/batch/review-shared.mjs` returns nothing. `runStepReview` (`src/batch/review-step-run.mjs:66-160`) does no pre-spawn artifact cleanup. The only nearby unlink is `src/batch/engine-lanes/review-poll.mjs:35` (`fs.unlinkSync(donePath)` — the `.DONE` sentinel in the engine lane poller, not invoked by this test). An artifact written early can never be deleted — the hypothesized mechanism cannot occur.
2. Event-loop run-to-completion makes "write lands before polling arms" impossible. From the test's `runStepReview(...)` call to poll arming the path is fully synchronous: `review-step-run.mjs:114` `journalReviewEvent("review.started")` → `:246` `await spawnReviewerPi(...)` (first await) with `review-spawn.mjs` arming `pollTimer` + immediate `checkArtifact()` (`review-spawn.mjs:415-416`) inside the promise executor — all in the original call stack. The test's `setTimeout(50)` callback can only fire after polls are armed.
3. Actual failure shape (issue #466: `300170.106ms`, `false !== true` at line 130; note `assert.equal(result.ok, true)` at line 128 produces the identical message): matches the spawn-timeout terminal path — `review-step-run.mjs` returns `{ok:false, spawnFailed:true, exitCode:124, reason:"review_timeout"}` with `honored` undefined. Under the coverage pass the early-honor poll never reached a quiescent verdict before the 300 s spawn timeout. With no deletion and no arming race, this is an environmental latency extreme a fixed 50 ms wall-clock timer cannot control — precisely what the Mission fix targets (observable signal + bounded miss).
4. GitNexus impact (upstream) on `runStepReview`: risk LOW (3 direct callers, 3 processes affected: `runEngineCodeReview`/`runEnginePlanReview`/`runEngineFinalReview`). Moot — no production function is changed.

---

### Step 1: Deterministic signal
**Status:** ✅ Complete

- [x] The artifact is written after an observable "review is polling" signal, not a fixed timer
- [x] Test `SPINE_REVIEW_TIMEOUT_MS` and the `node:test` timeout bound a miss well below 300 s, with a clear failure message

Implementation (`tests/batch/reviewer-artifact-early-honor.test.mjs`):
- Replaced the fixed `setTimeout(50)` with `waitForJournalEvent(projectRoot, batchId, "review.started", 10_000)`. `review.started` is written by `appendJsonlLineSync` (fully synchronous, `src/batch/journal.mjs:187`) before `spawnReviewerPi` arms the poll loop in the same synchronous block — so observing the event guarantees polling is armed. Partial-line reads mid-append are skipped safely by `parseJournalLines` (`src/batch/journal.mjs:223-250`).
- `SPINE_REVIEW_TIMEOUT_MS` lowered 300 s → 30 s (`TEST_REVIEW_TIMEOUT_MS`); `node:test` timeout 45 s (`TEST_TIMEOUT_MS`); signal wait bounded at 10 s with an explicit error naming the missed stage. A regression now resolves at ~30 s and fails the `ok`/`honored` asserts with messages naming the timeout/miss cause.
- Sanity run: 2/2 pass, 385 ms (plain `node --test`).

---

### Step 2: Load proof
**Status:** ✅ Complete

- [x] 20 consecutive runs pass under coverage: `for i in $(seq 1 20); do node --experimental-test-coverage --test --test-reporter=dot tests/batch/reviewer-artifact-early-honor.test.mjs || exit 1; done` — record the pass count in STATUS

**Pass count: 20/20** (2026-12-27, this worktree).

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Run Contract `testCommand` — exit 0
- [ ] If `src/batch/review*.mjs` changed: also run `node --test --test-reporter=dot` on every `tests/batch/*review*` file that `rg -l 'runStepReview|ARTIFACT_READY_HONOR_REASON' tests/` finds — exit 0

---

### Step 4: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
