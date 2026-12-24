# SP-977: batch complete works right after integrate — Status

**Current Step:** Step 0
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-24
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** M

---

### Step 0: Investigate
**Status:** ⬜ Not Started

- [ ] Reproduce or trace the post-`task.completed` engine path when gate approve + integrate run externally; record the blocking activity with file:line in STATUS
- [ ] GitNexus impact (upstream) on every function you plan to change; record risk in STATUS and stop to amend this PROMPT if any is HIGH/CRITICAL
- [ ] `rg -l 'engine_finishing_land_loop|batch_state_changed_during_terminal_write|isPostIntegrateEngineLimbo' tests/` — list hits; each one that asserts behavior you change joins the Contract run (amend `testCommand` in Amendments)

---

### Step 1: Fix the hand-off
**Status:** ⬜ Not Started

- [ ] Detached mode: `integrate` → `batch complete` succeeds without an intervening `spine wait`, or completes within a bounded wait that the command performs itself (≤ 60 s)
- [ ] #371/#379 protections remain: a live engine mid terminal write is never archived over

---

### Step 2: Diagnosis headline
**Status:** ⬜ Not Started

- [ ] After `integrate.completed`, diagnosis is not plain `running`; a busy engine is named with its activity and a bounded wait command

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] `tests/batch/complete-after-integrate.test.mjs`: integrate journaled + orch ancestor of base + live engine busy → `batch complete` succeeds (or the bounded path) and diagnosis names the activity
- [ ] Negative case: engine mid terminal write still yields the pending refusal

---

### Step 4: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Run Contract `testCommand` (plus any amended test files) — exit 0
- [ ] Touched `src/batch/*.mjs` files stay ≤ 500 lines (`wc -l`)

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
