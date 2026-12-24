# SP-985: Manual task holds (`spine tasks hold` / `release`) — Status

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

- [ ] GitNexus impact on `handleTasks` (upstream); record risk in STATUS

---

### Step 1: Store
**Status:** ⬜ Not Started

- [ ] `readTaskHolds` / `holdTask` / `releaseTask` behave as specified, including fail-closed malformed reads and atomic writes

---

### Step 2: CLI and journal
**Status:** ⬜ Not Started

- [ ] `hold`, `release`, `holds` (`--json`) work with the specified exit codes and help text
- [ ] Journal events appended only when an active batch exists
- [ ] `.spine/task-holds.json` is gitignored

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] `tests/tasks/holds.test.mjs`: round-trip, missing file, malformed file, invalid ID, empty reason
- [ ] `tests/cli/spine-tasks-hold.test.mjs`: CLI hold → holds lists it → release removes it; unknown task exits 1; journal event written with a fixture active batch

---

### Step 4: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Run Contract `testCommand` — exit 0

---

### Step 5: Documentation & Delivery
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
