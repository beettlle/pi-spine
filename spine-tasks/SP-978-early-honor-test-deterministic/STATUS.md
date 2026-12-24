# SP-978: Deterministic early-honor reviewer test — Status

**Current Step:** Step 0
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-24
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] Read `runStepReview` → spawn path; confirm or refute the cleanup-race hypothesis and record file:line evidence in STATUS
- [ ] If production code changes: GitNexus impact (upstream) on each changed function; record risk in STATUS

---

### Step 1: Deterministic signal
**Status:** ⬜ Not Started

- [ ] The artifact is written after an observable "review is polling" signal, not a fixed timer
- [ ] Test `SPINE_REVIEW_TIMEOUT_MS` and the `node:test` timeout bound a miss well below 300 s, with a clear failure message

---

### Step 2: Load proof
**Status:** ⬜ Not Started

- [ ] 20 consecutive runs pass under coverage: `for i in $(seq 1 20); do node --experimental-test-coverage --test --test-reporter=dot tests/batch/reviewer-artifact-early-honor.test.mjs || exit 1; done` — record the pass count in STATUS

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
