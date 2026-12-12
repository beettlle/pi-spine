# SP-944: Tighten worker standing orders — Status

**Current Step:** Step 1
**Status:** 🔄 Executing
**Last Updated:** 2026-12-12
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Read current worker template, dogfood copy, and drift tests
- [x] Note strings the drift tests currently require

---

### Step 1: Rewrite packaged worker standing orders
**Status:** 🔄 In Progress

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
| 2026-12-12 | Step 0 preflight | Drift test requires: `spine_review_step`, `spine_report_progress`, `in-worker calls are skipped`, `lane.checkpoint_warning\|stall grace`, `77%`, `engine runs`, `after .DONE`, `exit immediately`; doesNotMatch `--type plan\|type=plan`, `run **final review** before`. Doctor drift check = prefix match (CRLF-normalized). Dogfood copy = template + `## Project additions (pi-spine)` block. |

---

## Blockers

*None*

---

## Notes

Release v2.41.0 operator-requested standing-order tightening. Reviewer rubric is SP-945. Skill/PRD alignment is SP-946. File Scope includes `.spine/agents/worker.md` because this repo injects the dogfood copy and doctor requires the installed copy to start with the packaged template.
