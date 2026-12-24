# SP-993: Planner per-profile concurrency cap — Status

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

- [ ] GitNexus impact on `partitionReadySets` (upstream); record risk in STATUS
- [ ] Confirm SP-980's policy predicate shape in `waves.mjs`; record how the profile cap plugs in

---

### Step 1: Config and enforcement
**Status:** ⬜ Not Started

- [ ] `lanes.maxConcurrentByProfile` validates as specified; unset is valid
- [ ] Cap splits violating ready-sets with `policy:profile:<name>`; unprofiled tasks uncapped

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `tests/planner/policy-caps-profile.test.mjs`: `{ budget: 2 }` with three budget tasks → split with `policy:profile:budget`; unprofiled tasks uncapped; combined with `maxReviewLevel2`; no cap → baseline deep-equal; schema rejections (bad name, zero, non-integer); human output prints the reason
- [ ] Run Contract `testCommand` — exit 0

---

### Step 3: Documentation & Delivery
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
