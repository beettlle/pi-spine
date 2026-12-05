# SP-909: Advisory File Scope — worker and reviewer prompts, merge guidance — Status

**Current Step:** Complete
**Status:** ✅ Complete
**Last Updated:** 2026-12-05
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Read worker and reviewer context assembly
- [x] Read FR-WORK-06 and reviewer scope text
- [x] Read `MergeConflict` messages
- [x] Note template drift test hits

---

### Step 1: Mode-aware worker and reviewer context
**Status:** ✅ Complete

- [x] Worker advisory block
- [x] Reviewer advisory note

---

### Step 2: Agent templates and merge guidance
**Status:** ✅ Complete

- [x] `templates/agents/worker.md` advisory branch
- [x] `templates/agents/reviewer.md` advisory branch
- [x] `merge.mjs` advisory guidance; real conflicts fail closed

---

### Step 3: Tests
**Status:** ✅ Complete

- [x] `tests/config/file-scope-mode-prompts.test.mjs` green (9 tests pass; worker/reviewer/lane-merge suites stay green)

---

### Step 4: Testing & Verification
**Status:** ✅ Complete

- [x] Lint, Contract `testCommand` (lint exit 0; Contract exit 0 — 38 tests across file-scope-mode-prompts, worker-context, reviewer-context, lane-merge-out-of-scope; typecheck exit 0; full suite green except the documented `.spine/agents` drift test below)

---

### Step 5: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged
- [x] `.DONE` created

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| PROMPT-internal contradiction: Step 2 mandates `templates/agents/{worker,reviewer}.md` edits, but the Do NOT (`Modify .spine/`, #149) forbids re-syncing `.spine/agents/{worker,reviewer}.md`, which `tests/doctor/agent-template-drift.test.mjs` ("pi-spine's own agent prompts start with the packaged templates") enforces. Kept scope: no `.spine/` edits. Evidence: `env -u SPINE_IS_WORKER ./scripts/worker-verify.sh` → exit 1 with exactly this one failure (typecheck, lint, all other tests green). Post-integrate `release:check` will fail on this single test until the two copies are re-synced (prefix-append the new advisory text; precedent sync commit acdc0a12) or a follow-up/amended task does it. | Open — needs operator/planner sync or amendment | templates/agents/worker.md, templates/agents/reviewer.md vs .spine/agents/ |
| `runInit` fixtures already write `lanes.fileScopeMode: "strict"`, so a strict-mode fixture config change is a no-diff commit; `setLanesFileScopeMode` skips the commit when porcelain is clean. | Resolved in test design | tests/config/file-scope-mode-prompts.test.mjs |
| Default reviewer rules profile `neverInclude`s `taskplane-*.mdc`, so reviewer-selection fixtures must use other rule filenames to get auto selection. | Resolved in test design | tests/config/file-scope-mode-prompts.test.mjs |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-04 | Task staged | PROMPT.md and STATUS.md created (narrowed on second pass; skill docs moved to SP-914) |
| 2026-12-05 | Step 0 preflight | Context builders, FR-WORK-06 text, MergeConflict messages, drift-test hits read; gitnexus impact LOW on all three symbols |
| 2026-12-05 | Step 1 committed | 1d8ad90a — advisory hints in worker-context/reviewer-context; strict byte-identical; existing suites green |
| 2026-12-05 | Step 2 committed | 708776c7 — template advisory branches; merge.mjs advisory remediation text, fail-closed behavior unchanged |
| 2026-12-05 | Step 3 committed | 9d2de6dc — tests/config/file-scope-mode-prompts.test.mjs (9 tests) |
| 2026-12-05 | Step 4 verified | lint 0, typecheck 0, Contract testCommand 0; full suite (env -u SPINE_IS_WORKER) green except documented drift test |
| 2026-12-05 | Step 5 delivered | 29cd7afb — discoveries + blocker logged; .DONE created |

---

## Blockers

1. Post-integrate `release:check` will fail on `tests/doctor/agent-template-drift.test.mjs` until `.spine/agents/{worker,reviewer}.md` are re-synced with the SP-909 template text — out of this packet's File Scope and forbidden by its Do NOT (`Modify .spine/`, #149). SP-914 is docs-only (no `templates/`/`.spine/`) and will not pick it up. Remedy: operator/planner sync (precedent commit acdc0a12), or amend this packet to sanction the sync and re-run.

---

## Notes

Release v2.37.0 — Partial #399.
