# SP-916: Planner ready-set chunking + waves.maxTasks — Status

**Current Step:** Step 1: Config schema + defaults
**Status:** 🟡 In Progress
**Last Updated:** 2026-12-09
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** M

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Required files and paths exist
- [x] Dependencies satisfied

---

### Step 1: Config schema + defaults
**Status:** 🟡 In Progress

- [ ] Schema + defaults for waves.maxTasks / waves.mode
- [ ] Template split + maxTasks 4

---

### Step 2: Partition oversized ready-sets
**Status:** ⬜ Not Started

- [ ] split / warn / fail modes
- [ ] Dep-safe partitioning + chunk metadata

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] 12-task split fixture
- [ ] Dep order + mode coverage

---

### Step 4: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Contract `testCommand` passing
- [ ] All failures fixed

---

### Step 5: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged
- [ ] `.DONE` created

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| `buildPlan` passes raw `topoWaves` output to `planWaves`; #143 warnings are collected from raw waves. | Preserve warning source for `warn` mode. | `src/planner/index.mjs` |
| `waves.maxTasks` / `waves.mode` are absent from schema, defaults, and template. | Add defaults while preserving legacy `warn` when omitted; template opts into `split`. | Config files |
| GitNexus reports LOW risk for `planWaves` / `buildPlan`; defaults impact is UNKNOWN due to unresolved references. | Batch, sequence, and preflight consumers identified; text search confirmed `merge-defaults.mjs` and defaults tests consume the defaults. | STATUS.md |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-05 | Task staged | PROMPT.md and STATUS.md created |

---

## Blockers

*None*

---

## Notes

Release v2.38.0 — Partial #402 / Closes #403.
