# SP-981: `prefer` soft edges in dependencies.json (load, validate, preserve) — Status

**Current Step:** Step 1
**Status:** 🔄 In Progress
**Last Updated:** 2026-12-24
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `loadDependenciesJson`, `checkDependenciesJson`, `repairDependencies` (upstream); record risk in STATUS

---

### Step 1: Load and validate
**Status:** ⬜ Not Started

- [ ] `loadDependenciesJson` returns `prefer` (default `{}`); hard-dep merge unchanged
- [ ] Preflight fails on malformed `prefer`; warns on unknown-task or self soft edges

---

### Step 2: Preserve and doc guard
**Status:** ⬜ Not Started

- [ ] `repairDependencies` keeps valid `prefer` entries and reports dropped ones
- [ ] Doc-example guard accepts a valid `prefer` and rejects malformed ones

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] `tests/tasks/soft-edges-format.test.mjs` covers load default, load with `prefer`, preflight pass, fail, and warn cases, and repair round-trip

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
| GitNexus impact (upstream): `loadDependenciesJson` → 11 impacted, risk LOW (callers: `buildPlan`, `buildDepsReport`, `analyzeTasksScope`, `collectSharedScopeSatisfiedDeps` — all consume `tasks`, adding a `prefer` field is additive); `checkDependenciesJson` → 6 impacted, risk LOW (caller: `runBatchPreflight`); `repairDependencies` → 1 impacted, risk LOW (caller: `repairDependenciesFile` in `src/cli/deps.mjs`, which renders changes generically via `describeDepsChange` — new change types need no CLI change). Index 21 commits behind HEAD but epistemic `exact`. | recorded | Step 0 |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
