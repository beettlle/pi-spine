# SP-944: Tighten worker standing orders — Status

**Current Step:** Step 3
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
**Status:** ✅ Complete

- [x] 7-step algorithm replaces the body
- [x] Front matter and customization comment kept
- [x] No in-worker `spine_review_step`; engine reviews after `.DONE`
- [x] Verify and coverage come from Contract / Testing step
- [x] `spine_report_progress` and stall-grace rules remain
- [x] ≥77% coverage rule remains when Contract or Testing step requires it

---

### Step 2: Sync dogfood copy and tests
**Status:** ✅ Complete

- [x] `.spine/agents/worker.md` starts with the packaged template
- [x] Drift tests match the rewritten template

---

### Step 3: Testing & Verification
**Status:** 🔄 In Progress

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
| 2026-12-12 | Step 1 template rewrite | 7-step algorithm (read once → resume → File Scope branch → step loop → before `.DONE` → context limit → REVISE); front matter + FR-WORK-08 comment kept byte-identical; dropped review-level tables, Level 3 row, `scripts/worker-verify.sh`, issue-ticket refs (SP-194/195/695/482/190, #399, v1.1), duplicated order-of-operations section. |
| 2026-12-12 | Step 2 sync | Dogfood copy rebuilt = new template + existing additions block; `startsWith` prefix verified. Drift test rewritten: locks `spine_report_progress`, stall checkpoint, 77%, engine-owned review, `.DONE` exit; every body mention of `spine_review_step` must be prohibition/engine context; forbids `worker-verify` re-hardcoding. Scoped run: 20/20 pass. |

---

## Blockers

*None*

---

## Notes

Release v2.41.0 operator-requested standing-order tightening. Reviewer rubric is SP-945. Skill/PRD alignment is SP-946. File Scope includes `.spine/agents/worker.md` because this repo injects the dogfood copy and doctor requires the installed copy to start with the packaged template.
