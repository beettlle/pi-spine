# SP-973: Overlap-aware ready-set chunking — Status

**Current Step:** Not Started
**Status:** 🔵 Ready for Execution
**Last Updated:** 2026-12-19
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `partitionReadySets` and `buildPlan` (upstream); record callers in STATUS
- [ ] Re-read SP-970/SP-971/SP-972 code as landed on `main`

---

### Step 1: Component packing
**Status:** ⬜ Not Started

- [ ] Add `maxParallel` (optional) to `partitionReadySets` and implement the segment/fill algorithm from the Mission, with `chunkReason` on every `waveMetadata` entry
- [ ] Keep count-only and sorted-order paths when `maxParallel` is omitted
- [ ] `buildPlan` passes `maxParallel`

---

### Step 2: Acceptance replay fixture
**Status:** ⬜ Not Started

- [ ] `tests/planner/ready-set-overlap-packing.test.mjs`: ~19 independent tasks shaped like the #436 batch, with overlapping `App/**`, `Features/**`, `Core/Playback/**`, `Core/State/**` globs plus disjoint singles, an S/M mix, and some Review Level 2. Use `maxParallel: 3`, `split`, `maxWeight: 9`. Run `partitionReadySets` then `assignLanesToWaves`, and assert that no wave has an idle lane while another lane carries more than 1.5× the wave's average lane weight, unless that lane is a single segment of one component
- [ ] Assert no two lanes in one tick overlap (reuse `fileScopesOverlap`), every task appears exactly once, and `chunkReason` values are in `count | weight | overlap | null`
- [ ] Determinism: shuffled input yields identical waves

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Run Contract `testCommand` — exit 0
- [ ] If an existing chunking or weight-packing expectation changes, change it only where `maxParallel` is now passed, and log each change with its reason in STATUS Discoveries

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
