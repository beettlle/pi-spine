# SP-998: Post-land fix commits are not human_base_diverged — Status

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

- [ ] GitNexus impact on `inspectHumanBaseSync` (upstream); record callers and risk in STATUS
- [ ] Read the L118 overlap test in `tests/batch/integrate-sync-base.test.mjs`; record whether its orch ref is an ancestor of `HEAD` (it must not be, or the test shape needs discussion in STATUS before changing it)

---

### Step 1: Landed-orch short-circuit
**Status:** ⬜ Not Started

- [ ] Orch ref ancestor of human `HEAD` → no `human_base_diverged`; landed-state logic decides; pre-land overlap unchanged

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `tests/batch/human-base-post-land-fix.test.mjs` (temp git repo): orch merged into `main`, then a human commit on `main` changes an orch-touched path → not `human_base_diverged`, and `reconcileBatch` diagnosis is `completed` or suggests `spine batch complete`; pre-land overlap → still `human_base_diverged`
- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/reconcile-classify.mjs` stays ≤ 500 lines (`wc -l`)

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
