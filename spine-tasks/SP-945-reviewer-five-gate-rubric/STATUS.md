# SP-945: Reviewer five-gate rubric — Status

**Current Step:** Not Started
**Status:** 🔵 Ready for Execution
**Last Updated:** 2026-12-12
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] SP-944 landed; drift tests green
- [ ] Read reviewer template, dogfood copy, and drift tests

---

### Step 1: Add the five-gate rubric
**Status:** ⬜ Not Started

- [ ] Gate table: Contract, Scope, Do NOT/Completion, Tests, Packet
- [ ] APPROVE/PASS only if required gates pass
- [ ] Final PASS forbidden when Contract failed
- [ ] Blocking cites and non-blocking suggestions stay separate
- [ ] Level 3 same review set as Level 2
- [ ] Advisory File Scope branch kept
- [ ] JSON verdict shapes kept

---

### Step 2: Sync dogfood copy and tests
**Status:** ⬜ Not Started

- [ ] `.spine/agents/reviewer.md` starts with the packaged template
- [ ] Drift tests require five-gate order and final verdicts

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Lint and typecheck
- [ ] Scoped template/drift tests
- [ ] Contract `testCommand` exit 0
- [ ] Failures fixed

---

### Step 4: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged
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
| 2026-12-12 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-12 | Operator amendment | After SP-944, `testCommand` also requires five-gate tokens in both reviewer templates and a five-gate lock in the drift tests |

---

## Blockers

*None*

---

## Notes

Serial after SP-944 because both packets edit `tests/agents/template-drift.test.mjs`. File Scope includes `.spine/agents/reviewer.md` so the dogfood reviewer copy matches the packaged template.
