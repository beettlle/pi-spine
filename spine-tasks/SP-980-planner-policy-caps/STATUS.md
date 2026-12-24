# SP-980: Planner policy caps (L2 and per-profile) — Status

**Current Step:** Step 0
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-24
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** M

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact on `partitionReadySets` and `buildPlan` (upstream); record callers and risk in STATUS
- [ ] `rg -l 'chunkReason' tests/ src/` — list consumers; new reason strings must not break them

---

### Step 1: Config schema
**Status:** ⬜ Not Started

- [ ] The three keys validate as specified, with a `suggestedCommand` on each error; unset is valid

---

### Step 2: Enforcement and reasons
**Status:** ⬜ Not Started

- [ ] Caps split violating ready-sets in every `waves.mode`; no task crosses source waves; critical-path order kept
- [ ] Each policy-caused chunk records its `policy:*` `chunkReason`; with no caps set, output is identical to today

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] `tests/planner/policy-caps.test.mjs`: (a) three L2 tasks + `maxReviewLevel2: 1` → three waves with `policy:reviewLevel2`; (b) `reviewLevel2MaxPartners: 1`; (c) `maxConcurrentByProfile: { budget: 2 }` with three budget tasks; (d) unprofiled tasks uncapped; (e) no caps → plan deep-equals the uncapped baseline; (f) schema rejections; (g) human output prints the policy reason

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
