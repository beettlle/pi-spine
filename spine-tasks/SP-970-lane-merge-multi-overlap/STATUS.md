# SP-970: Merge lanes when a task overlaps several lanes — Status

**Current Step:** Not Started
**Status:** 🔵 Ready for Execution
**Last Updated:** 2026-12-19
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `assignLanesToWaves` (upstream); record callers in STATUS
- [ ] Read the lane loop and tick assignment; note how `virtualLaneForTask` indices feed ticks

---

### Step 1: Lane merge
**Status:** ⬜ Not Started

- [ ] Collect every virtual lane the task overlaps (skipping same-parent matrix lanes), not just the first
- [ ] Zero overlaps: new lane. One: join it. Several: merge them into the lowest index, append the task, remove the merged lanes, and remap `virtualLaneForTask` so indices stay dense and ordered
- [ ] Tick/laneInTick assignment unchanged apart from using the remapped indices

---

### Step 2: Tests
**Status:** ⬜ Not Started

- [ ] `tests/planner/lanes-multi-overlap.test.mjs`: A (`a/**`) and B (`b/**`) disjoint, C (`a/x.mjs`, `b/y.mjs`) overlaps both → A, B, C on one virtual lane; A's lane and B's lane never share a tick
- [ ] Chain case: three disjoint lanes then one task overlapping all three → single lane, `virtualLaneCount` 1
- [ ] Matrix rows of one parent still parallelize; a disjoint task stays on its own lane
- [ ] Existing lane tests pass unchanged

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

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-19 | Task staged | PROMPT.md and STATUS.md created (v2.43.0, #436 core) |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
