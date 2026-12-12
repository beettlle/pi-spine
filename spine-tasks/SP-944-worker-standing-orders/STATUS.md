# SP-944: Tighten worker standing orders — Status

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

- [ ] Read current worker template, dogfood copy, and drift tests
- [ ] Note strings the drift tests currently require

---

### Step 1: Rewrite packaged worker standing orders
**Status:** ⬜ Not Started

- [ ] 7-step algorithm replaces the body
- [ ] Front matter and customization comment kept
- [ ] No in-worker `spine_review_step`; engine reviews after `.DONE`
- [ ] Verify and coverage come from Contract / Testing step
- [ ] `spine_report_progress` and stall-grace rules remain
- [ ] ≥77% coverage rule remains when Contract or Testing step requires it

---

### Step 2: Sync dogfood copy and tests
**Status:** ⬜ Not Started

- [ ] `.spine/agents/worker.md` starts with the packaged template
- [ ] Drift tests match the rewritten template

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

---

## Blockers

*None*

---

## Notes

Release v2.41.0 operator-requested standing-order tightening. Reviewer rubric is SP-945. Skill/PRD alignment is SP-946. File Scope includes `.spine/agents/worker.md` because this repo injects the dogfood copy and doctor requires the installed copy to start with the packaged template.
