# SP-944: Tighten worker standing orders — Status

**Current Step:** Step 4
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
**Status:** ✅ Complete

- [x] Lint and typecheck
- [x] Scoped template/drift tests
- [x] Contract `testCommand` exit 0
- [x] Failures fixed

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged
- [x] Create `.DONE`

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| No test outside the scoped Contract run asserts product-template body content (other rg hits assert tail hints, tool handlers, fixture data, or a path string) | Recorded — scoped run sufficient | STATUS Execution Log, Step 3 rg scan |
| `docs/adoption/operator-runbook.md` describes engine behaviors that remain true; does not quote old worker template wording | Not affected — no edit needed | STATUS Execution Log, Step 3 verification |
| Coverage gate not applicable: no application code changed; Contract names no coverage command | Recorded | STATUS Execution Log, Step 3 verification |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-12 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-12 | Completion criteria checked | Packaged + dogfood orders match the 7-step algorithm; worker not instructed to call `spine_review_step`; drift and worker-prompt tests pass; Contract verified (exit 0). |
| 2026-12-12 | Step 0 preflight | Drift test requires: `spine_review_step`, `spine_report_progress`, `in-worker calls are skipped`, `lane.checkpoint_warning\|stall grace`, `77%`, `engine runs`, `after .DONE`, `exit immediately`; doesNotMatch `--type plan\|type=plan`, `run **final review** before`. Doctor drift check = prefix match (CRLF-normalized). Dogfood copy = template + `## Project additions (pi-spine)` block. |
| 2026-12-12 | Step 1 template rewrite | 7-step algorithm (read once → resume → File Scope branch → step loop → before `.DONE` → context limit → REVISE); front matter + FR-WORK-08 comment kept byte-identical; dropped review-level tables, Level 3 row, `scripts/worker-verify.sh`, issue-ticket refs (SP-194/195/695/482/190, #399, v1.1), duplicated order-of-operations section. |
| 2026-12-12 | Step 2 sync | Dogfood copy rebuilt = new template + existing additions block; `startsWith` prefix verified. Drift test rewritten: locks `spine_report_progress`, stall checkpoint, 77%, engine-owned review, `.DONE` exit; every body mention of `spine_review_step` must be prohibition/engine context; forbids `worker-verify` re-hardcoding. Scoped run: 20/20 pass. |
| 2026-12-12 | Step 3 rg scan | `rg -l 'templates/agents/worker\.md\|engine runs\|spine_review_step' tests/` hits: this task's 2 product-template files (template-drift, doctor agent-template-drift — both in scoped Contract run) + worker-backend.test.mjs (asserts tail-hint text from `buildReviewLevelHint`, not template body), worker-prompt.test.mjs (scoped), lanes-parallel.test.mjs (template path as fixture file-scope string only), worker-tools/*.test.mjs (tool handlers/registration), AD-002 fixture PROMPT.md (fixture data). **No product-template body assertions outside the scoped run.** Non-scoped hit files: 28/28 pass. |
| 2026-12-12 | Step 3 verification | lint exit 0; typecheck exit 0; Contract `testCommand` exit 0 (foreground). No failures to fix. Coverage gate not applicable: no application code changed; Contract names no coverage command. `docs/adoption/operator-runbook.md` not affected — it describes engine behaviors (stall grace, `lane.checkpoint_warning`) that remain true and does not quote the worker template body. |

---

## Blockers

*None*

---

## Notes

Release v2.41.0 operator-requested standing-order tightening. Reviewer rubric is SP-945. Skill/PRD alignment is SP-946. File Scope includes `.spine/agents/worker.md` because this repo injects the dogfood copy and doctor requires the installed copy to start with the packaged template.
