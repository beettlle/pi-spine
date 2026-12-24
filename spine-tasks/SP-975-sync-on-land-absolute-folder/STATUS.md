# SP-975: Sync on land resolves absolute taskFolder — Status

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

- [ ] GitNexus impact on `collectIssueLinksFromTasks` (upstream); record callers in STATUS
- [ ] Confirm from `src/batch/` code (or a real `.spine/runtime/*/archive/batch-state.json`) that `taskFolder` is absolute; record the evidence in STATUS

---

### Step 1: Fix path resolution
**Status:** ⬜ Not Started

- [ ] PROMPT path resolves correctly for absolute `taskFolder`, relative `taskFolder`, and missing `taskFolder` (falls back to `taskId`)

---

### Step 2: Tests
**Status:** ⬜ Not Started

- [ ] Unit tests for all three `taskFolder` shapes
- [ ] End-to-end test: absolute `taskFolder` + `Closes #N` Mission + stubbed `gh` runner → comment and close calls for `#N`, no `issues.sync_failed`

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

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

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
