# SP-980: Planner Review Level 2 caps — Status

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

- [ ] GitNexus impact on `partitionReadySets` and `buildPlan` (upstream); record callers and risk in STATUS
- [ ] `rg -l 'chunkReason' tests/ src/` — list consumers; new reason strings must not break them

---

### Step 1: Config and enforcement
**Status:** ⬜ Not Started

- [ ] The two keys validate as specified, with a `suggestedCommand` on each error; unset is valid
- [ ] Caps split violating ready-sets in every `waves.mode`; no task crosses source waves; critical-path order kept; each policy chunk records its `policy:*` `chunkReason`

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `tests/planner/policy-caps.test.mjs`: (a) three L2 tasks + `maxReviewLevel2: 1` → three waves with `policy:reviewLevel2`; (b) `reviewLevel2MaxPartners: 1`; (c) no caps → plan deep-equals the uncapped baseline; (d) schema rejections; (e) human output prints the policy reason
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
