# SP-981: `prefer` soft edges in dependencies.json (load, validate, preserve) — Status

**Current Step:** Step 5
**Status:** 🔄 In Progress
**Last Updated:** 2026-12-26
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
**Status:** ✅ Complete

- [x] `loadDependenciesJson` returns `prefer` (default `{}`); hard-dep merge unchanged
- [x] Preflight fails on malformed `prefer`; warns on unknown-task or self soft edges

---

### Step 2: Preserve and doc guard
**Status:** ✅ Complete

- [x] `repairDependencies` keeps valid `prefer` entries and reports dropped ones
- [x] Doc-example guard accepts a valid `prefer` and rejects malformed ones

---

### Step 3: Tests
**Status:** ✅ Complete

- [x] `tests/tasks/soft-edges-format.test.mjs` covers load default, load with `prefer`, preflight pass, fail, and warn cases, and repair round-trip

---

### Step 4: Testing & Verification
**Status:** ✅ Complete

- [x] Run Contract `testCommand` — exit 0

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
| `loadDependenciesJson` is lenient with a malformed `prefer` (normalizes to `{}`); strict failure is preflight's job — soft edges must never break loading. | decided | Step 1 |
| Preflight order: `tasks` failures still win over `prefer` failures; unknown prefer keys/targets and self edges return `ok: true, warning: true` with `details.preferWarnings`. | decided | Step 1 |
| `repairDependencies` drops self edges from `prefer` (reason `self-edge`) — a task cannot prefer to land after itself; PROMPT's "invalid or unknown IDs" is read to include self edges, and the drop is a reported change, never silent. Post-repair the preflight advisory disappears. | decided | Step 2 |
| New repair change types: `invalid-prefer`, `dropped-prefer-key`, `dropped-prefer-target`; `describeDepsChange` renders them generically, no CLI change needed. | recorded | Step 2 |
| First Contract run: typecheck failed on `next.prefer = prefer` (TS2339, literal inference); fixed by folding `prefer` into the literal via conditional spread. Re-run: lint + typecheck + 85 tests, exit 0. detect-changes: 1 symbol (`repairDependencies`), 5 processes, all in `RepairDependenciesFile` CLI flow — matches Step 0 impact, no HIGH/CRITICAL. | resolved | Step 4 |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-26 | Contract testCommand (lint + typecheck + scoped tests) | exit 0 |
