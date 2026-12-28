# General — Context

**Last Updated:** 2026-12-28 (v2.45.0 shipped; Next → SP-1027)
**Status:** Active
**Next Task ID:** SP-1027

---

## Current State

**Phases 0–9 complete on `main`.** Phase 10 (**standalone branding**, SP-051–055) in progress. Phase 11 (**stall recovery & observability**, SP-056–060) complete. Phase 12 (**agent prompts + 77% coverage**, SP-061–069) staged — see agent prompt improvement backlog below.

Phase 0 — batch `20260531T165700` (TP-002–TP-005). Several Phase 1b tasks required **manual supervisor recovery** after Taskplane worker stalls; see post-mortem.

| Task | Summary | Status |
|------|---------|--------|
| TP-002 | Implement `spine init` + templates | Done |
| TP-003 | Minimal GitHub Actions CI | Done |
| TP-004 | Pi slash command stubs (§15.1) | Done |
| TP-005 | Taskplane testing config + agent overrides | Done |

### Phase 1 — Compat + planner (on main)

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| TP-006 | Batch preflight (FR-BATCH-11) + reconciliation stub | Done | — |
| TP-007 | Taskplane parsers (FR-TASK-01–05) | Done | — |
| TP-008 | Planner + `spine plan` / `/spine-plan` (FR-SCHED-01–04,06) | Done | TP-006, TP-007 |

### Phase 1b — Batch reconciliation UX (on main)

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| TP-009 | Batch status & reconciliation CLI (FR-BATCH-12–14) | Done | TP-006 |
| TP-010 | Batch dismiss & complete lifecycle (FR-BATCH-15–18) | Done | TP-009 |

### Phase 1c — CI hygiene (on main)

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| TP-011 | CI test fixture hardening | Done | TP-010 |

### Phase 2 — Single-lane worker (on main)

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| TP-012 | Single-lane batch engine | Done | TP-011 |
| TP-013 | Checkpoint heartbeat (FR-WORK-09, §18.4) | Done | TP-012 |
| TP-014 | Orchestration journal + batch-state hardening | Done | TP-013 |

### Phase 3 — Recovery + multi-lane (on main)

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| TP-015 | Segment model + lane commit + pause/resume | Done | TP-014 |
| TP-016 | Integrate validation + `spine integrate` | Done | TP-015 |
| TP-017 | Atomic retry + skip-task | Done | TP-016 |
| TP-018 | Archive-first abort | Done | TP-017 |
| TP-019 | Multi-lane engine + mixed-outcome merge | Done | TP-018 |

### Phase 4 — Review + gates (on main)

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| TP-020 | Review tool + fail-closed worker (FR-REV-06, GAP-REV-01) | Done | TP-019 |
| TP-021 | Integrate gate FSM + evidence bundle (§12) | Done | TP-020 |
| TP-022 | Honest batch post-mortem (NFR-OBS-03, GAP-POST-01) | Done | TP-021 |

---

## Execution policy

**Operator runbook:** [`docs/adoption/operator-runbook.md`](../docs/adoption/operator-runbook.md) — install, preflight, start/monitor, land loop, gate races, resume/dismiss/complete, dashboard, Taskplane coexistence, troubleshooting.

1. **Preflight** before every batch: `spine preflight` (clean git, no active batch).
2. **One task per batch** is still recommended for implementation work; **multi-task resume** is supported when a paused or failed batch has multiple tasks/lanes (`spine batch resume`). Multi-task **start** works when the plan shows one wave with parallel lanes (`spine plan <scope>` first).
3. **Land loop:** `spine batch start` → monitor `spine status --diagnose` → `spine gate approve` → `spine integrate` → `spine batch complete` → push `main`.
4. **Never** hand-edit `.spine/batch-state.json`.

**Contract `testCommand` false positives in worker sessions:** Real-pi workers set `SPINE_IS_WORKER=1`. When Contract `testCommand` runs the full test suite, pre-existing tests that call `startBatch` fail with `nested_batch_spawn_blocked` — the batch may show `contract_failed` even though the worker finished (`.DONE`, review APPROVE, scoped tests pass). This is environmental, not a bad task diff. Diagnosis and recovery: operator runbook [§9 — Contract `testCommand` false positives in worker environment](../docs/adoption/operator-runbook.md#contract-testcommand-false-positives-in-worker-environment-issue-132). Prefer scoped `testCommand` matching the PROMPT Testing step; SP-491 will sanitize contract subprocess env ([#155](https://github.com/beettlle/pi-spine/issues/155)).

---

## Next steps — Phase 4 run order

1. Commit Phase 4 packets (if not already on `main`).
2. **`spine batch start TP-020`** — review fail-closed (wave 12).
3. **`spine batch start TP-021`** — integrate gate + evidence (wave 13).
4. **`spine batch start TP-022`** — honest post-mortem (wave 14).
5. **Phase 5 — Dashboard:** `spine batch start TP-023` → TP-025 → TP-026 (see run order below).

### Phase 5 — Operator UX

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| TP-024 | Pending scope + relaxed batch `all` / `spine run pending` | **Done** | TP-022 |
| TP-023 | Dashboard server + SSE snapshot API (§16 backend) | **Done** | TP-024 |
| TP-025 | Dashboard UI panels (§16.1) | **Done** | TP-023 |
| TP-026 | Dashboard parity + `/spine-dashboard` (GAP-UX-03) | **Done** | TP-025 |
| TP-027 | Dashboard CLI startup messaging (URL/port on listen) | **Done** | — |
| TP-028 | `spine doctor` suggests `lanes.maxParallel` | **Done** | — |

### Phase 6 — Compatibility validation (re-opened)

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| TP-029 | Incident regression I-01–I-10, ABC integration fixture, gap list, dogfood report | **Done** | TP-028 |

### Phase 7 — Publish & migration (re-opened)

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| TP-030 | `migrate-from-taskplane`, `--preset taskplane-compat`, npm publish prep | **Done** | TP-029 |

**Orchestration note:** Batch `20260602T181027` originally required a fresh batch after the TP-015 single-task resume limit; TP-039–041 closed multi-task resume (validation, engine, integration + docs).

### Phase 8 — Operator UX + worker tools + multi-task resume (complete)

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| TP-031 | `spine deps` CLI + `/spine-deps` | **Done** | TP-030 |
| TP-032 | Settings editable-field registry | **Done** | TP-030 |
| TP-033 | `spine settings show` CLI | **Done** | TP-032 |
| TP-034 | `spine settings set` CLI | **Done** | TP-033 |
| TP-035 | `/spine-settings` interactive menu (FR-CFG-03) | **Done** | TP-034 |
| TP-036 | `spine_report_progress` core + CLI + heartbeat | **Done** | TP-030 |
| TP-037 | `spine_review_step` Pi tool | **Done** | TP-036 |
| TP-038 | `spine_request_gate` + worker tool registration | **Done** | TP-037 |
| TP-039 | Multi-task resume validation | **Done** | TP-030 |
| TP-040 | Multi-task resume engine + detached | **Done** | TP-039 |
| TP-041 | Multi-task resume integration + docs | **Done** | TP-040 |
| TP-042 | Lane packing vs parallel execution (planner + engine + dashboard) | **Done** | TP-019, TP-026 |

### Phase 9 — Real-project adoption (no npm publish)

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| TP-043 | Local install without npm publish + doctor stale PATH | **Done** | TP-030 |
| TP-044 | Adoption fixture repo + bootstrap checklist | **Done** | TP-043 |
| TP-045 | Taskplane / spine mutual exclusion guard | **Done** | TP-043 |
| TP-046 | FR-CFG-04 env overrides (`SPINE_TASKS_ROOT`, `SPINE_MAX_LANES`) | **Done** | TP-043 |
| TP-047 | Stub-free dogfood sign-off + flaky test fix | **Done** | TP-044 |
| TP-048 | Real pi worker + reviewer E2E | **Done** | TP-047 |
| TP-049 | Operator runbook for external teams | **Done** | TP-048 |
| TP-050 | `createAgentSession` worker backend spike (v1.1) | **Done** | TP-048 |

### Phase 10 — Standalone branding (Taskplane decruft)

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-051 | Default `spine init` + docs rebrand (Phase A) | **Done** | — |
| SP-052 | Rename `src/compat/taskplane` module (Phase B) | **Done** | SP-051 |
| SP-053 | Scaffold `CONTEXT.md` on init | **Done** | SP-051 |
| SP-054 | `create-spine-tasks` skill | **Done** | SP-051, SP-053 |
| SP-055 | Migrate pi-spine repo `taskplane-tasks/` → `spine-tasks/` | **Done** | SP-051 |

### Phase 11 — Stall recovery & operator observability

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-056 | FR-STALL-01 worker output capture on terminal failure (P0) | **Done** | — |
| SP-057 | FR-STALL-02 checkpoint warnings; file-scope must not extend grace (P1) | **Done** | SP-056 |
| SP-058 | FR-STALL-03A salvage inspection (read-only) (P1) | **Done** | SP-056 |
| SP-059 | FR-STALL-03B optional `autoCommitOnStall` WIP commit (P2) | **Done** | SP-058 |
| SP-060 | Epic fixture (SAT-020), runbook, dashboard, gap/PRD closeout (P1) | **Done** | SP-056, SP-057, SP-058 |

**Source brief:** [`docs/features/stall-recovery-improvements-brief.md`](../docs/features/stall-recovery-improvements-brief.md) (SearchATon batch `20260603T002945` / SAT-020).

### Phase 12 — Agent prompts + 77% code coverage

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-061 | 77% line coverage policy — CI, spine-config, worker/reviewer/skill | **Done** | — |
| SP-062 | Worker execution discipline — resume, checkboxes, scope, context limit | **Done** | SP-061 |
| SP-063 | Worker review levels 0–3 + L2+ order of operations | **Done** | SP-062 |
| SP-064 | Commit convention alignment — worker, runner, PRD FR-WORK-03 | **Done** | SP-063 |
| SP-065 | Reviewer template depth — build gate, REVISE cites, rubric, coverage | **Done** | SP-061 |
| SP-066 | Supervisor v1 honest stub — CLI/diagnose guidance, no agent session | **Done** | — |
| SP-067 | Deduplicate runner inline hints vs worker.md | **Done** | SP-064 |
| SP-068 | PRD Appendix C — review levels table | **Done** | — |
| SP-069 | Agent template drift test | **Done** | SP-067 |
| SP-070 | Journal attach test isolation | **Done** | — |
| SP-071 | CI checkpoint-warning git identity fix | **Done** | — |

**Policy:** All spine-orchestrated **code-related** deliverables must maintain **≥77% line coverage** (SP-061).

### Phase 13 — Cursor rules audit remediation (SP-072–081)

**Source:** Brutal audit of pi-spine against `.cursor/rules/` (2026-06-03). Cleanliness **7/10** — strong tests/coverage/fail-closed orchestration; gaps in security (evidence shell exec), dead FR-WORK-05 config, god files, silent PROMPT parse degradation, Cursor↔spine standards parity.

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-072 | Evidence command hardening (no shell, allowlist) | **Done** | — |
| SP-073 | Wire FR-WORK-05 standards into worker context | **Done** | SP-081 |
| SP-074 | Engine strangler: scope + lane modules | **Done** | SP-075 |
| SP-075 | Fail loud on PROMPT parse errors | **Done** | — |
| SP-076 | DRY resume shared core | **Done** | SP-075 |
| SP-077 | Sandbox workerLaunchScript | **Done** | SP-072 |
| SP-078 | Error-path test hardening | **Done** | SP-072 |
| SP-079 | Split spine.mjs CLI router | **Done** | — |
| SP-080 | CI doctor enforce + PR template | **Done** | — |
| SP-081 | Commit `.cursor/rules` for contributors | **Done** | — |

**Suggested run order:**

1. **Wave A (parallel):** `SP-075`, `SP-072`, `SP-081`, `SP-080`, `SP-079`
2. **Wave B:** `SP-073` (after SP-081), `SP-077` + `SP-078` (after SP-072)
3. **Wave C:** `SP-074` (after SP-075), then `SP-076` (after SP-075)

### Phase 16 — Cursor rules auto-discovery (SP-089–094)

**Source:** Design discussion 2026-06-04. Auto-discover `.cursor/rules/` for spine workers with repo profile, committed manifest, micromatch glob match, append `standards[]`, include `taskplane-worker-cursor.mdc`.

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-089 | Parser + profile foundation + micromatch dep | **Done** | — |
| SP-090 | `discoverCursorRules` + committed `.spine/rules-manifest.json` | **Done** | SP-089 |
| SP-091 | `selectRulesForWorker` + glob match (append semantics) | **Done** | SP-090 |
| SP-092 | Worker context integration + journal event | **Done** | SP-091, SP-073 |
| SP-093 | `spine rules` CLI + init + doctor | **Done** | SP-091 |
| SP-094 | Design doc + adoption docs + skill | **Done** | SP-092, SP-093 |

**Product decisions (locked):**

1. `config.standards` non-empty **appends** to auto-selected rules (deduped).
2. **`taskplane-worker-cursor.mdc`** included in default worker profile.
3. **`.spine/rules-manifest.json`** committed to git (not gitignored).
4. Glob matching via **`micromatch`**.

**Suggested run order:**

1. **Serial:** `SP-089` → `SP-090` → `SP-091`
2. **Wave (parallel after SP-091):** `SP-092` + `SP-093` (disjoint file scope; SP-092 needs SP-073 landed first)
3. **Docs:** `SP-094` after SP-092 and SP-093

**Relation to SP-073:** SP-073 delivers static FR-WORK-05 wire; SP-092/093 supersede SP-073 Step 3 init defaults with auto-discovery. Run SP-073 before SP-092, or merge SP-073 first on `main`.

### Phase 15 — Task sizing & long-running worker stalls (batch 20260603T225112)

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-086 | Task sizing guardrails (skill + doctor) | **Done** | — |
| SP-087 | Real-pi stall defaults + batch guidance | **Done** | SP-086 |
| SP-088 | Per-task stall budget from PROMPT Size | **Done** | SP-087 |

**Suggested run order:** `spine batch start SP-086` → land → `SP-087` → land → `SP-088`

### Phase 14 — Orphan running / detached resume (searchATon incident)

**Source:** Consumer bug report — batch `20260603T185308` (searchATon Wave 8). Worker infra failures are expected; **orphan `phase: running`** with dead workerPid/engine is the spine gap.

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-082 | Orphan running reconciliation + enginePid persistence | **Done** | — |
| SP-083 | Detached resume semantics + failure surfacing | **Done** | SP-082 |
| SP-084 | Heartbeat workerPhase / kind semantics | **Done** | — |
| SP-085 | Orphan incident fixture + regression test | **Done** | SP-082 |

**Suggested run order:**

1. **Wave A (parallel):** `SP-082`, `SP-084`
2. **Wave B:** `SP-083`, `SP-085` (after SP-082)

### Phase 17 — Resume parallel-lane orphan (searchATon batch 20260603T224829)

**Source:** Consumer bug report `/Users/cdelgado/Documents/github.com/searchATon/spine-bug-report-batch-20260603T224829.md` (2026-06-04). Extends SP-082: false `running` after `resume --force` when engine dies mid-batch; parallel lane-1 resume; ghost `running` tasks.

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-095 | Orphan detect scoped to post-`batch.resumed` journal window | **Done** | — |
| SP-096 | Per-lane sequential multi-task resume | **Done** | — |
| SP-097 | Resume engine crash → terminal journal + phase | **Done** | SP-096 |
| SP-098 | Incident fixture + doc for batch `20260603T224829` | **Done** | SP-095, SP-097 |

**Suggested run order:**

1. **Wave A (parallel):** `SP-095`, `SP-096` (disjoint file scope: orphan-detect vs resume-multi)
2. **Wave B:** `SP-097` (after SP-096 lands — same `resume-multi.mjs`)
3. **Wave C:** `SP-098` (after SP-095 + SP-097)

### Phase 18 — Global CLI symlink silent no-op (customer bug)

**Source:** Customer bug report (2026-06-04). `npm install -g pi-spine` exposes `spine` as a symlink; `isMainModule` compares unresolved paths → CLI never runs, exit 0 with no output.

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-099 | Symlink-aware `isCliEntrypoint` + all bin entrypoints + regression test | **Done** | — |
| SP-100 | Accept `./scripts/` worker launch script paths (secondary UX) | **Done** | — |

**Suggested run order:**

1. **Wave A (parallel):** `SP-099` + `SP-100` (disjoint scope: `bin/` vs `src/config/`)
2. **Priority:** Land **SP-099** first for operator impact (P0 customer-facing)

**Acceptance (SP-099):** `spine plan pending` via global symlink prints plan or stderr error; never silent exit 0. Direct `node …/bin/spine.mjs` unchanged. CI symlink spawn test.

### Phase 20 — Brutal audit wave (2026-06-05)

**Source:** Three parallel brutal audits (SP-106–108) covering batch reliability, core architecture/CLI, and adoption/test quality. Aggregate cleanliness **6–7/10**.

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-106 | Brutal audit: batch engine & reliability | **Done** | — |
| SP-107 | Brutal audit: core architecture & CLI | **Done** | — |
| SP-108 | Brutal audit: adoption, docs & test quality | **Done** | — |

**Reports:** `spine-tasks/SP-106-audit-batch-reliability/AUDIT-REPORT.md`, `SP-107-…/AUDIT-REPORT.md`, `SP-108-…/AUDIT-REPORT.md`

### Phase 21 — Audit remediation (SP-109–118)

**Source:** Synthesized findings from Phase 20 audits (33 findings → 10 remediation tasks).

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-109 | Fail-loud PROMPT validation in planner/plan | **Done** | — |
| SP-110 | Fix glob scope regex escape | **Done** | — |
| SP-111 | Orphan detect: PID-less ghost running | **Done** | — |
| SP-112 | Spine-config testing defaults + doctor warn | **Done** | — |
| SP-113 | Strangler split resume-multi.mjs | **Done** | — |
| SP-114 | Coverage TEST_GLOBS parity with npm test | **Done** | — |
| SP-115 | Orphan diagnosis taxonomy (worker_orphaned) | **Done** | SP-111 |
| SP-116 | batch-state-io extract + git error surfacing | **Done** | — |
| SP-117 | Detached enginePid persistence symmetry | **Done** | SP-111 |
| SP-118 | Adoption docs + test script hygiene | **Done** | — |
| SP-119 | Require Testing step in docs-only task packets | **Done** | — |

**Batch:** `20260605T191325` (stress test, 10 tasks) — landed on `main`, 596 tests.

### Phase 22 — Stress-test follow-ups (SP-120–122)

**Source:** Operator recovery from batch `20260605T191325` and `20260605T213158`.

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-120 | Batch retry clears stale failed task state | **Done** | — |
| SP-121 | Auto-resolve rules-manifest merge conflicts | **Done** | — |
| SP-122 | Preflight plan validates pending scope only | **Done** | — |

### Phase 20 — v2.0 CDO (coarse) — Cancelled

**Archived:** 2026-06-11 → `spine-tasks/_archive/phase20-coarse/` (SP-123–SP-140).  
**Reason:** M/L packets replaced by S-sized Phase 20b (SP-141–SP-170).

### Phase 20b — v2.0 CDO S-sized splits

**Source:** [docs/PRD-v2.0-implementation-handoff.md §11.1](../docs/PRD-v2.0-implementation-handoff.md#111-task-decomposition--s-sized-sp-141sp-170--active)

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-141 | Config defaults v2 (review, handoff, metrics) | **Done** | SP-122 |
| SP-142 | Contract config validation | **Done** | SP-141 |
| SP-143 | Contract parser | **Done** | SP-142 |
| SP-144 | Contract validate wire-up | **Done** | SP-143 |
| SP-145 | `spine tasks validate` CLI core | **Done** | SP-144 |
| SP-146 | `spine tasks validate` JSON output | **Done** | SP-145 |
| SP-147 | Handoff data assembly | **Done** | SP-142 |
| SP-148 | Handoff render and CLI | **Done** | SP-147 |
| SP-149 | Final verdict parsing | **Done** | SP-142 |
| SP-150 | Final review spawn path | **Done** | SP-149 |
| SP-151 | Engine final review phase | **Done** | SP-150 |
| SP-152 | Engine REVISE cap | **Done** | SP-151 |
| SP-153 | Engine REPLAN and merge block | **Done** | SP-152 |
| SP-154 | Contract verify core | **Done** | SP-144, SP-150 |
| SP-155 | Contract verify engine hook | **Done** | SP-154, SP-151 |
| SP-156 | `needs_replan` taxonomy | **Done** | SP-153 |
| SP-157 | `needs_replan` reconcile | **Done** | SP-156 |
| SP-158 | Task metrics writer | **Done** | SP-153 |
| SP-159 | Batch metrics writer | **Done** | SP-158 |
| SP-160 | Skill explore Step 0 | **Done** | SP-144 |
| SP-161 | Skill Contract template | **Done** | SP-144 |
| SP-162 | Runbook validate and handoff | **Done** | SP-146, SP-148 |
| SP-163 | Runbook replan and metrics | **Done** | SP-157, SP-169 |
| SP-164 | Phase 20 fixtures | **Done** | SP-146, SP-153 |
| SP-165 | Adoption smoke Phase 20 | **Done** | SP-166, SP-157, SP-169 |
| SP-166 | Preflight tasks-validate slash | **Done** | SP-146 |
| SP-167 | Handoff slash and journal | **Done** | SP-148 |
| SP-168 | Agent templates final verdict | **Done** | SP-150, SP-155 |
| SP-169 | `spine metrics show` CLI | **Done** | SP-159 |
| SP-170 | CONTEXT Phase 20b tracking | **Done** | SP-160–169 (leaves) |

**Phase 20b exit criteria (handoff §12.5):**

- [x] `spine tasks validate pending` passes on dogfood pending scope
- [x] Stub batch demonstrates PASS, REVISE cap, REPLAN → `needs_replan`
- [x] Contract verifier runs on `SP-*` tasks with `## Contract`
- [x] `TP-*` legacy tasks validate without Contract
- [x] `spine handoff` + `spine metrics show` operational
- [x] adoption-smoke includes validate step

**Suggested batches (≤3 tasks; real pi workers):**

1. `SP-141` → `SP-142` → `SP-143`+`SP-160` → `SP-144`+`SP-161` → `SP-145` → `SP-146`
2. `SP-147`+`SP-149` → `SP-148`+`SP-150` → `SP-166`
3. `SP-151` → `SP-152` → `SP-153` (serial — engine-lanes)
4. `SP-154` → `SP-155`+`SP-168` → `SP-156` → `SP-157`+`SP-167`
5. `SP-158` → `SP-159`+`SP-169` → `SP-162` → `SP-163` → `SP-164` → `SP-165` → `SP-170`

**Regression gate (each batch):** `npm run typecheck && SPINE_WORKER_STUB=1 npm test`

**Batch:** `20260605T213158` (SP-119–121) — landed on `main`, 606 tests. Lane-2 merge still required manual rules-manifest resolution (SP-121 landed same batch).

**Suggested run order:**

1. **Wave A (parallel):** `SP-109`, `SP-110`, `SP-111`, `SP-112`
2. **Wave B (parallel):** `SP-113`, `SP-114`, `SP-116`, `SP-118`
3. **Wave C (parallel after SP-111):** `SP-115`, `SP-117`

### Phase 19 — Lane worktree devcontainer fix (searchATon batch 20260605T160800)

**Source:** Consumer bug report — searchATon batch `20260605T160800` (2026-06-05). Lane worktrees get container-absolute `.git` gitdir pointers; devcontainer lane-only mounts break host git; worker launch fails without `PI_SPINE_ROOT`; lane commit `git add -A` masks out-of-scope dirty state.

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-101 | Normalize lane worktree gitdir to relative paths + resume repair | **Done** | — |
| SP-102 | `worktreeSetupHook` runner (FR-WT-05) — sandbox, 120s, JSON | **Done** | SP-101 |
| SP-103 | `PI_SPINE_ROOT` in worker spawn env | **Done** | SP-101 |
| SP-104 | Lane commit ordering + scoped dirty filter | **Done** | SP-101, SP-102 |
| SP-105 | Launch failure diagnosis + incident doc | **Done** | SP-104 |

**Suggested run order:**

1. **Wave A:** `SP-101` (gitdir normalization — unblocks host + devcontainer git)
2. **Wave B (parallel after SP-101):** `SP-102` + `SP-103` (disjoint scope: worktree hook vs worker env)
3. **Wave C:** `SP-104` (after SP-101 + SP-102 — hardened lane commit)
4. **Wave D:** `SP-105` (after SP-104 — diagnosis surfaces launch/worktree failures)

**Acceptance (SP-101):** Fresh lane worktrees pass `git status` on host; no absolute `/workspace/...` in `.git` gitfile.

**Suggested spine run order (Phase 13):**

1. **Wave A (parallel):** `SP-061`, `SP-066`, `SP-068`
2. **Wave B (parallel after SP-061):** `SP-062`, `SP-065`
3. **Wave C (serial worker chain):** `SP-063` → `SP-064` → `SP-067` → `SP-069`
4. **Wave D (CI hygiene, parallel when Wave 1 runs):** `SP-071` — fix checkpoint-warning git fixtures (runs 26911437218 / 26911648989)

**Suggested spine run order (Phase 11):**

1. **Wave A:** `node bin/spine.mjs batch start SP-056` (P0 — unblocks diagnose on every stall)
2. **Wave B (parallel after SP-056 lands):** `SP-057` + `SP-058` (disjoint file scope: heartbeat vs salvage module)
3. **Wave C:** `SP-059` (optional; after SP-058)
4. **Wave D:** `SP-060` (integration fixture + docs; after SP-056–058)

**Greenfield init:** `spine init` → `spine-tasks/` with gates, testing, and lane defaults. **Migrants:** `spine migrate-from-taskplane` or `spine init --tasks-root taskplane-tasks` (legacy `--preset taskplane-compat` deprecated).

**Operator docs:** [`docs/adoption/operator-runbook.md`](../docs/adoption/operator-runbook.md)

### Phase 22 — Reliability epic (SP-REL / SP-171–191)

**Source:** [docs/PRD-v2.1-reliability-handoff.md](../docs/PRD-v2.1-reliability-handoff.md)  
**Explore:** [`spine-tasks/_explore/reliability-epic/findings.md`](_explore/reliability-epic/findings.md)

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-171 | Reliability handoff doc | **Done** | SP-170 |
| SP-172 | Explore findings | **Done** | SP-171 |
| SP-173 | Journal timeline reader | **Done** | SP-172 |
| SP-174 | Journal rebuild core | **Done** | SP-173 |
| SP-175 | Reconcile state drift | **Done** | SP-174 |
| SP-176 | Atomic task transition | **Done** | SP-175 |
| SP-177 | Wire atomic transitions | **Done** | SP-176 |
| SP-178 | Real-pi CI workflow | **Done** | SP-172 |
| SP-179 | Multi-task real-pi fixture | **Done** | SP-178 |
| SP-180 | Consumer pilot template | **Done** | SP-179 |
| SP-181 | agentSession doctor | **Done** | SP-177 |
| SP-182 | agentSession abort fail-loud | **Done** | SP-181 |
| SP-183 | agentSession dogfood report | **Done** | SP-182 |
| SP-184 | Resume wait-terminal default | **Done** | SP-175 |
| SP-185 | Doctor worktree health | **Done** | SP-172 |
| SP-186 | Attached-first runbook | **Done** | SP-185 |
| SP-187 | npm publish prep | **Done** | SP-180 |
| SP-188 | Auto wave integrate | **Done** | SP-177 |
| SP-189 | Contract required flip | **Done** | SP-170 |
| SP-190 | Handoff autoWriteOn | **Done** | SP-189 |
| SP-191 | CONTEXT Phase 22 tracking | **Done** | leaves |
| SP-192 | Engine honors worker final review | **Done** | SP-151, SP-179 |

### Phase 22b — Worker wedge epic (SP-193–198)

**Incident:** Batch `20260611T222221` — SP-190 wrote `.DONE` but pi child hung on nested `spine review step`; engine wedged 17m (`doneFound: true`, `task.failed` on manual kill).

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-193 | Post-.DONE worker grace watchdog | **Done** | SP-192 |
| SP-194 | Block nested pi reviewer in worker | **Done** | SP-193 |
| SP-195 | Engine code review phase (RL≥2) | **Done** | SP-194, SP-151 |
| SP-196 | Worker prompt review delegation | **Done** | SP-195 |
| SP-197 | SP-190 wedge incident fixture | **Done** | SP-193, SP-195 |
| SP-198 | Worker wedge epic capstone | **Done** | SP-193–197 |
| SP-199 | Contract placeholder resolution | **Done** | SP-193 |
| SP-200 | Resume opens integrate gate | **Done** | SP-193 |
| SP-201 | Integrate rules-manifest auto-merge | **Done** | SP-193 |
| SP-202 | Pi timeout / stall budget alignment | **Done** | SP-088 |
| SP-203 | Engine review orphan recovery | **Done** | SP-192, SP-200 |
| SP-204 | Post-merge limbo auto-gate | **Done** | SP-200 |

#### Phase 22c — Stress test hotfixes (SP-227–231)

**Incident:** Autonomous SP-205–225 stress test (2026-06-12) — Waves 0–5 landed; Wave 6 (SP-214) blocked on real-pi crash + stub false `.DONE`; batch `20260612T204048` force-dismissed.

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-227 | Preflight git-clean rules-manifest drift | **Done** | SP-201, SP-090 |
| SP-228 | Attached batch land-loop completion | **Done** | SP-204, SP-200 |
| SP-229 | Worker orphan final-review recovery | **Done** | SP-203, SP-193, SP-115 |
| SP-230 | Exit verification stub guard | **Done** | SP-199, SP-115 |
| SP-231 | Phase 23 exit audit helper | **Done** | SP-213, SP-211, SP-212 |
| SP-232 | Pin agent models (worker `--model` pin) | **Done** | SP-212, SP-088 |
| SP-238 | Worker model pin template + runbook | **Done** | SP-232 |

**Suggested batches (hotfixes before SP-214 retry):** SP-227 → SP-228 → SP-229 → (SP-230 + SP-231 parallel) → re-run SP-214 (real pi).

**Post stress-test (2026-06-12):** SP-232/238 — real-pi batches inherited `pi-lmstudio` via `inherit`; worker runner must pass `--model` from spine-config; template/runbook in SP-238.

**Size decomposition (2026-06-12):** Phase 24–26 M tasks split into S/M slices (SP-233–242). SP-218 superseded by SP-235/236. Run model-pin batch before consumer real-pi work.

**Suggested batches:** Land-loop follow-ups closed (SP-203, SP-204). Worker wedge epic closed (SP-193–198, SP-202).

**Phase 22 exit criteria:**

- [x] Journal rebuild parity on incident fixtures
- [x] `state_drift` in `spine status --diagnose`
- [x] Real-pi CI workflow documented and runnable (SP-178; SP-192 engine fix landed — re-run `./scripts/real-pi-adoption-e2e.sh --batch` for sign-off)
- [x] Tier 3 consumer pilot template filled (`docs/adoption/consumer-pilot-report-template.md`, SP-180)
- [x] Attached-first guidance in operator runbook
- [x] CONTEXT Phase 22 complete; worker wedge epic closed (SP-193–198); Next Task ID → SP-205

**Suggested batches:** See handoff §5 — serial Waves B–C before real-pi sign-off (Wave D).

### Phase 23–26 — Ship readiness epic (SP-SHIP / SP-205–226)

**Status:** **In progress** — Phases 23–25 complete on `main`; Phase 26 publish pending (human-gated). Spec at [`docs/PRD-v2.2-ship-readiness-handoff.md`](../docs/PRD-v2.2-ship-readiness-handoff.md).

**Incident (2026-06-12):** Batch `20260612T225744` (SP-215–226) landed stub-only `.DONE` files (`Task: stub`) with no product code. Integrate gate approved; operator reset invalidated all 21 false completions (removed `.DONE` + stub `.reviews/`). Re-run with **real pi** (`unset SPINE_WORKER_STUB`) starting SP-232.

| Phase | Theme | npm? |
|-------|-------|------|
| 23 (P0) | CI trust, engine-lanes split, real-pi CI hardening, doc sync | No |
| 24 (P1) | Consumer pilot, extension tests, dashboard parity, journal export | No |
| 25 (P2) | Journal structural rebuild, supervisor/merger/worker-gate stories | No |
| 26 | npm publish + pi.dev listing (human-gated) | **Final step only** |

**Explore (planned):** `engine-lanes-split` — SP-207 writes `spine-tasks/_explore/engine-lanes-split/findings.md` before SP-208–211 split.

#### Phase 23 — P0 Trust & maintainability

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-205 | Ship readiness handoff doc (PRD cross-links) | **Done** | SP-204 |
| SP-206 | CI trust + SAT-020 guard | **Done** | SP-205 |
| SP-207 | Engine-lanes split explore findings | **Done** | SP-205 |
| SP-208 | Extract wave/tick scheduling module | **Done** | SP-207 |
| SP-209 | Extract lane queue / provisioning | **Done** | SP-208 |
| SP-210 | Extract review-phase wiring | **Done** | SP-209 |
| SP-211 | Extract merge-phase wiring; god-file removal | **Done** | SP-210 |
| SP-212 | Real-pi CI blocking hardening | **Done** | SP-206 |
| SP-213 | Operator doc sync (CONTEXT + readiness) | **Done** | SP-205 |
| SP-214 | Phase 23 exit verification | **Done** | SP-211, SP-212, SP-213 |

**Phase 23 exit criteria (PRD §8):**

- [x] `npm run typecheck && SPINE_WORKER_STUB=1 npm test` — zero failures (772 tests, 2026-06-12)
- [x] No `src/batch/*.mjs` file >500 lines without grandfather list (`spine verify phase23-exit`; `engine-lanes.mjs` split complete)
- [x] Real-pi workflow present; skip-when-absent documented (`.github/workflows/real-pi.yml`, operator runbook)
- [x] CONTEXT.md Phase 23 table aligned with landed work (SP-205–214 Done)
- [x] `real-project-readiness.md` test counts updated

**Suggested batches (Phase 23):** Complete — Phase 24 unblocked.

#### Phase 24 — P1 Prove & parity

| Task | Summary | Size | Status | Deps |
|------|---------|------|--------|------|
| SP-232 | Worker `--model` pin | S | **Done** | SP-212, SP-088 |
| SP-238 | Model pin template + runbook | S | **Done** | SP-232 |
| SP-215 | Consumer pilot stub + skeleton | S | **Done** | SP-214 |
| SP-233 | Consumer pilot real-pi + recovery | M | **Done** | SP-215 |
| SP-216 | Extension slash-command tests ≥70% | M | **Done** | SP-214 |
| SP-217 | Dashboard gate + diagnosis | S | **Done** | SP-214 |
| SP-234 | Dashboard journal tail panel | S | **Done** | SP-217 |
| SP-235 | Journal export jsonl CLI | S | **Done** | SP-214 |
| SP-236 | Journal export markdown timeline | S | **Done** | SP-235 |
| SP-219 | agentSession decision (report) | S | **Done** | SP-214 |
| SP-237 | agentSession doctor alignment | S | **Done** | SP-219 |
| SP-218 | Journal export CLI (superseded) | — | **Done** | → SP-235/236 |
| SP-220 | Phase 24 exit verification | S | **Done** | SP-233, SP-216, SP-234, SP-236, SP-237 |

**Phase 24 exit criteria (PRD §8):**

- [x] Filled consumer pilot report committed under `docs/adoption/` (`consumer-pilot-report-2026-06-12.md`, SP-233)
- [x] `extensions/spine/slash-commands.ts` line coverage ≥70% (92%+; gate in `scripts/coverage-policy.mjs`, SP-216)
- [x] Dashboard default view shows gate + diagnosis + journal affordance (`tests/dashboard/ui-contract.test.mjs`, SP-217/234)
- [x] `spine journal export` documented and tested (`journal-export-*.test.mjs`, operator runbook, SP-235/236)
- [x] agentSession decision recorded in dogfood report + runbook (subprocess default; SP-219/237)
- [x] `npm run typecheck && SPINE_WORKER_STUB=1 npm test` — zero failures (828 tests, 2026-06-13)
- [x] `npm run coverage:check` — 85.77% line (threshold 77%)

**Suggested batches (Phase 24):** Complete — Phase 25 unblocked.

#### Phase 25 — P2 Differentiation

| Task | Summary | Size | Status | Deps |
|------|---------|------|--------|------|
| SP-221 | Journal structural rebuild (core) | M | **Done** | SP-220 |
| SP-240 | Journal rebuild incident fixtures | S | **Done** | SP-221 |
| SP-222 | Supervisor defer documentation | S | **Done** | SP-220 |
| SP-223 | Merger conflict UX spike | S | **Done** | SP-220 |
| SP-241 | Worker gate inventory | S | **Done** | SP-220 |
| SP-224 | Worker manual gate execution | S | **Done** | SP-241 |
| SP-225 | Phase 25 exit verification | S | **Done** | SP-240, SP-222, SP-223, SP-224 |

**Phase 25 exit criteria (PRD §8):**

- [x] FR-SHIP-10 implemented — `journal-rebuild.mjs` structural derivation (SP-221); incident fixture regression + runbook limits vs Babysitter replay (SP-240); not deferred to v2.3
- [x] Supervisor defer documented — runbook §Supervisor deferred (FR-SHIP-11), README honest limits (SP-222)
- [x] Merger/conflict path documented — `docs/design/integrate-conflict-recovery.md`, runbook §4.1; merger-agent explicit non-goal (SP-223)
- [x] Worker gate story resolved — permanent `not_supported` for all gate kinds; runbook §5.1 + README workaround via host `spine gate approve` (SP-241/224)
- [x] `npm run typecheck && SPINE_WORKER_STUB=1 npm test` — zero failures (838 tests, 2026-06-14; unset `SPINE_WORKER_PI_TIMEOUT_MS` in shell)
- [x] `npm run coverage:check` — 85.92% line (threshold 77%)

**Suggested batches (Phase 25):** Complete — Phase 26 unblocked (human-gated publish).

#### Phase 26 — Publish (human-gated)

| Task | Summary | Size | Status | Deps |
|------|---------|------|--------|------|
| SP-242 | npm pre-release checklist + dry-run | S | **Done** | SP-225 |
| SP-226 | npm publish execution (human-gated) | S | **Done** | SP-242 |
| SP-255 | pi.dev listing + post-publish doc sync | M | **Done** | SP-226 |

#### Phase 27 — Reviewer Cursor rules (FR-REV-08)

| Task | Summary | Size | Status | Deps |
|------|---------|------|--------|------|
| SP-246 | Reviewer rules profile section | S | **Done** | — |
| SP-249 | Review scope path resolver | S | **Done** | — |
| SP-247 | Shared selection core refactor | M | **Done** | SP-246 |
| SP-248 | `selectRulesForReviewer` | S | **Done** | SP-247 |
| SP-250 | Reviewer context builder + journal | M | **Done** | SP-248, SP-249 |
| SP-251 | Review spawn rules injection | S | **Done** | SP-250 |
| SP-252 | CLI reviewer rules preview | S | **Done** | SP-248, SP-249 |
| SP-253 | Reviewer rules docs + FR-REV-08 | S | **Done** | SP-251, SP-252 |

**Suggested batches (Phase 27):**

1. **Wave 1 (parallel):** `SP-246` + `SP-249`
2. **Wave 2:** `SP-247`
3. **Wave 3:** `SP-248`
4. **Wave 4:** `SP-250`
5. **Wave 5 (parallel):** `SP-251` + `SP-252`
6. **Wave 6:** `SP-253`

**Regression gate (every batch):** `npm run typecheck && SPINE_WORKER_STUB=1 npm test && npm run coverage:check`

#### Phase 28 — Post-publish hardening (Best-of-N audit 2026-06-17)

**Source:** Headless Best-of-N audit (`scripts/best-of-n.mjs`). Original M packets **SP-257–262 superseded** by S children **SP-263–275** (2026-06-17).

**Agent models (all Phase 28 tasks):** worker `cursor/auto`, reviewer `google/gemini-3.1-pro-preview` (set via `spine settings` before batch).

| Task | Summary | Size | Status | Deps |
|------|---------|------|--------|------|
| SP-256 | Fix `commandExists` pi availability check | S | **Done** | — |
| SP-263 | SAT-020 coverage flake diagnosis | S | **Done** | — |
| SP-264 | SAT-020 coverage stabilization fix | S | **Done** | SP-263 |
| SP-265 | Extract review-shared pure helpers | S | **Done** | — |
| SP-266 | Wire review dedup imports | S | **Done** | SP-265 |
| SP-267 | Extract review-spawn module | S | **Staged** | SP-266 |
| SP-268 | Review-spawn tests and guard regression | S | **Staged** | SP-267 |
| SP-269 | Move config loaders to src/config | S | **Done** | — |
| SP-270 | Rewire batch imports off bin | S | **Done** | SP-269 |
| SP-271 | Rewire cli/migrate + layer inversion test | S | **Done** | SP-269 |
| SP-272 | ESLint flat config and npm script | S | **Done** | — |
| SP-273 | Wire lint into CI and runbook | S | **Done** | SP-272 |
| SP-274 | Add tsconfig.batch and typecheck script | S | **Staged** | SP-271 |
| SP-275 | JSDoc checkJs for batch hot paths | S | **Staged** | SP-274 |
| SP-276 | Best-of-N README documentation | S | **Done** | — |
| SP-277 | CI-first publish doc sync | S | **Done** | — |

**Superseded (`.SUPERSEDED`):** SP-257→263–264, SP-258→265–266, SP-259→267–268, SP-260→269–271, SP-261→272–273, SP-262→274–275

**Suggested batches (remaining — 6 pending):**

1. **Wave 0 (parallel):** `SP-267`, `SP-274`, `SP-281`
2. **Wave 1 (parallel):** `SP-268`, `SP-275`
3. **Wave 2:** ~~`SP-282`~~ → SP-294/295 (superseded, retired 2026-07-04)

Completed Phase 28 slices (`.DONE`): SP-256, SP-263–266, SP-269–273, SP-276–277.

#### Phase 29 — GitHub issue fixes (2026-06-17)

**Source:** Issues [#1](https://github.com/beettlle/pi-spine/issues/1), [#2](https://github.com/beettlle/pi-spine/issues/2), [#3](https://github.com/beettlle/pi-spine/issues/3). Batch `20260618T000943` landed on `main`.

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-278 | Worker review-step delegate (skip nested spawn) | M | **Done** | — | #1 |
| SP-279 | Engine final-review stall recovery | M | **Done** | SP-278 | #2 |
| SP-280 | Post-merge integrate gate auto-open | S | **Done** | — | #3 |

#### Phase 30 — GitHub issue follow-ups (2026-06-18)

**Source:** Issues [#4](https://github.com/beettlle/pi-spine/issues/4), [#5](https://github.com/beettlle/pi-spine/issues/5). Batch `20260618T000943` and `20260618T191236` landed on `main`.

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-281 | Attached batch integrate gate limbo (SP-280 follow-up) | M | **Done** | — | #4 |
| ~~SP-282~~ | Reviewer early artifact honor | M | **Superseded** | — | #5 → SP-294–295 |

#### Phase 31 — GitHub issue follow-ups (2026-06-18, batch 20260618T191236)

**Source:** Open issues [#6](https://github.com/beettlle/pi-spine/issues/6), [#7](https://github.com/beettlle/pi-spine/issues/7), [#8](https://github.com/beettlle/pi-spine/issues/8) filed during batch `20260618T191236` operations.

Each task **closes its issue** in Documentation & Delivery via `gh issue close`.

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-283 | Batch start rejects `.SUPERSEDED` task IDs | S | **Staged** | — | #6 |
| ~~SP-284~~ | Engine orphan resume without manual pause | M | **Superseded** | — | #7 → SP-296–297 |
| SP-285 | Engine reviewer nested spawn env fix | S | **Staged** | SP-268 | #8 |
| SP-294 | Early artifact honor core | S | **Staged** | SP-285 | — |
| SP-295 | Early artifact honor delivery | S | **Staged** | SP-294 | #5 |
| SP-296 | Engine orphan resume core | S | **Staged** | — | — |
| SP-297 | Engine orphan resume delivery | S | **Staged** | SP-296 | #7 |

**Superseded (`.SUPERSEDED`):** SP-282→294–295, SP-284→296–297

**Suggested batches (reliability):**

1. **Wave 0 (parallel):** `SP-268`, `SP-275`, `SP-283`, `SP-296`
2. **Wave 1:** `SP-285`, `SP-297`
3. **Wave 2:** `SP-294`, `SP-295`

FR-SHIP-04 (doc sync, SP-213) closes stale entries in this file's priority backlog.

#### Phase 32 — Spec-kit upstream adoption (compose, don't merge)

**Source:** Spec-kit pattern study — adopt pre-execution authoring gates without integrating `specify` CLI or `.specify/` state. Compose spec-kit (or skill equivalents) upstream; execute with pi-spine batches.

| Task | Summary | Size | Status | Deps |
|------|---------|------|--------|------|
| SP-286 | Path 4 spec-kit upstream docs | S | **Staged** | — |
| SP-287 | Spec persistence models doc | S | **Staged** | — |
| SP-288 | Constitution init template | S | **Staged** | — |
| SP-289 | Skill clarify step (Step A.5) | S | **Staged** | — |
| SP-290 | Skill requirements checklist (Step A.6) | S | **Staged** | SP-289 |
| SP-291 | Skill lean vs full authoring modes | S | **Staged** | SP-289, SP-290 |
| ~~SP-292~~ | `spine tasks analyze` CLI | M | **Superseded** | — | → SP-298–299 |
| SP-293 | Operator authoring approval checklist | S | **Staged** | SP-286, SP-287, SP-291, SP-299 |
| SP-298 | tasks analyze module | S | **Staged** | — |
| SP-299 | tasks analyze CLI delivery | S | **Staged** | SP-298 |

**Superseded (`.SUPERSEDED`):** SP-292→298–299

**Suggested batches (spec-kit):**

1. **Wave 0 (parallel):** `SP-286`, `SP-287`, `SP-288`, `SP-298`
2. **Wave 1:** `SP-289`, `SP-290`, `SP-299`
3. **Wave 2:** `SP-291`, `SP-293`

**Non-goals:** No `specify` CLI dependency, no auto-import of spec-kit `tasks.md`, no `.specify/` state in spine engine.

#### Phase 33 — README trim (pre-release) — **complete**

**Source:** README slim-down plan (Taskplane-style onboarding; ≤180 lines).  
**Explore:** [`spine-tasks/_explore/readme-trim/findings.md`](_explore/readme-trim/findings.md) (2026-06-18, complete)

| Task | Summary | Size | Status | Deps |
|------|---------|------|--------|------|
| SP-300 | README trim inventory (explore findings) | S | **Done** | — |
| SP-301 | Positioning doc extract (`why-pi-spine.md`) | S | **Done** | SP-300 |
| SP-302 | README slim rewrite | M | **Done** | SP-301 |
| SP-303 | Doc absorption gap-fill | M | **Done** | SP-302 |
| SP-304 | Doc index and adoption sync | S | **Done** | SP-302 |
| SP-305 | README release verification | S | **Done** | SP-303, SP-304 |

**Exit criteria (SP-305):**

- [x] `wc -l README.md` ≤ 180 (147 lines)
- [x] No `FR-` / `GAP-` / `NFR-` / `§` in README
- [x] New-user quickstart in README; operator depth in `docs/`
- [x] Version line aligned with `package.json` (v1.0.2)

**Suggested batches:**

1. **Wave 0:** `SP-300`
2. **Wave 1:** `SP-301`
3. **Wave 2:** `SP-302`
4. **Wave 3 (parallel):** `SP-303` + `SP-304`
5. **Wave 4:** `SP-305`

**Regression gate (every batch):** `npm run typecheck && SPINE_WORKER_STUB=1 npm test`

#### Phase 34 — Dashboard UX

**Source:** Operator feedback — duplicate journal tail (SP-306); lane phase visibility (SP-307).

| Task | Summary | Size | Status | Deps |
|------|---------|------|--------|------|
| SP-306 | Remove duplicate dashboard Journal tail panel | S | **Staged** | — |
| SP-307 | Lane activity phase column (journal inference) | M | **Staged** | — |

**Acceptance (SP-306):** No `#default-journal-section`; journal only in `#active-panels`.

**Acceptance (SP-307):** Lanes table **Phase** column; labels from journal + active task (no batch-state schema change).

**Suggested batches:** `SP-306` and `SP-307` are disjoint scope — may run in parallel after preflight.

#### Phase 35 — Review spawn reliability (follow-up)

**Source:** GitHub #12 — SP-306 plan `nested_spawn_blocked` orphaned worker in batch `20260619T020951`.

| Task | Summary | Size | Status | Deps |
|------|---------|------|--------|------|
| SP-308 | Plan review nested_spawn recurrence fix | S | **Staged** | SP-285 |
| SP-309 | Batch resume orphan recovery | S | **Staged** | SP-296 |

**Suggested batch:** `SP-308` `SP-309` after current wave-0 batch lands (disjoint file scope — may run in parallel).

#### Phase 36 — Wave merge reliability

**Source:** GitHub #14 — wave 3 merge conflict on `docs/adoption/operator-runbook.md` in batch `20260619T020951`.

| ID | Title | Size | Status | Depends |
|----|-------|------|--------|---------|
| SP-310 | Wave merge adoption docs conflict resolution | M | **Staged** | SP-305 |

**Suggested batch:** `SP-310` after `SP-308` `SP-309` (depends on SP-305 — landed).

#### Phase 37 — GitHub issue fixes (#15, #16)

**Source:** Open issues [#15](https://github.com/beettlle/pi-spine/issues/15) (merge `git add` on gitignored paths), [#16](https://github.com/beettlle/pi-spine/issues/16) (run-metrics.jsonl breaks preflight git-clean).

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-311 | Merge gitignored path filter | M | **Done** | — | #15 |
| SP-312 | run-metrics.jsonl init gitignore | S | **Done** | — | #16 |

**Suggested batch:** `SP-311` and `SP-312` are disjoint scope — may run in parallel after preflight.

#### Phase 38 — GitHub issue fixes (#18, #19)

**Source:** Open issues [#18](https://github.com/beettlle/pi-spine/issues/18) (worker exit without `.DONE` misdiagnosed as orphan), [#19](https://github.com/beettlle/pi-spine/issues/19) (stall_timeout on long operator matrix tasks).

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-313 | Worker exit without .DONE diagnosis | M | **Done** | — | #18 |
| SP-314 | Contract stall timeout override | M | **Done** | — | #19 |

**Suggested batch:** `SP-313` and `SP-314` are disjoint scope — may run in parallel after preflight.

#### Phase 39 — GitHub issue fixes (#20, #21, #22)

**Source:** Open issues [#20](https://github.com/beettlle/pi-spine/issues/20) (engine_orphaned retry limbo), [#21](https://github.com/beettlle/pi-spine/issues/21) (attached SIGTERM post-merge land loop), [#22](https://github.com/beettlle/pi-spine/issues/22) (integrate blocked by rules-manifest drift).

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-315 | Engine orphan retry recovery | M | **Staged** | — | #20 |
| SP-316 | Attached post-merge SIGTERM land loop | M | **Staged** | — | #21 |
| SP-317 | Integrate rules-manifest drift handling | S | **Staged** | — | #22 |

**Suggested batch:** `SP-315`, `SP-316`, `SP-317` overlap `src/batch/` — plan serializes in lane 1; SP-317 may run after SP-315/316 or in parallel if scope stays disjoint.

#### Phase 40 — Atomic artifact writes (Gemma import #4)

**Source:** Gemma concurrent demo research — crash-safe tmp+rename for orchestration truth files.

| Task | Summary | Size | Status | Deps |
|------|---------|------|--------|------|
| SP-318 | Shared atomic write utility | S | **Staged** | — |
| SP-319 | Atomic batch-state and gate writes | S | **Staged** | SP-318 |
| SP-320 | Atomic evidence and salvage writes | S | **Staged** | SP-318 |
| SP-321 | Atomic worker-output and .DONE | S | **Staged** | SP-318 |

**Suggested batch:** `SP-318` first, then `SP-319`/`SP-320`/`SP-321` in parallel if scopes stay disjoint.

#### Phase 41 — Macro-phase labeling (Gemma import #3)

**Source:** Operator UX — single lifecycle macro-phase distinct from diagnosis and lane activityPhase.

| Task | Summary | Size | Status | Deps |
|------|---------|------|--------|------|
| SP-322 | deriveMacroPhase module | S | **Staged** | — |
| SP-323 | Macro-phase in reconcile and CLI | S | **Staged** | SP-322 |
| SP-324 | Dashboard macro-phase in batch summary | S | **Staged** | SP-322 |

**Suggested batch:** `SP-322` then `SP-323`/`SP-324` in parallel.

#### Phase 42 — Per-lane throughput dashboard (Gemma import #2)

**Source:** Task-based lane productivity (elapsed, done count, tasks/hr) — not LLM token/tps.

| Task | Summary | Size | Status | Deps |
|------|---------|------|--------|------|
| SP-325 | Task metrics laneNumber and durationMs | S | **Staged** | — |
| SP-326 | Per-lane stats derivation module | S | **Staged** | SP-325 |
| SP-327 | Dashboard lane throughput columns | S | **Staged** | SP-326 |
| SP-328 | Dashboard throughput contract tests | S | **Staged** | SP-327 |

**Suggested batch:** serial chain `SP-325` → `SP-326` → `SP-327` → `SP-328`.

#### Phase 43 — Scenario/recipe registry (Gemma import #1)

**Source:** Centralize incident/stub/adoption fixtures; operator `spine scenarios` CLI.

| Task | Summary | Size | Status | Deps |
|------|---------|------|--------|------|
| SP-329 | Scenario registry schema and module | S | **Staged** | — |
| SP-330 | Populate scenario registry entries | S | **Staged** | SP-329 |
| SP-331 | Centralize scenario materialize helpers | S | **Staged** | SP-329, SP-330 |
| SP-332 | spine scenarios CLI | S | **Staged** | SP-329 |
| SP-333 | Adoption smoke recipe and registry docs | S | **Staged** | SP-332 |

**Suggested batch:** `SP-329` → `SP-330`/`SP-332` → `SP-331`/`SP-333`.

**Serial constraint:** Phase 40–42 overlap `src/batch/` with Phase 39 (`SP-315`–`SP-317`) — interleave carefully or finish Phase 39 first.

#### Phase 44 — GitHub issue fixes (#25–#38)

**Source:** Open issues [#25](https://github.com/beettlle/pi-spine/issues/25) through [#38](https://github.com/beettlle/pi-spine/issues/38).

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-334 | Batch retry failed-phase recovery | S | **Staged** | — | #25 |
| ~~SP-335~~ | Batch complete worktree cleanup | M | **Retired** (superseded → SP-350/351) | — | #26 |
| SP-336 | Dashboard heartbeat display fix | S | **Staged** | — | #27 |
| SP-337 | Dismiss orphan worker kill | S | **Staged** | — | #28 |
| SP-338 | Merge failure diagnosis | S | **Staged** | — | #29 |
| SP-339 | Status JSON task progress | S | **Staged** | — | #30 |
| ~~SP-340~~ | Planner file-scope overlap guard | M | **Retired** (superseded → SP-352/353) | — | #31 |
| SP-341 | Worker timeout heartbeat slide | S | **Staged** | — | #32 |
| ~~SP-342~~ | Stub release task guard | M | **Retired** (superseded → SP-349) | — | #33 |
| SP-343 | Attached batch exit after complete | S | **Staged** | — | #34 |
| SP-344 | doneOnDisk semantics alignment | S | **Staged** | SP-338 | #35 |
| SP-345 | Transient orphan debounce | S | **Staged** | — | #36 |
| ~~SP-346~~ | Merge PRD conflict resolution | M | **Retired** (superseded → SP-354/355) | SP-310 | #37 |
| ~~SP-347~~ | Merge blocked terminal phase | M | **Retired** (superseded → SP-356/357) | SP-338 | #38 |

#### Phase 45 — Issue-fix decomposition (#26/#31/#37/#38 splits + #33/#39/#40)

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-349 | Stub contract enforcement | M | **Staged** | — | #33, #40 |
| SP-350 | Worktree cleanup on complete/dismiss | S | **Staged** | — | #26 (partial) |
| SP-351 | Doctor stale-worktrees check | S | **Staged** | SP-350 | #26 |
| SP-352 | Planner overlap detection module | S | **Staged** | — | #31 (partial) |
| SP-353 | Planner overlap plan warnings | S | **Staged** | SP-352 | #31 |
| SP-354 | Merge PRD auto-resolution | S | **Staged** | SP-310 | #37 (partial) |
| SP-355 | Preflight orch conflict warn | S | **Staged** | SP-310 | #37 |
| SP-356 | Merge blocked phase FSM | S | **Staged** | SP-338 | #38 (partial) |
| SP-357 | Attached merge failure exit | S | **Staged** | SP-356 | #38 |
| SP-348 | Post-merge limbo regression fix | S | **Done** | SP-316 | #39 |
| SP-358 | Detached start land loop finalize | M | **Staged** | SP-348, SP-359 | #41 |
| SP-359 | Resume contract review before commit | M | **Staged** | — | #42 |

**Execution order (updated 2026-06-29):** **SP-359** (#42 resume review bypass) must land before re-running **SP-358**; then wave-1 tasks gated on SP-358.

| Wave | Tasks | Rationale |
|------|-------|-----------|
| 0 | **SP-358** | Gatekeeper — detached start must open integrate gate without manual finalize |
| 1 | SP-352, SP-355, SP-336, SP-343, SP-354 + lifecycle cluster (SP-334, SP-337, SP-338, SP-339, SP-341, SP-345, SP-350) | Prevention (planner/preflight/merge PRD) + batch recovery; SP-343 after SP-358 (`attached-runner.mjs`) |
| 2 | SP-353, SP-351, SP-344, SP-356 | Planner warnings, worktree doctor, diagnosis/FSM |
| 3 | SP-357 | Attached merge-failure exit (needs SP-356 + SP-358) |

**Suggested commands:**
```bash
spine batch start SP-358                    # wave 0 — run first, real pi
spine batch start SP-352 SP-355 SP-336      # wave 1 subset — merge prevention (parallel)
spine batch start SP-343                    # attached land-loop UX
spine batch start pending                   # remainder after wave 0 lands
```

**Superseded (retired 2026-07-04 — do not batch):** SP-335, SP-340, SP-342, SP-346, SP-347 — replaced by SP-350–357 / SP-349 (all `.DONE`).

**Done:** SP-348, SP-349.

#### Phase 46 — Operator monitoring toolkit (#43)

**Source:** [Epic #43](https://github.com/beettlle/pi-spine/issues/43) — replace ad-hoc monitor scripts with first-class CLI surfaces (NFR-OBS-04).

**Explore:** [`spine-tasks/_explore/operator-observability-stream/findings.md`](_explore/operator-observability-stream/findings.md) (2026-06-29, complete — deferred Tier 3 agent stream per #52)

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-339 | Status JSON task progress | S | **Staged** | — | #30 |
| SP-360 | `spine watch` | S | **Staged** | — | #44 |
| SP-361 | `spine journal follow` | S | **Staged** | — | #45 |
| SP-362 | `spine wait` | S | **Staged** | SP-360 | #46 |
| SP-363 | Operator monitoring runbook | S | **Staged** | SP-339, SP-360, SP-361, SP-362 | #47 |
| SP-364 | `lane.progress_snapshot` events | M | **Staged** | — | #48 |
| SP-365 | Live lane worker log | M | **Staged** | — | #49 |
| SP-366 | `spine lane logs` CLI | S | **Staged** | SP-365 | #50 |
| SP-367 | Dashboard lane detail panel | M | **Staged** | SP-364, SP-365 | #51 |
| SP-368 | Deferred observability stream explore | L | **Done** | — | #52 |

**Suggested batch waves:**

| Wave | Tasks | GitHub |
|------|-------|--------|
| 0 | SP-339, SP-360, SP-361 | #30, #44, #45 |
| 1 | SP-362, SP-363 | #46, #47 |
| 2 | SP-364, SP-365 | #48, #49 |
| 3 | SP-366, SP-367 | #50, #51 |
| Explore | SP-368 | #52 |

```bash
spine tasks validate SP-360 SP-361 SP-362 SP-363 SP-364 SP-365 SP-366 SP-367 SP-368
spine batch start SP-339 SP-360 SP-361    # wave 0
spine batch start SP-362 SP-363           # wave 1
spine batch start SP-364 SP-365           # wave 2
spine batch start SP-366 SP-367           # wave 3
spine batch start SP-368                  # explore doc (parallel anytime)
```

#### Phase 47 — GitHub open issues (#53–#59)

**Source:** Open issues on [beettlle/pi-spine](https://github.com/beettlle/pi-spine/issues) as of 2026-06-30. Epic **#43** already tracked by Phase 46 (SP-339–SP-368).

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-369 | Reviewer per-type model resolution helpers | S | **Staged** | — | — |
| SP-370 | Wire per-type reviewer model into spawn | S | **Staged** | SP-369 | — |
| SP-371 | Reviewer model settings and doctor | S | **Staged** | SP-370 | — |
| SP-372 | Reviewer model observability and docs | S | **Staged** | SP-371 | #53 |
| SP-373 | Contract verify pre-landed scope satisfaction | S | **Staged** | — | — |
| SP-374 | Preflight warn stale fileScopeMustChange | S | **Staged** | SP-373 | #56 |
| SP-375 | Attached engine honors pause signal | S | **Staged** | — | — |
| SP-376 | Pause fail-loud and retry guard | S | **Staged** | SP-375 | #57 |
| SP-377 | Post-merge limbo regression fixture | S | **Staged** | SP-358 | — |
| SP-378 | Attached merge finalize before engine exit | S | **Staged** | SP-377, SP-348 | #59 |
| SP-379 | Lane queue snapshot helpers | S | **Staged** | — | — |
| SP-380 | Dashboard Running and Queued columns | S | **Staged** | SP-379 | — |
| SP-381 | Dashboard batch assignment task states | S | **Staged** | SP-379 | — |
| SP-382 | Dashboard batch summary task counts | S | **Staged** | SP-379 | — |
| SP-383 | Lane queue dashboard tests and docs | S | **Staged** | SP-380–382 | — |
| SP-384 | Status JSON lane queue parity | S | **Staged** | SP-379, SP-383 | #58 |
| SP-385 | Batch start `--wave` filter | S | **Staged** | — | — |
| SP-386 | Format plan wave command hint | S | **Staged** | SP-385 | — |
| SP-387 | Sequence runner core loop | S | **Staged** | SP-385 | — |
| SP-388 | `spine run sequence` CLI | S | **Staged** | SP-387 | — |
| SP-389 | Sequence state persistence and resume | S | **Staged** | SP-388 | — |
| SP-390 | Sequence auto-approve gate safety | S | **Staged** | SP-387 | — |
| SP-391 | Sequence journal events | S | **Staged** | SP-387 | — |
| SP-392 | Sequence diagnose and dashboard surfaces | S | **Staged** | SP-389, SP-391 | #54 |
| SP-393 | Sequence supervisor daemon explore | L | **Staged** | SP-392 | — |
| SP-398 | Contract comma-in-backtick path parse fix | S | **Staged** | — | #61 |

**Suggested batch waves:**

| Wave | Tasks | GitHub | Notes |
|------|-------|--------|-------|
| A (parallel) | SP-369, SP-373, SP-375, SP-379, SP-385, SP-398 | #53, #56, #57, #58, #54, #61 | Disjoint roots |
| B (serial) | SP-370 → SP-374 → SP-376; SP-380 → SP-381 → SP-382; SP-386; SP-387 | | Dashboard/sequence file-scope chains |
| C (parallel) | SP-371, SP-377, SP-383, SP-388, SP-390 | | |
| D (parallel) | SP-372, SP-378, SP-384, SP-389, SP-391, SP-392 | #53, #59, #58, #54 | SP-391 after SP-390 |
| Explore | SP-393 | #54 Tier 3 | After SP-392 |

```bash
spine tasks validate pending
spine tasks analyze pending
spine plan SP-369 SP-373 SP-375 SP-379 SP-385   # wave A
spine batch start SP-369 SP-373 SP-375 SP-379 SP-385
```

#### Phase 48 — Upstream issue filing (#60)

**Source:** [GitHub #60](https://github.com/beettlle/pi-spine/issues/60) — GitHub issue templates + `spine issue draft` CLI for labeled upstream bug/feature reports. Parallel to Phase 47; does not block #53–#59.

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-394 | GitHub issue templates (`bug` / `enhancement` labels) | S | **Staged** | — | partial #60 |
| SP-395 | Issue draft body assembly module | S | **Staged** | — | — |
| SP-396 | `spine issue draft` CLI + optional `--create` | S | **Staged** | SP-395 | — |
| SP-397 | Operator runbook + operator rule docs | S | **Staged** | SP-394, SP-396 | #60 |

**Suggested batch waves:**

| Wave | Tasks | Notes |
|------|-------|-------|
| 0 (parallel) | SP-394, SP-395 | Disjoint roots; no spine code in SP-394 |
| 1 | SP-396 | After SP-395 |
| 2 | SP-397 | Docs + close #60 |

```bash
spine tasks validate SP-394 SP-395 SP-396 SP-397
spine plan SP-394 SP-395                    # wave 0 — parallel
spine batch start SP-394 SP-395
spine batch start SP-396
spine batch start SP-397
```

#### Phase 49 — Pre-1.2.0 release blockers (#64–#66)

**Source:** Open GitHub bugs filed during batch `20260701T031142` operator session. Target: ship in **1.2.0** before npm publish.

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-399 | Batch CLI `--help` routing | S | **Staged** | — | #64 |
| SP-400 | Batch start `--wave` positional parse fix | S | **Staged** | — | #65 |
| SP-401 | Merge blocked resume + skip succeeded waves | M | **Staged** | SP-356 | #66 |

**Suggested batch waves:**

| Wave | Tasks | Notes |
|------|-------|-------|
| 0 (parallel) | SP-399, SP-400 | Disjoint CLI roots (`bin/spine-batch.mjs`) — serialize if same file conflicts |
| 1 | SP-401 | Resume/merge recovery; run after wave 0 lands |

**Effort estimate (from code paths):** ~5–8 h total — SP-399 ~1–2 h, SP-400 ~1–2 h, SP-401 ~3–5 h.

```bash
spine tasks validate SP-399 SP-400 SP-401
spine plan SP-399 SP-400 SP-401
spine batch start SP-399 SP-400   # wave 0 (or serial: SP-399 then SP-400)
spine batch start SP-401          # wave 1
```

#### Phase 50 — Pre-1.2.0 attached evidence gate (#70)

**Source:** GitHub #70 — gate not opened when attached CLI killed during evidence test collection (batch `20260701T170610`).

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-402 | Attached evidence gate resilience | M | **Staged** | — | #70 |

```bash
spine tasks validate SP-402
spine batch start SP-402 --attached
```

#### Phase 51 — GitHub open issues (#62, #63, #67, #68)

**Source:** Open issues on [beettlle/pi-spine](https://github.com/beettlle/pi-spine/issues) as of 2026-07-01. Epic **#43** already tracked by Phase 46 (SP-339–SP-368); child issues #30, #44–#52 are closed — finish remaining Phase 46 staged tasks, then close epic #43 manually.

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-403 | Tail-state diagnosis headline | S | **Staged** | — | #68 (partial) |
| SP-404 | Dashboard banner tail macro-phase | S | **Staged** | SP-403 | #68 (partial) |
| SP-405 | Wave panel terminal completed | S | **Staged** | SP-379 | #68 (partial) |
| SP-406 | Dashboard tail activity subline | S | **Staged** | SP-403–405 | #68 |
| SP-407 | Stub delivery-only scope detector | S | **Staged** | — | #67 (partial) |
| SP-408 | Stub runner STATUS.md delivery | S | **Staged** | SP-407 | #67 (partial) |
| SP-409 | Stub delivery runbook | S | **Staged** | SP-408 | #67 |
| SP-410 | Contract template parallel semantics | S | **Staged** | SP-398 | #63 (partial) |
| SP-411 | Skill must-not-change guidance | S | **Staged** | SP-410 | #63 (partial) |
| SP-412 | Runbook must-not-change failures | S | **Staged** | SP-410, SP-409 | #63 (partial) |
| SP-413 | Validate spine-tasks must-not warn | S | **Staged** | SP-410–412 | #63 |
| SP-414 | Contract verify scoped diff API | S | **Staged** | — | #62 (partial) |
| SP-415 | Resolve task start commit | S | **Staged** | — | #62 (partial) |
| SP-416 | Serialized lane scoped verify | M | **Staged** | SP-414, SP-415 | #62 (partial) |
| SP-417 | Close #62 serialized lane verify | S | **Staged** | SP-416, SP-409, SP-412 | #62 |

**Suggested batch waves:**

| Wave | Tasks | GitHub | Notes |
|------|-------|--------|-------|
| A (parallel) | SP-403, SP-405, SP-407, SP-410, SP-414, SP-415 | #68, #67, #63, #62 | Disjoint roots |
| B (parallel) | SP-404, SP-408, SP-411, SP-412 | | Docs chains after wave A |
| C | SP-416 | #62 | Scoped verify wiring |
| D (parallel) | SP-406, SP-409, SP-413, SP-417 | #68, #67, #63, #62 | Issue close capstones |

```bash
spine tasks validate SP-403 SP-404 SP-405 SP-406 SP-407 SP-408 SP-409 SP-410 SP-411 SP-412 SP-413 SP-414 SP-415 SP-416 SP-417
spine tasks analyze pending
spine plan SP-403 SP-405 SP-407 SP-410 SP-414 SP-415   # wave A
spine batch start SP-403 SP-405 SP-407 SP-410 SP-414 SP-415
```

#### Phase 52 — GitHub open issues (#71–#96)

**Source:** Open issues on [beettlle/pi-spine](https://github.com/beettlle/pi-spine/issues) as of 2026-07-02. **Policy:** documentation first; then **1 enhancement per 3 bugs** in suggested waves. Epic **#43** remains Phase 46 (SP-339–SP-368 staged). **#92** is a tracking summary — no implementation task. **#79** flag exposure is SP-431 (safety gates remain SP-390).

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-418 | Agent outer loop how-to doc | S | **Staged** | — | #90 (partial) |
| SP-419 | Spine-orchestrate skill + slash | M | **Superseded** | SP-418 | → SP-466, SP-467 |
| SP-420 | Cross-model PROMPT authoring docs | S | **Staged** | — | #84 |
| SP-421 | Diagnosis primary failure class | S | **Staged** | — | #74 |
| SP-422 | Doctor canonical model ids | S | **Staged** | — | #76 |
| SP-423 | Sequence preflight `.pi/` + errors | S | **Staged** | — | #81 |
| SP-424 | Limbo-detect leaf (#83-A) | S | **Done** | — | — |
| SP-425 | Contract failed terminal path | M | **Staged** | SP-421 | #85 |
| SP-426 | Contract verify maxBuffer | S | **Complete** | — | #86 |
| SP-427 | Dirty worktree coverage hygiene | M | **Complete** | — | #73 |
| SP-428 | Resume validation + detached spawn leaves (#83-B/C) | M | **Superseded** | SP-424 | → SP-468, SP-469 |
| SP-429 | Dirty worktree symlink drift | S | **Complete** | — | #87 |
| SP-430 | Gitignored dirty worktree fix | M | **Superseded** | SP-427 | → SP-470, SP-471 |
| SP-431 | Sequence `--auto-approve-gate` flag | S | **Complete** | SP-390 | #79 |
| SP-432 | Import cycle arch guard (#83-D/E) | S | **Staged** | SP-469 | #83 |
| SP-433 | Resume force skip succeeded tasks | M | **Done** | — | #88 |
| SP-434 | Attached engine single-owner lock | M | **Done** | — | #89 |
| SP-435 | Sequence detached false failure exit | S | **Staged** | SP-388 | #72 |
| SP-436 | Isolated base integrate core (#91 slice 1) | M | **Superseded** | — | → SP-474, SP-475 |
| SP-437 | Sequence continue after merge_blocked | S | **Complete** | SP-387 | #82 |
| SP-438 | Flutter worktree adoption docs | S | **Done** | SP-420 | #78/#80 (partial) |
| SP-439 | Integrate false merge conflict | M | **Staged** | — | #93 |
| SP-440 | Supervisor spawn MVP (#71 slice 1) | M | **Complete** | — | — |
| SP-441 | Batch complete stale batch-state | S | **Done** | — | #94 |
| SP-442 | Skip clears failed segment | M | **Staged** | SP-401 | #96 |
| SP-443 | Isolated integrate sync-base + doctor | M | **Superseded** | SP-436 | → SP-476, SP-477 |
| SP-444 | Supervisor config doctor + docs | S | **Staged** | SP-440 | #71 |

**Suggested batch waves (docs first; 3 bugs : 1 enhancement):**

| Wave | Tasks | Mix |
|------|-------|-----|
| **0 (docs)** | SP-418 → SP-420 (serial: shared `operator-runbook.md`) | 2 documentation |
| **1 (docs)** | SP-419, SP-438 | 1 doc delivery + 1 adoption doc (deps SP-418, SP-420) |
| **2** | SP-421, SP-422, SP-423, SP-424 | 3 bugs + 1 enhancement (#83) |
| **3** | SP-425, SP-426, SP-427, SP-428 | 3 bugs + 1 enhancement (#83) |
| **4** | SP-429, SP-430, SP-431, SP-432 | 3 bugs + 1 enhancement (#83 close) |
| **5** | SP-433, SP-434, SP-435, SP-436 | 3 bugs + 1 enhancement (#91) |
| **6** | SP-437, SP-439, SP-441, SP-440 | 3 bugs + 1 enhancement (#71) |
| **7** | SP-442, SP-443, SP-444 | 1 bug + 2 enhancement closeouts |

```bash
spine tasks validate SP-418 SP-419 SP-420 SP-421 SP-422 SP-423 SP-424
spine tasks analyze pending
spine plan SP-418                    # wave 0a — doc first
spine batch start SP-418
spine batch start SP-420               # wave 0b — cross-model docs (after SP-418)
spine batch start SP-419 SP-438               # wave 1 — docs delivery
spine batch start SP-421 SP-422 SP-423 SP-424  # wave 2

#### Phase 53 — Batch reliability (#100, #103, #104) + recovery blockers (#85, #96)

**Source:** Dogfood batch `20260702T153101` recovery pain. Fix FSM/reconcile/dashboard before resuming Phase 52 tail. **Policy:** land Phase 53 on `main` locally (no PRs required); then fresh batch for remaining Phase 52 tasks.

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-445 | doneInLane drift detection | M | **Staged** | — | #100 (partial) |
| SP-446 | Diagnosis for doneInLane pending drift | M | **Staged** | SP-445 | #100 (partial) |
| SP-447 | Dashboard truth for engine_orphaned/drift | M | **Staged** | SP-446 | #100 |
| SP-448 | Resume lane heartbeat refresh | S | **Staged** | — | #100 (partial) |
| SP-449 | Attached pause phase persistence | M | **Staged** | SP-376 | #103 |
| SP-450 | Pi extension conflict doctor + worker guard | M | **Complete** | — | #104 |
| SP-425 | Contract failed terminal path | M | **Complete** | SP-421 | #85 |
| SP-442 | Skip clears failed segment | M | **Staged** | SP-401 | #96 |

**Suggested waves (run after aborting stuck batch `20260702T153101`):**

| Wave | Tasks | Notes |
|------|-------|-------|
| **R0 (recovery FSM)** | SP-449, SP-442 | Pause/skip unblock; parallel if file scopes disjoint |
| **R1 (#100 core)** | SP-445 → SP-446 → SP-447 | Serial chain; SP-448 parallel with R1 |
| **R2 (worker hygiene)** | SP-450, SP-425 | Extension conflicts + contract_failed path |

```bash
# Validate and plan
spine tasks validate SP-445 SP-446 SP-447 SP-448 SP-449 SP-450 SP-425 SP-442
spine tasks analyze pending
spine plan SP-449 SP-442 SP-448 SP-450

# Wave R0 — recovery (stub CI first, then real pi)
SPINE_WORKER_STUB=1 spine batch start SP-449 SP-442
# After land on main:
spine batch start SP-445
spine batch start SP-446
spine batch start SP-447
spine batch start SP-448 SP-450 SP-425   # parallel where plan allows
```

#### Phase 54 — GitHub open issues (#97–#113)

**Source:** Open issues on [beettlle/pi-spine](https://github.com/beettlle/pi-spine/issues) as of 2026-07-02. **#92** remains tracking-only (no task). **Execution policy:** Tier 1 documentation → Tier 2 performance (#98) → Tier 3 **3 bugs : 1 feature** rotation across remaining backlog.

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-451 | Journal read cache | S | **Staged** | — | #98 (partial) |
| SP-452 | Orchestrator poll interval defaults | S | **Staged** | — | #98 (partial) |
| SP-453 | Dashboard shared reconcile snapshot | M | **Staged** | SP-451 | #98 (partial) |
| SP-454 | Orchestrator process model docs | S | **Staged** | SP-451–453 | #98 |
| SP-455 | Heartbeat git porcelain debounce | S | **Staged** | SP-451 | #98 (partial) |
| SP-456 | Reconcile batch light mode | M | **Staged** | SP-452 | #98 (partial) |
| SP-457 | Graphify hook spine batch doc | S | **Complete** | — | #113 (partial) |
| SP-458 | Flutter lane analyzer hygiene | M | **Staged** | SP-438 | #78 |
| SP-459 | Gitignored asset worktree hook | S | **Staged** | SP-438 | #80 |
| SP-460 | Doctor inherit provider auth probe | M | **Staged** | SP-422 | #97 |
| SP-461 | Contract verify resume baseline | M | **Superseded** | SP-415, SP-416 | → SP-478, SP-479 |
| SP-462 | Contract scope base satisfied | S | **Staged** | SP-478 | #105 |
| SP-463 | Graphify-out dirty check exclusion | S | **Staged** | SP-471 | #113 |
| SP-464 | Plan pending empty backlog UX | S | **Staged** | — | #99 |
| SP-465 | Batch size guidance wording | S | **Staged** | — | #106 |

**Suggested execution order (global backlog):**

| Tier | Wave | Tasks | Notes |
|------|------|-------|-------|
| **1 Docs** | D0 | SP-418 → SP-420 | Serial (`operator-runbook.md`) |
| | D1 | SP-466→467, SP-438, SP-363 | #90, #78/#80 partial, #47 |
| | D2 | SP-457 | #113 partial doc |
| **2 Perf** | P0 | SP-451, SP-452 | Parallel |
| | P1 | SP-453 | After SP-451 |
| | P2 | SP-454, SP-455 | Docs + debounce |
| | P3 | SP-456 | After SP-452 |
| **3 Rotation** | C1 | SP-449, SP-442, SP-460 → **SP-464** | 3 bugs + #99 feature |
| | C2 | SP-445→446→447, SP-448 → **SP-465** | #100 chain + #106 |
| | C3 | SP-463, SP-470→471, SP-478 → **SP-432** | #113, #95, #105 + #83 |
| | C4 | SP-462, SP-435, SP-441 → **SP-474→475** | #105, #72, #94 + #91 |
| | C5 | SP-437, SP-439, SP-458 → **SP-440** | #82, #93, #78 + #71 |
| | C6 | SP-459, SP-476→477, **SP-444** | #91 closeouts |

```bash
spine tasks validate SP-451 SP-452 SP-453 SP-454 SP-455 SP-456 SP-457 SP-458 SP-459 SP-460 SP-461 SP-462 SP-463 SP-464 SP-465
spine tasks analyze pending
spine plan SP-418
spine plan SP-451 SP-452
```

#### Phase 55 — Task size decomposition (2026-07-02)

**Source:** Batch size guidance warning on `spine plan pending` (16 M, 0 L). Resized 5 mis-sized M→S; split 6 composite parents into 12 children; split SP-461 into SP-478/479. Parents marked `.SUPERSEDED`.

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-466 | Spine orchestrate skill package | S | **Done** | SP-418 | #90 (partial) |
| SP-467 | Spine orchestrate slash command | S | **Staged** | SP-418, SP-466 | #90 |
| SP-468 | Resume validation leaf (#83-B) | S | **Done** | SP-424 | #83 (partial) |
| SP-469 | Detached spawn leaf (#83-C) | S | **Staged** | SP-424, SP-468 | #83 (partial) |
| SP-470 | Gitignored index vs worktree detection | S | **Staged** | SP-427 | #95 (partial) |
| SP-471 | Gitignored auto-clean before dirty gate | S | **Staged** | SP-427, SP-470 | #95 |
| SP-474 | Integrate base branch snapshot | S | **Staged** | — | #91 (partial) |
| SP-475 | Integrate isolated merge path | M | **Staged** | SP-474 | #91 (partial) |
| SP-476 | Integrate config and doctor warnings | S | **Staged** | SP-475 | #91 (partial) |
| SP-477 | Integrate sync-base CLI and diagnoses | S | **Staged** | SP-475, SP-476 | #91 |
| SP-478 | Contract verify resume baseline | M | **Staged** | SP-415, SP-416 | #105 (partial) |
| SP-479 | Contract CLI friction fixes | S | **Staged** | SP-478 | #105 (partial) |

**Superseded parents:** SP-419, SP-428, SP-430, SP-436, SP-443, SP-461

```bash
spine tasks validate SP-466 SP-467 SP-468 SP-469 SP-470 SP-471 SP-474 SP-475 SP-476 SP-477 SP-478 SP-479
spine tasks analyze pending
spine plan SP-418 SP-466 SP-467
```

#### Phase 56 — Worker conditional -ne (2026-07-02)

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-480 | Worker conditional pi -ne for extension conflicts | S | **Complete** | SP-450 | — |

```bash
spine tasks validate SP-480
spine preflight
spine batch start SP-480
```

#### Phase 57 — v1.4.0 issue fixes (#118, #132, #133)

**Source:** Issues identified for v1.4.0 release. #95 already covered by SP-470/471.

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-488 | Contract failed false positive docs | S | **Complete** | SP-494 | #132 |
| SP-489 | Dashboard failed task highlights | S | **Complete** | — | #133 |
| SP-490 | Contract trailing-slash match | S | **Complete** | — | #118 |

**Suggested batch (all parallel — disjoint file scope):**

```bash
spine tasks validate SP-488 SP-489 SP-490
spine tasks analyze SP-488 SP-489 SP-490
spine plan SP-488 SP-489 SP-490
spine batch start SP-488 SP-489 SP-490
```

#### Phase 58 — v1.5.0 prep (2026-07-04)

**Source:** v1.5.0 release planning — new P0 task packets, skill P0 fixes, closed-issue audit, superseded task retirement.

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-494 | Stet contract integration (v1.5.0 bootstrap) | S | **Complete** | — | — |
| SP-491 | Contract verify worker env isolation | M | **Complete** | SP-494 | #155 |
| SP-492 | Skill fileScopeMustChange for docs-only | S | **Complete** | SP-494 | #139 |
| SP-493 | Skill two-deliverable split test | S | **Complete** | SP-492, SP-494 | #140 |
| SP-437 | Sequence continue after merge_blocked wave | S | **Complete** | SP-387, SP-494 | #82 |
| SP-471 | Gitignored auto-clean before dirty gate | S | **Complete** | SP-427, SP-470, SP-494 | #95 |

**Stet batch policy (current, from SP-828 / v2.27.1; supersedes the v1.5.0 policy):**

- **Prerequisites:** LM Studio at `http://127.0.0.1:1234/v1` with `qwen/qwen3.8-27b` loaded (preset: Enable Thinking off) and OpenJev System One at `http://127.0.0.1:8080` (critic, `systemone_timeout = "90s"`); `stet doctor` exits 0. Without OpenJev, export `STET_CRITIC_ENABLED=false`. Secrets stay env-only (`STET_SYSTEMONE_API_KEY`).
- **Integration:** Option A — `worktreeSetupHook` (`scripts/spine-worktree-setup.sh` opens the session at the pre-worker HEAD and writes `.review/spine-stet-baseline.ref`; skips when `stet` is not on `PATH`) + contract `testCommand` (`docs/stet-overview.md` §1).
- **Review scope:** Code files only; non-code excluded via `.review/config.toml` `exclude_patterns`.
- **Contract:** append `&& bash scripts/spine-stet-contract-run.sh <level>` to the packet's scoped tests. The script fails while `stet list` shows active findings, fails when `stet run` fails, and runs `stet finish` at zero findings. Do not use a full `npm test` in stet-gated contracts: the contract wall clock is 10 minutes and a first stet review takes about 3–5 minutes.
- **Level by task:** docs-only → no stet step; S low-risk → `lenient`; review, gate, diagnosis, security, or config code → `default` (or `strict`).
- **Batch env (required):** `export SPINE_STET_NO_AUTO_FINISH=1` before every `spine batch start` / `resume`. The engine re-runs the Contract at final review (`contract.verified`), and `worktreeSetupHook` opens the session once per lane, not per task. With auto-finish, the worker's passing run clears the session, so the engine's re-run (or the next task on the lane) starts a fresh full review from the lane baseline that can resurface dismissed findings and include earlier tasks' diffs.
- **Concurrency:** `lanes.maxParallel` 2 for stet-gated waves so lanes do not starve LM Studio and OpenJev.
- **Packet scope:** stet-gated packets list `.review/**` in `fileScopeMustNotChange`; `.review/*` except `config.toml` is gitignored.
- **Known hazards:** `stet finish` clears the session, so re-running a passed contract starts a fresh review that can resurface dismissed findings ([stet#8](https://github.com/beettlle/stet/issues/8)). `stet status` `findings:` includes dismissed findings, so count `stet list` instead ([stet#7](https://github.com/beettlle/stet/issues/7)). Stet's default worktree sits under `.review/worktrees/` with no ignore rule, so keep the `.review/*` gitignore ([stet#9](https://github.com/beettlle/stet/issues/9)). On diffs that add new files the reviewer can invent syntax defects; lint/typecheck/test output beats reviewer claims. The lane-commit sanitizer (`git clean -fdX -- .review`) deletes the stet session and `.review/spine-stet-baseline.ref` between tasks serialized on one lane ([#349](https://github.com/beettlle/pi-spine/issues/349)), so Contracts end with `bash scripts/spine-stet-contract-run.sh <level> <task-id>`: the script reads the git-dir baseline copy and reviews from the parent of the task's first lane commit. Keep the main checkout clean while a batch runs; the wave merge checks out the orch branch in place and fails on uncommitted edits.

_v1.5.0 policy (historical):_ `qwen/qwen3-coder-next`, `stet run --auto-finish-zero --quiet`, SP-494 bootstrap.

**Stet findings → GitHub issues:**

When stet reports findings the worker cannot fix in-task:

1. **Project code defects** → open issues on **beettlle/pi-spine** with label `stet` (title: `[stet] <summary> (<file>:<line>)`; body: task id, finding id, file, line, severity, category, message). Use `gh issue create` or `scripts/spine-stet-file-issues.sh`.
2. **stet CLI / tooling bugs** → https://github.com/beettlle/stet/issues (attach `stet doctor` output + config, redact secrets).
3. Do **not** `stet dismiss` to pass contract without fix + issue or documented reason in `STATUS.md`.

**Suggested batch (revised for stet):**

```bash
# Wave 0 — bootstrap (serial)
spine tasks validate SP-494
spine batch start SP-494

# Wave 1 — after SP-494 lands
spine tasks validate SP-492 SP-493 SP-491 SP-437 SP-471 SP-488
spine plan SP-492 SP-493 SP-491
spine batch start SP-492          # skill #139 — then SP-493 (shared SKILL.md; serial)
spine batch start SP-493          # after SP-492
spine batch start SP-491          # P0 bug #155 — disjoint scope; parallel when lanes allow
# SP-437, SP-471, SP-488 per existing deps when ready
```

**Previous suggested batch (superseded by stet wave order above):**

```bash
spine tasks validate SP-491 SP-492 SP-493
spine tasks analyze SP-492 SP-493 SP-491
spine plan SP-492 SP-493 SP-491
spine batch start SP-492          # skill #139 — then SP-493 (shared SKILL.md; serial)
spine batch start SP-493          # after SP-492
spine batch start SP-491          # P0 bug #155 — disjoint scope; parallel with SP-492 wave if lanes allow
```

**Closed-issue audit (open packets referencing closed GitHub issues):**

| Task | Issue | Issue state | Marker | Disposition |
|------|-------|-------------|--------|-------------|
| SP-282 | #5 | CLOSED | `.SUPERSEDED` | **Retired** — use SP-294/295 (done) |
| SP-284 | #7 | CLOSED | `.SUPERSEDED` | **Retired** — use SP-296/297 (done) |
| SP-292 | #11 | CLOSED | `.SUPERSEDED` | **Retired** — use SP-298/299 (done) |
| SP-335 | #26 | CLOSED | `.SUPERSEDED` | **Retired** — use SP-350/351 (done) |
| SP-340 | #31 | CLOSED | `.SUPERSEDED` | **Retired** — use SP-352/353 (done) |
| SP-342 | #33 | CLOSED | `.SUPERSEDED` | **Retired** — use SP-349 (done) |
| SP-346 | #37 | CLOSED | `.SUPERSEDED` | **Retired** — use SP-354/355 (done) |
| SP-347 | #38 | CLOSED | `.SUPERSEDED` | **Retired** — use SP-356/357 (done) |
| SP-419 | #90 | OPEN | `.SUPERSEDED` | **Superseded** — execute SP-466/467 |
| SP-430 | #95 | CLOSED | `.SUPERSEDED` | **Superseded** — finish SP-471 |
| SP-437 | #82 | CLOSED | none | **Complete** — integrated to `main` (batch 20260704T185602) |
| SP-471 | #95 | CLOSED | none | **Complete** — integrated to `main` (batch 20260704T185602) |
| SP-488 | #132 | CLOSED | none | **Complete** — integrated to `main` (batch 20260704T185602) |

**Superseded SP-2xx/3xx retirement (2026-07-04):** SP-282, SP-284, SP-292, SP-335, SP-340, SP-342, SP-346, SP-347 already have `.SUPERSEDED` markers and completed successors. Planner excludes them from `spine plan pending`. Do not re-batch; use replacement task IDs above.

**v1.5.0 release:** Shipped as npm `pi-spine@1.5.0` (tag `v1.5.0`). Batches: `20260704T182954` (SP-494), `20260704T185602` (wave 1), `20260704T205637` (SP-493).

**Next (stet feedback loop):** v1.5.0 contract path auto-finishes zero-finding sessions, so `.review/history.jsonl` is absent until dismissals occur. Audit and next-release proposals: `docs/features/stet-feedback-loop-brief.md`.

#### Phase 59 — v1.8.1 reconciliation epic (SP-REC)

**Source:** [`docs/PRD-v1.8.1-reconciliation-handoff.md`](../docs/PRD-v1.8.1-reconciliation-handoff.md), [`docs/release/stabilization-roadmap-v1.8-v2.0.md`](../docs/release/stabilization-roadmap-v1.8-v2.0.md)

| Task | Summary | Size | Status | Deps | Closes |
|------|---------|------|--------|------|--------|
| SP-511 | Reconciliation v1.8.1 explore findings | S | **Done** | — | — |
| SP-512 | Drift retry deadlock fix | S | **Done** | SP-511 | #170 |
| SP-513 | Pause/resume SIGTERM engine orphan | S | **Done** | SP-511 | #184 |
| SP-514 | v1.8.1 incident fixtures | S | **Done** | SP-512, SP-513 | — |
| SP-515 | Macro phase active workers | S | **Done** | SP-512 | #165 |
| SP-516 | Status classification alignment | S | **Done** | SP-512 | #166 |
| SP-517 | Dashboard wave completed under drift | S | **Done** | SP-512 | #186 |
| SP-518 | Attached SIGKILL orphan guard | S | **Done** | — | #163 (Partial) |
| SP-519 | State drift recovery docs | S | **Done** | SP-512 | #168 |
| SP-520 | CONTEXT Phase 59 capstone | S | **Done** | SP-511–519 | — |
| SP-442 | Skip clears failed segment | M | **Staged** | SP-401 | #96 |
| SP-445 | doneInLane drift detection | M | **Staged** | — | #100 (Partial) |
| SP-446 | Diagnosis doneInLane pending | M | **Staged** | SP-445 | #100 (Partial) |
| SP-447 | Dashboard orphan truth | M | **Staged** | SP-446 | #100 (Partial) |
| SP-448 | Resume heartbeat refresh | S | **Staged** | — | #100 (Partial) |
| SP-449 | Attached pause phase persistence | M | **Staged** | SP-376 | #103 |

**Suggested batches (patch S-first):**

```bash
spine tasks validate SP-511 SP-512 SP-513 SP-514 SP-515 SP-516 SP-517 SP-518 SP-519 SP-520
spine plan SP-511
spine batch start SP-511
spine batch start SP-512
spine batch start SP-513
spine batch start SP-514 SP-515 SP-516 SP-518
spine batch start SP-517 SP-519
spine batch start SP-520
```

**Phase 59 exit criteria (handoff §10):**

- [x] Incident journals `20260705T210857` and `20260706T052912` replay to terminal success without manual batch-state JSON edits (SP-514)
- [x] `state_drift` with lane `.DONE` + review APPROVE suggests command that succeeds (not `retry` on `running`) (SP-512)
- [x] One pause/resume cycle during release-scale batch does not leave `engine_orphaned` (SP-513)
- [x] Macro phase not `Failed` when batch phase `running` and lane PIDs alive ([#165](https://github.com/beettlle/pi-spine/issues/165)) (SP-515)
- [x] Dashboard wave panel does not show `[completed]` when diagnosis is `state_drift` / `engine_orphaned` ([#186](https://github.com/beettlle/pi-spine/issues/186)) (SP-517)
- [x] Issues #170, #184, #165, #166, #186, #168 closed (or Partial with documented remainder)
- [ ] Open GitHub issues ≤ ~35 (down from ~48 baseline) — operator audit pending
- [x] CONTEXT Phase 59 complete; Next Task ID → SP-521

**Patch release minimum (SP-511–519):** complete. **Follow-up (v1.8.2 or override):** staged SP-442, SP-445–449 remain in table above.

**Future phases (handoffs only — tasks not yet authored):**

### Phase 60 — v1.9.0 contract guardrails (SP-CTR)

**Handoff:** [`docs/PRD-v1.9.0-contract-guardrails-handoff.md`](../docs/PRD-v1.9.0-contract-guardrails-handoff.md)

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-373 | Contract pre-landed verify | Done | — |
| SP-374 | Preflight prelanded warn (#56) | Done | SP-373 |
| SP-410 | Contract template parallel semantics | Done | — |
| SP-411–412 | must-not-change skill + runbook | Done | SP-410 |
| SP-413 | tasks validate must-not warn | Done | SP-410 |
| SP-414–417 | Serialized lane scoped verify (#62) | Done | SP-414 |
| SP-478 | Contract verify resume baseline | Done | SP-415 |
| SP-479 | Contract CLI friction (#105) | Done | SP-478 |
| SP-521 | Scoped contract verify warn (v1.8.1) | Done | SP-520 |
| SP-522 | Validate npm test -- scope (#187, #141) | Done | — |
| SP-523 | Skill scoped testCommand (#141) | Done | SP-522 |
| SP-524 | Planner wave >8 warn (#143) | Done | — |
| SP-525 | Skill docs-only scope (#142) | Done | — |
| SP-526 | fileScope resume baseline (#171) | Done | SP-478 |
| SP-527 | Preflight stale fileScope redirect (#159) | Done | SP-373 |
| SP-528 | CI flutter-analyzer ubuntu (#174) | Done | — |
| SP-529 | CONTEXT Phase 60 capstone | Done | SP-522–528 |

```bash
spine tasks validate SP-522 SP-523 SP-524 SP-525 SP-526 SP-527 SP-528 SP-529
spine plan SP-522,SP-523,SP-524,SP-525,SP-526,SP-527,SP-528,SP-529
spine batch start SP-522,SP-523,SP-524,SP-525,SP-526,SP-527,SP-528,SP-529 --wave 0
```

**Phase 60 exit criteria (handoff §10):**

- [x] `spine tasks validate` fails/warns on `testCommand: npm test -- tests/foo.test.mjs`
- [x] 10-task dogfood batch: zero collateral full-suite `contract_failed` from unrelated LOC policy
- [x] `spine preflight` warns on release scope with bad testCommand patterns
- [x] #171, #187, #174, #141–#144 closed (operator verify on GitHub)
- [x] create-spine-tasks skill documents scoped `node --test` pattern
- [x] CONTEXT Phase 60 complete; Next Task ID → SP-530

- Phase 61 — v1.10.0 release harness: [`docs/PRD-v1.10.0-release-harness-handoff.md`](../docs/PRD-v1.10.0-release-harness-handoff.md)
- Phase 62 — v2.0.0 automation proof: [`docs/PRD-v2.0.0-automation-proof-handoff.md`](../docs/PRD-v2.0.0-automation-proof-handoff.md)

### Phase 61 — v1.10.0 release harness (SP-HARNESS)

**Handoff:** [`docs/PRD-v1.10.0-release-harness-handoff.md`](../docs/PRD-v1.10.0-release-harness-handoff.md)  
**Manifest:** [`spine-tasks/_authoring/release-v1.10.0/manifest.md`](_authoring/release-v1.10.0/manifest.md)  
**Example:** [`docs/release/manifest-v1.10.0-example.md`](../docs/release/manifest-v1.10.0-example.md)

| Task | Summary | Status | Deps | Issue |
|------|---------|--------|------|-------|
| SP-530 | release:check skill gate | Done | — | #175 |
| SP-531 | tag CI gate | Done | SP-530 | #156 |
| SP-532 | complete waits engine | Done | — | #173 |
| SP-533 | concurrent resume failfast | Done | SP-434 | #167 |
| SP-534 | detached policy docs | Done | SP-530, SP-531 | #185 |
| SP-535 | release manifest format | Done | — | #54 |
| SP-536 | sequence release profile | Done | SP-388, SP-535 | #54 |
| SP-538 | review retry crash_recovered | Done | — | #188 |
| SP-537 | CONTEXT Phase 61 capstone | Done | leaves | — |

```bash
spine tasks validate SP-530 SP-531 SP-532 SP-533 SP-534 SP-535 SP-536 SP-538 SP-537
spine plan SP-530,SP-531,SP-532,SP-533,SP-534,SP-535,SP-536,SP-538,SP-537
spine batch start SP-530,SP-532,SP-533,SP-538 --wave 0
```

**Phase 61 exit criteria (handoff §10):**

- [x] `spine-release-operator` skill blocks `npm version` when `npm run release:check` fails (SP-530)
- [x] Tag push requires release-safe CI profile green ([#156](https://github.com/beettlle/pi-spine/issues/156)) (SP-531)
- [x] `batch complete` does not archive active engine ([#173](https://github.com/beettlle/pi-spine/issues/173)) (SP-532)
- [x] Second concurrent `resume --force` fails with clear error ([#167](https://github.com/beettlle/pi-spine/issues/167)) (SP-533)
- [x] Worktree cleanup on dismiss/complete ([#169](https://github.com/beettlle/pi-spine/issues/169)) (SP-350, SP-351 — prerequisites)
- [x] `spine run sequence <manifest>` documented and tested for release scope (SP-535, SP-536)
- [ ] Patch release (5 tasks) dry-run: gate approvals only — operator sign-off pending
- [ ] Open GitHub issues ≤ ~15 — operator audit pending
- [x] CONTEXT Phase 61 complete; Next Task ID → SP-539

**Prerequisites (Done on main):** SP-350, SP-351, SP-360, SP-362, SP-388, SP-389, SP-391, SP-392, SP-434

### Phase 61b — v1.10.1 stabilization (SP-STAB)

**Handoff:** [`docs/PRD-v1.10.1-stabilization-handoff.md`](../docs/PRD-v1.10.1-stabilization-handoff.md)  
**Manifest:** [`spine-tasks/_authoring/release-v1.10.1/manifest.md`](_authoring/release-v1.10.1/manifest.md)  
**Example:** [`docs/release/manifest-v1.10.1-example.md`](../docs/release/manifest-v1.10.1-example.md)

| Task | Summary | Status | Deps | Issue |
|------|---------|--------|------|-------|
| SP-539 | attached parent-died guard | Done | — | #163 |
| SP-540 | validate npm test hardfail | Done | — | #187 |
| SP-541 | contract-verify npm guard | Done | SP-540 | #187 |
| SP-542 | CONTEXT Phase 61b capstone | Done | SP-539, SP-540 | — |

```bash
spine tasks validate SP-539 SP-540 SP-541 SP-542
spine plan SP-539,SP-540,SP-541,SP-542
spine run sequence SP-539,SP-540,SP-541,SP-542 --dry-run
```

**Phase 61b exit criteria (handoff §10):**

- [x] Attached engine journals `engine.parent_died` and reconciles ([#163](https://github.com/beettlle/pi-spine/issues/163)) (SP-539)
- [x] `batch start|resume --attached` fails fast in risky shells (SP-539)
- [x] `spine tasks validate` errors on `npm test --` for required/S/M ([#187](https://github.com/beettlle/pi-spine/issues/187)) (SP-540)
- [x] contract-verify refuses `npm test --` at runtime (SP-541)
- [ ] GitHub issues #174, #173, #167, #188 closed at publish
- [ ] GitHub issues #163, #187 closed after merge
- [ ] Open P1 bugs = 0 before v2.0.0 proof
- [x] CONTEXT Phase 61b complete; Next Task ID → SP-543
- [ ] `npm version patch` → v1.10.1 published

**Patch release progress:** SP-539–542 landed on `main`; publish pending operator approval.

**Handoff to v2.0.0:** After v1.10.1 exit criteria met, proceed to [`docs/PRD-v2.0.0-automation-proof-handoff.md`](../docs/PRD-v2.0.0-automation-proof-handoff.md) (Phase 62 — SP-AUTO).

### Phase 62 — v2.0.0 automation proof (SP-AUTO)

**Handoff:** [`docs/PRD-v2.0.0-automation-proof-handoff.md`](../docs/PRD-v2.0.0-automation-proof-handoff.md)  
**Manifest:** [`docs/release/manifest-v2.0.0-proof.md`](../docs/release/manifest-v2.0.0-proof.md) (SP-543)  
**Signoff checklist:** [`docs/release/automation-signoff-checklist.md`](../docs/release/automation-signoff-checklist.md) (SP-544)  
**Proof runbook:** [`docs/release/v2.0.0-proof-runbook.md`](../docs/release/v2.0.0-proof-runbook.md) (SP-550)

| Task | Summary | Status | Deps | Issue |
|------|---------|--------|------|-------|
| SP-543 | proof release manifest | Done | — | — |
| SP-544 | automation signoff checklist | Done | — | — |
| SP-545 | release-proof-gate script | Done | SP-544 | — |
| SP-546 | best-of-n external project-root | Done | SP-543 | #119 |
| SP-547 | dashboard retry-then-succeed display | Done | SP-543 | #161 |
| SP-548 | subprocess heartbeat observability | Done | SP-543 | #134 |
| SP-549 | create-spine-tasks template hygiene | Done | SP-543 | #144, #145 |
| SP-550 | proof post-mortem runbook | Done | SP-544–549 | — |
| SP-551 | CONTEXT Phase 62 capstone | Done | SP-543–550 | — |

```bash
spine tasks validate SP-543 SP-544 SP-545 SP-546 SP-547 SP-548 SP-549 SP-550 SP-551
spine plan SP-543,SP-544,SP-545,SP-546,SP-547,SP-548,SP-549,SP-550,SP-551
spine run sequence SP-543,SP-544,SP-545,SP-546,SP-547,SP-548,SP-549,SP-550,SP-551 --auto-approve-gate --detached
```

**Phase 62 exit criteria (handoff §8):**

- [ ] Operator started **one** autonomous or sequence-driven release session — **waived** (four per-wave batches; see [post-mortem](../docs/release/proof-v2.0.0-post-mortem.md))
- [ ] **Zero** manual `spine batch pause`, `retry`, or `resume --force` during waves — **waived** (wave 0 SP-544 `GitignoredDirtyWorktree` recovery)
- [x] Human actions limited to: `spine gate approve` (per wave) + explicit publish approval (+ wave 0 recovery)
- [x] All manifest-scoped tasks `.DONE` on `main` (SP-543–551)
- [x] `spine plan <manifest-scope>` shows 0 pending
- [x] `npm run release:check` green before tag (`48709fea`, 89.21% coverage)
- [x] Open GitHub issues **decreased** vs proof start (30 → 29, Δ −1)
- [x] Post-mortem committed: [`proof-v2.0.0-post-mortem.md`](../docs/release/proof-v2.0.0-post-mortem.md) + journal exports
- [x] [`docs/release/automation-signoff-checklist.md`](../docs/release/automation-signoff-checklist.md) attested (M-AUTO-01 waived)
- [x] CONTEXT Phase 62 complete; Next Task ID → SP-552
- [x] **v2.0.0 published** — tag `aff1343d`, npm `pi-spine@2.0.0`

**Phase 62 complete.** Proof post-mortem: [`docs/release/proof-v2.0.0-post-mortem.md`](../docs/release/proof-v2.0.0-post-mortem.md).

### Phase 63 — v2.1.0 backlog drain (SP-REL210)

**Handoff:** [`docs/PRD-v2.1.0-backlog-drain-handoff.md`](../docs/PRD-v2.1.0-backlog-drain-handoff.md)  
**Manifest:** [`docs/release/manifest-v2.1.0.md`](../docs/release/manifest-v2.1.0.md) (SP-553)  
**Authoring:** [`spine-tasks/_authoring/release-v2.1.0/manifest.md`](_authoring/release-v2.1.0/manifest.md)

| Task | Summary | Status | Deps | Issue |
|------|---------|--------|------|-------|
| SP-552 | v2.1.0 handoff PRD | Done | — | — |
| SP-553 | release manifest | Done | SP-552 | — |
| SP-554 | regression gate script | Done | SP-553 | — |
| SP-555 | worktree cleanup completion | Done | SP-553 | #169 |
| SP-556 | CI guard reconcile cwd | Done | SP-553 | #157 |
| SP-557 | duplicate step validator | Done | SP-553 | #148 |
| SP-558 | skill authoring polish | Done | SP-553 | #146–150 |
| SP-559 | doctor duplicate install | Done | SP-553 | #128 |
| SP-560 | agent detached UX | Done | SP-553 | #185 |
| SP-561 | maturity matrix doc | Done | SP-553 | #129 |
| SP-562 | preversion release:check hook | Done | SP-554 | #175 |
| SP-563 | GitHub backlog hygiene | Done | SP-555–562 | hygiene |
| SP-564 | CONTEXT Phase 63 capstone | Done | SP-552–563 | — |

```bash
spine tasks validate SP-552 SP-553 SP-554 SP-555 SP-556 SP-557 SP-558 SP-559 SP-560 SP-561 SP-562 SP-563 SP-564
spine plan SP-552,SP-553,SP-554,SP-555,SP-556,SP-557,SP-558,SP-559,SP-560,SP-561,SP-562,SP-563,SP-564
spine run sequence SP-552,SP-553,SP-554,SP-555,SP-556,SP-557,SP-558,SP-559,SP-560,SP-561,SP-562,SP-563,SP-564 --detached
```

**Phase 63 exit criteria (handoff §8):**

- [x] Operator approved manifest scope (SP-553 — 2026-07-09)
- [x] All manifest-scoped tasks `.DONE` on `main` (SP-552–564)
- [x] `npm run release:check` green before tag (SP-554 gate + SP-562 preversion hook)
- [x] Open GitHub issues decreased vs baseline 29 (29 → 24, Δ −5)
- [x] Hygiene issues closed (SP-563 — #130, #171, #156, #141, #125)
- [x] CONTEXT Phase 63 complete; Next Task ID → SP-565
- [ ] **v2.1.0 published** (operator approval — release operator Phase 6)

**Phase 63 complete.** Manifest: [`docs/release/manifest-v2.1.0.md`](../docs/release/manifest-v2.1.0.md).

### Phase 64 — v2.2.0 backlog drain (SP-REL220)

**Handoff:** [`docs/PRD-v2.2.0-backlog-drain-handoff.md`](../docs/PRD-v2.2.0-backlog-drain-handoff.md)  
**Manifest:** [`docs/release/manifest-v2.2.0.md`](../docs/release/manifest-v2.2.0.md) (SP-566)  
**Authoring:** [`spine-tasks/_authoring/release-v2.2.0/manifest.md`](_authoring/release-v2.2.0/manifest.md)  
**Explore:** [`spine-tasks/_explore/done-marker-fail-closed/findings.md`](_explore/done-marker-fail-closed/findings.md) — #190 fail-closed (SP-568)

| Task | Summary | Status | Deps | Issue |
|------|---------|--------|------|-------|
| SP-565 | v2.2.0 handoff PRD | Done | — | — |
| SP-566 | release manifest | Done | SP-565 | — |
| SP-567 | regression gate script | Done | SP-566 | — |
| SP-568 | done-marker explore (#190) | Done | SP-566 | #190 |
| SP-569 | done-marker fail-closed engine | Done | SP-568 | #190 |
| SP-570 | operator salvage list | Done | SP-567 | #158 |
| SP-571 | operator salvage integrate | Done | SP-570 | #158 |
| SP-572 | GitHub backlog hygiene | Done | SP-569, SP-571 | hygiene |
| SP-573 | CONTEXT Phase 64 capstone | Done | SP-565–572 | — |

```bash
spine tasks validate SP-565 SP-566 SP-567 SP-568 SP-569 SP-570 SP-571 SP-572 SP-573
spine plan SP-565,SP-566,SP-567,SP-568,SP-569,SP-570,SP-571,SP-572,SP-573
spine run sequence SP-565,SP-566,SP-567,SP-568,SP-569,SP-570,SP-571,SP-572,SP-573 --detached
```

**Phase 64 exit criteria (handoff §8):**

- [x] Operator approved manifest scope (SP-566 — 2026-07-09)
- [x] All manifest-scoped tasks `.DONE` on `main` (SP-565–573)
- [x] `npm run release:check` green before tag (`69a1d02c`, 88.99% coverage)
- [x] Open GitHub issues decreased vs baseline 22 (22 → 12, Δ −10; target <15 met)
- [x] #190 fail-closed with regression tests (SP-569 — `done-marker-fail-closed.test.mjs`)
- [x] #158 salvage documented in runbook (SP-571 — `spine batch salvage --integrate`)
- [x] Hygiene issues closed (SP-572 — #128, #129, #146–#150, #175, #185)
- [x] CONTEXT Phase 64 complete; Next Task ID → SP-574
- [x] **v2.2.0 published** — tag `v2.2.0`, npm `pi-spine@2.2.0` (2026-07-10); CI `29069234480`, Release `29069235335`

**Phase 64 complete.** Manifest: [`docs/release/manifest-v2.2.0.md`](../docs/release/manifest-v2.2.0.md). Explore: [`done-marker-fail-closed`](_explore/done-marker-fail-closed/findings.md).

### Phase 65 — v2.3.0 batch module split (SP-REL230)

**Handoff:** [`docs/PRD-v2.3.0-module-split-handoff.md`](../docs/PRD-v2.3.0-module-split-handoff.md)  
**Manifest:** [`docs/release/manifest-v2.3.0.md`](../docs/release/manifest-v2.3.0.md) (SP-575 — operator approval pending)  
**Authoring:** [`spine-tasks/_authoring/release-v2.3.0/`](_authoring/release-v2.3.0/) — clarify, checklist, analyze  
**Explore:** [`spine-tasks/_explore/batch-module-split-v23/findings.md`](_explore/batch-module-split-v23/findings.md) — 16 grandfathered modules; verified SP-577 (2026-07-10)

| Task | Summary | Status | Deps | Issue |
|------|---------|--------|------|-------|
| SP-574 | v2.3.0 handoff PRD | Done | — | — |
| SP-575 | release manifest | Done | SP-574 | — |
| SP-576 | regression gate script | Done | SP-575 | — |
| SP-577 | module-split explore | Done | SP-575 | — |
| SP-578 | extract reconcile-classify | Done | SP-577 | partial #117 |
| SP-596 | extract reconcile-diagnosis | Done | SP-578 | partial #117 |
| SP-579 | extract review-artifacts | Done | SP-577 | partial #117 |
| SP-597 | extract review-spawn remainder | Done | SP-579 | partial #117 |
| SP-580 | extract detached-diagnostics | Done | SP-577 | partial #117 |
| SP-598 | thin detached-start shim | Done | SP-580 | partial #117 |
| SP-581 | extract worker-spawn | Done | SP-577 | partial #117 |
| SP-599 | extract worker-heartbeat | Done | SP-581 | partial #117 |
| SP-582 | extract sequence-plan | Done | SP-577, SP-599 | partial #117 |
| SP-600 | extract sequence-run | Done | SP-582 | partial #117 |
| SP-583 | extract lane-dirty-check-git | Done | SP-577, SP-599 | partial #117 |
| SP-601 | lane-dirty commit paths | Done | SP-583 | partial #117 |
| SP-584 | extract journal-rebuild-structural | Done | SP-577, SP-599 | partial #117 |
| SP-602 | extract journal-rebuild-drift | Staged (lane-4) | SP-584 | partial #117 |
| SP-585 | extract contract-parse | Done | SP-577, SP-599 | partial #117 |
| SP-603 | extract contract-exec | Done | SP-585 | partial #117 |
| SP-586 | extract attached-runner-promote | Done | SP-577, SP-603 | partial #117 |
| SP-604 | extract attached-runner-reconcile | Done | SP-586 | partial #117 |
| SP-588 | extract engine guards | Done | SP-577, SP-603 | partial #117 |
| SP-591 | extract salvage-batch-list | Done | SP-577, SP-603 | partial #117 |
| SP-605 | extract salvage-batch-integrate | Staged (lane-4) | SP-591 | partial #117 |
| SP-587 | split state.mjs | Done | SP-596 | partial #117 |
| SP-589 | integrate tryRestoreBranch | Done | SP-587 | #116 |
| SP-590 | split resume-multi-lanes | Done | SP-588 | partial #117 |
| SP-592 | monitor resume/lifecycle | Done | SP-590 | partial #117 |
| SP-606 | split reconcile-batch/orphan (salvage) | Done (orch) | SP-596 | #192 |
| SP-607 | thin sequence shim (salvage) | Done (orch) | SP-600 | #192 |
| SP-593 | empty grandfather list | Done | SP-578–605 | #117 |
| SP-594 | GitHub backlog hygiene | Done | SP-593 | hygiene |
| SP-595 | CONTEXT Phase 65 capstone | Done | SP-594 | — |

```bash
spine tasks validate SP-574 SP-575 SP-576 SP-577 SP-578 SP-579 SP-580 SP-581 SP-582 SP-583 SP-584 SP-585 SP-586 SP-587 SP-588 SP-589 SP-590 SP-591 SP-592 SP-593 SP-594 SP-595 SP-596 SP-597 SP-598 SP-599 SP-600 SP-601 SP-602 SP-603 SP-604 SP-605
spine plan SP-574,SP-575,SP-576,SP-577,SP-578,SP-579,SP-580,SP-581,SP-582,SP-583,SP-584,SP-585,SP-586,SP-587,SP-588,SP-589,SP-590,SP-591,SP-592,SP-593,SP-594,SP-595,SP-596,SP-597,SP-598,SP-599,SP-600,SP-601,SP-602,SP-603,SP-604,SP-605
spine run sequence SP-574,SP-575,SP-576,SP-577,SP-578,SP-579,SP-580,SP-581,SP-582,SP-583,SP-584,SP-585,SP-586,SP-587,SP-588,SP-589,SP-590,SP-591,SP-592,SP-593,SP-594,SP-595,SP-596,SP-597,SP-598,SP-599,SP-600,SP-601,SP-602,SP-603,SP-604,SP-605 --detached
```

**Wave plan:** 13 waves, max 4 parallel. Wave gates: SP-582–585 → SP-599; SP-586/588/591 → SP-603. No mega-waves.

**Phase 65 exit criteria (handoff §8):**

- [ ] Operator approved manifest scope (SP-575) — still **pending** (human gate; do not auto-approve)
- [x] All manifest-scoped tasks `.DONE` on lane (SP-574–595); integrate to `main` pending
- [ ] `npm run release:check` green before tag (operator publish gate)
- [x] `PHASE23_GRANDFATHERED_OVER_500` empty (SP-593 — `[]` in `bin/spine-cli/verify.mjs`)
- [x] #117 and #116 closed on GitHub (SP-594)
- [ ] Open GitHub issues decreased vs baseline 12 (14 open at SP-595; #191–194 opened during batch)
- [x] CONTEXT Phase 65 complete; Next Task ID → SP-608

**Phase 65 implementation complete (SP-574–595 + extended splits).** Publish (`npm version minor` → v2.3.0) remains operator-gated. Manifest: [`docs/release/manifest-v2.3.0.md`](../docs/release/manifest-v2.3.0.md). Explore: [`batch-module-split-v23`](_explore/batch-module-split-v23/findings.md). Residual: SP-602/SP-605 `.DONE` on lane-4 not yet in this worktree; modules already ≤500 LOC after first-half + salvage.

### Phase 66 — v2.3.1 reliability (SP-REL231)

**PRD:** [`docs/PRD-v2.3.1-reliability-handoff.md`](../docs/PRD-v2.3.1-reliability-handoff.md)  
**Manifest:** [`spine-tasks/_authoring/release-v2.3.1/manifest.md`](_authoring/release-v2.3.1/manifest.md)  
**Operator approved scope:** yes (2026-07-10). Defer #193 to next minor.

| Task | Summary | Status | Deps | Issue |
|------|---------|--------|------|-------|
| SP-608 | diagnose gate-ready headline | Done | — | #195 |
| SP-609 | worker tree terminate | Done | — | #194 |
| SP-610 | lane orch sync before start | Done | — | #191 |
| SP-611 | loc-capstone readiness gate | Done | — | #192 |
| SP-612 | CONTEXT Phase 66 capstone | Done | SP-608–611 | — |

```bash
spine tasks validate SP-608 SP-609 SP-610 SP-611 SP-612
spine plan SP-608,SP-609,SP-610,SP-611,SP-612
spine run sequence SP-608,SP-609,SP-610,SP-611,SP-612
```

**Wave plan:** Wave 0 parallel SP-608–611; Cap SP-612.

**Phase 66 exit criteria (PRD §9):**

- [x] #195 fix landed (SP-608) — gate-ready headline preferred; GitHub close on publish
- [x] #194 fix landed (SP-609) — tree terminate + runbook note; GitHub close on publish
- [x] #191 fix landed (SP-610) — orch→lane sync before task start; GitHub close on publish
- [x] #192 fix landed (SP-611) — LOC-capstone readiness gate; GitHub close on publish
- [x] CONTEXT Phase 66 complete; Next Task ID → SP-613
- [ ] `npm run release:check` green on publish HEAD (operator publish gate)
- [ ] `npm version patch` → v2.3.1 published (operator-gated)

**Phase 66 implementation complete (SP-608–612).** Publish (`npm version patch` → v2.3.1) remains operator-gated. Manifest: [`spine-tasks/_authoring/release-v2.3.1/manifest.md`](_authoring/release-v2.3.1/manifest.md). Deferred: #193 was pulled into Phase 67 (operator override).

### Phase 67 — v2.3.2 state-drift recovery (SP-REL232)

**PRD:** [`docs/PRD-v2.3.2-state-drift-recovery-handoff.md`](../docs/PRD-v2.3.2-state-drift-recovery-handoff.md)  
**Manifest:** [`spine-tasks/_authoring/release-v2.3.2/manifest.md`](_authoring/release-v2.3.2/manifest.md)  
**Operator approved scope:** yes (2026-07-11). Enhancement override: #193 in patch.

| Task | Summary | Status | Deps | Issue |
|------|---------|--------|------|-------|
| SP-613 | drift detached recover | Done | — | Partial #196 |
| SP-614 | salvage lane commits | Done | — | Partial #196 |
| SP-615 | abort dry-run readonly | Done | SP-613, SP-614 | Closes #196 |
| SP-616 | create-spine-tasks DoR lanes | Done | — | Closes #193 |
| SP-617 | runbook agent drift recovery | Done | SP-613 | — |
| SP-618 | CONTEXT Phase 67 capstone | Done | SP-613–617 | — |

```bash
spine tasks validate SP-613 SP-614 SP-615 SP-616 SP-617 SP-618
spine plan SP-613,SP-614,SP-615,SP-616,SP-617,SP-618
spine run sequence SP-613,SP-614,SP-615,SP-616,SP-617,SP-618
```

**Wave plan:** Wave 0 parallel SP-613, SP-614, SP-616; Wave 1 SP-615 + SP-617; Cap SP-618.

**Phase 67 exit criteria (PRD §9):**

- [x] #196 fix landed (SP-613–615) — detached drift recovery + salvage + abort dry-run; GitHub close on publish
- [x] #193 fix landed (SP-616) — create-spine-tasks DoR multi-lane; GitHub close on publish
- [x] Runbook agent recovery note (SP-617)
- [x] CONTEXT Phase 67 complete; Next Task ID → SP-619
- [x] `npm run release:check` green on publish HEAD (operator publish gate)
- [x] **v2.3.2 published** — tag `v2.3.2`, npm `pi-spine@2.3.2` (2026-07-11); issues #196/#193 closed

**Phase 67 complete and published (SP-613–618 → v2.3.2).** PRD: [`docs/PRD-v2.3.2-state-drift-recovery-handoff.md`](../docs/PRD-v2.3.2-state-drift-recovery-handoff.md). Manifest: [`spine-tasks/_authoring/release-v2.3.2/manifest.md`](_authoring/release-v2.3.2/manifest.md). Deferred into Phase 68: #126 + SP-602/SP-605; still deferred: #160, #135, #127–#120, #124–#121, #43.

### Phase 68 — v2.4.0 recovery continuity / batch-meta (SP-REL240)

**PRD:** [`docs/PRD-v2.4.0-recovery-batch-meta-handoff.md`](../docs/PRD-v2.4.0-recovery-batch-meta-handoff.md)  
**Manifest:** [`spine-tasks/_authoring/release-v2.4.0/manifest.md`](_authoring/release-v2.4.0/manifest.md)  
**Operator approved scope:** yes (2026-07-11). Theme: #126 batch-meta force-resume + finish SP-602/SP-605.

| Task | Summary | Status | Deps | Issue |
|------|---------|--------|------|-------|
| SP-602 | Extract journal-rebuild-drift | Done | SP-584 | partial #117 |
| SP-605 | Extract salvage-batch-integrate | Done | SP-591 | partial #117 |
| SP-619 | Persist batch-meta.json | Done | — | Partial #126 |
| SP-620 | Reconstruct on force-resume | Done | SP-619 | Closes #126 |
| SP-621 | Runbook batch-meta recovery | Done | SP-620 | — |
| SP-622 | CONTEXT Phase 68 capstone | Done | SP-602,605,619–621 | — |

```bash
spine tasks validate SP-602 SP-605 SP-619 SP-620 SP-621 SP-622
spine plan SP-602,SP-605,SP-619,SP-620,SP-621,SP-622
spine run sequence SP-602,SP-605,SP-619,SP-620,SP-621,SP-622
```

**Wave plan:** Wave 0 parallel SP-602, SP-605, SP-619; Wave 1 SP-620; Wave 2 SP-621; Cap SP-622.

**Phase 68 exit criteria (PRD §9):**

- [x] #126 closed — batch-meta persist + force-resume reconstruct (SP-619–620 landed)
- [x] SP-602 / SP-605 `.DONE` — LOC leftover splits
- [x] Runbook batch-meta recovery (SP-621)
- [x] CONTEXT Phase 68 complete; Next Task ID → SP-623
- [x] `npm run release:check` green on publish HEAD (operator publish gate)
- [x] **v2.4.0 published** — tag `v2.4.0`, npm `pi-spine@2.4.0` (2026-07-12); issue #126 closed

**Phase 68 complete and published (SP-602, SP-605, SP-619–622 → v2.4.0).** PRD: [`docs/PRD-v2.4.0-recovery-batch-meta-handoff.md`](../docs/PRD-v2.4.0-recovery-batch-meta-handoff.md). Manifest: [`spine-tasks/_authoring/release-v2.4.0/manifest.md`](_authoring/release-v2.4.0/manifest.md). Deferred into Phase 69: #121–#123 gate maturity; still deferred: #160, #135, #127, #124, #120, #43.

### Phase 69 — v2.5.0 gate maturity (SP-REL250)

**PRD:** [`docs/PRD-v2.5.0-gate-maturity-handoff.md`](../docs/PRD-v2.5.0-gate-maturity-handoff.md)  
**Manifest:** [`spine-tasks/_authoring/release-v2.5.0/manifest.md`](_authoring/release-v2.5.0/manifest.md)  
**Explore:** [`spine-tasks/_explore/v2.5-gate-maturity/findings.md`](_explore/v2.5-gate-maturity/findings.md)  
**Operator approved scope:** yes (2026-07-12). Theme: #121 targetRevision + #122 structured blockers + #123 postures (6×S). Profile audit: PASS with operator override (3 enh).

| Task | Summary | Status | Deps | Issue |
|------|---------|--------|------|-------|
| SP-623 | Persist targetRevision | Done | — | Partial #121 |
| SP-624 | Validate targetRevision | Done | SP-623 | Closes #121 |
| SP-625 | BlockerCode types | Done | — | Partial #122 |
| SP-626 | Wire structured blockers | Done | SP-625, SP-624 | Closes #122 |
| SP-627 | DEFAULT_POSTURES | Done | — | Partial #123 |
| SP-628 | Posture evaluator | Done | SP-627 | Partial #123 |
| SP-629 | Posture config load | Done | SP-627 | Partial #123 |
| SP-630 | Stamp category on open | Done | SP-624, SP-627 | Partial #123 |
| SP-631 | Approval streak counters | Done | SP-629 | Partial #123 |
| SP-632 | Wire evaluator to approve | Done | SP-628, SP-630, SP-631 | Closes #123 |
| SP-633 | Runbook gate maturity | Done | SP-624, SP-626, SP-632 | — |
| SP-634 | CONTEXT Phase 69 capstone | Done | SP-623–633 | — |

```bash
spine tasks validate SP-623 SP-624 SP-625 SP-626 SP-627 SP-628 SP-629 SP-630 SP-631 SP-632 SP-633 SP-634
spine plan SP-623,SP-624,SP-625,SP-626,SP-627,SP-628,SP-629,SP-630,SP-631,SP-632,SP-633,SP-634
spine run sequence SP-623,SP-624,SP-625,SP-626,SP-627,SP-628,SP-629,SP-630,SP-631,SP-632,SP-633,SP-634 --dry-run
```

**Wave plan:** Wave 0 SP-623/625/627; Wave 1 SP-624/628/629; Wave 2 SP-626/631; Wave 3 SP-630; Wave 4 SP-632; Wave 5 SP-633; Cap SP-634.

**Phase 69 exit criteria (PRD §9):**

- [x] #121 closed — targetRevision persist + validate (SP-623–624 landed)
- [x] #122 closed — structured blockers (SP-625–626 landed)
- [x] #123 closed — postures with locked defaults (SP-627–632 landed)
- [x] Runbook gate maturity (SP-633)
- [x] CONTEXT Phase 69 complete; Next Task ID → SP-635
- [ ] `npm run release:check` green on publish HEAD (operator publish gate)
- [ ] **v2.5.0 published** — `npm version minor` (operator-gated)

**Explore complete:** `v2.5-gate-maturity` (2026-07-12) — [`_explore/v2.5-gate-maturity/findings.md`](_explore/v2.5-gate-maturity/findings.md).

**Release note (placeholder — fill on publish):** v2.5.0 — Gate maturity: targetRevision pinning (#121), structured blocker codes (#122), category postures with locked defaults (#123).

**Phase 69 implementation complete (SP-623–634 → v2.5.0 pending publish).** PRD: [`docs/PRD-v2.5.0-gate-maturity-handoff.md`](../docs/PRD-v2.5.0-gate-maturity-handoff.md). Manifest: [`spine-tasks/_authoring/release-v2.5.0/manifest.md`](_authoring/release-v2.5.0/manifest.md). Deferred backlog picked up in Phase 70: #197–#200 bugs + #160 Phase A; still deferred: #160 B/C, #135, #127, #124, #120, #43.

### Phase 70 — v2.6.0 consumer reliability + resume lifecycle (SP-REL260)

**PRD:** [`docs/PRD-v2.6.0-consumer-resume-handoff.md`](../docs/PRD-v2.6.0-consumer-resume-handoff.md)  
**Manifest:** [`spine-tasks/_authoring/release-v2.6.0/manifest.md`](_authoring/release-v2.6.0/manifest.md)  
**Operator approved scope:** yes (2026-07-12); dogfood expansion #201/#203/#204 (2026-07-13) with bug-budget override.

| Task | Summary | Status | Deps | Closes |
|------|---------|--------|------|--------|
| SP-635 | Resume eligibility terminal class | Done | — | #197 |
| SP-636 | Resume post-integrate finalize | Done | — | Partial #198 |
| SP-637 | Resume engine limbo diagnose | Done | SP-636 | #198 |
| SP-638 | Evidence allow venv python | Done | — | #199 |
| SP-639 | Evidence scripts/ executor | Done | SP-638 | Partial #160 |
| SP-640 | Lane commit ignore hook .venv | Done | — | #200 |
| SP-641 | Runbook v2.6.0 consumer resume | Done | SP-635,637,638,640,645,647,648 | — |
| SP-642 | CONTEXT Phase 70 capstone | Done | SP-635–648 | — |
| SP-643 | CLI default PI_SPINE_ROOT to cwd | Done | — | ergonomics (not #203) |
| SP-644 | Complete refuse pending lane land | Done | — | Partial #201 |
| SP-645 | Diagnose salvage pending lane | Done | SP-644 | #201 |
| SP-646 | Dead engine orphan classify | Done | — | Partial #203 |
| SP-647 | Orphan retry/abort limbo clear | Done | SP-646 | #203 |
| SP-648 | PATH spine version skew warn | Done | — | #204 |

```bash
spine tasks validate SP-635,SP-636,SP-637,SP-638,SP-639,SP-640,SP-641,SP-642,SP-643,SP-644,SP-645,SP-646,SP-647,SP-648
node bin/spine.mjs plan pending
```

**Wave plan (final):** Hygiene `.DONE` for SP-635/636/638/640; Wave 0 SP-644/646/648/637/639; Wave 1 SP-645/647; Wave 2 SP-641; Cap SP-642.

**Phase 70 exit criteria (PRD §9 + dogfood):**

- [x] #197–#200 closed (implementation landed)
- [x] #201 / #203 / #204 closed (implementation landed)
- [x] #160 Phase A shipped
- [x] CLI defaults unset `PI_SPINE_ROOT` to cwd (SP-643)
- [x] Runbook + CONTEXT Phase 70 complete; Next Task ID → SP-649
- [x] `npm run release:check` green on publish HEAD
- [x] **v2.6.0 published** — npm `2.6.0` / tag `v2.6.0` (2026-07-13)

**Deferred (picked up in Phase 71):** #202 (wrong-cwd plan UX); #160 B/C; still deferred later: #135; #127; #124; #120; #43.

**Release note:** v2.6.0 — Consumer reliability: resume eligibility (#197), post-integrate resume limbo (#198), Python gate evidence (#199), hook `.venv` ignore (#200), scripts/ evidence executor (#160 Phase A), refuse-complete/salvage pending land (#201), dead-engine multi-lane orphan (#203), PATH version skew warn (#204), CLI `PI_SPINE_ROOT` cwd default (SP-643).

**Phase 70 implementation complete (SP-635–648 → v2.6.0 published).**

### Phase 71 — v2.7.0 operator UX + evidence Phase B (SP-REL270)

**PRD:** [`docs/PRD-v2.7.0-operator-ux-evidence-handoff.md`](../docs/PRD-v2.7.0-operator-ux-evidence-handoff.md)  
**Manifest:** [`spine-tasks/_authoring/release-v2.7.0/manifest.md`](_authoring/release-v2.7.0/manifest.md)  
**Operator approved scope:** yes (2026-07-13)

| Task | Summary | Status | Deps | Closes |
|------|---------|--------|------|--------|
| SP-649 | Wrong-cwd config missing message | Done | — | Partial #202 |
| SP-650 | Wrong-cwd CLI surfaces | Done | SP-649 | #202 |
| SP-651 | Template evidence command drift | Done | — | — |
| SP-652 | Gitignore `.pi/` entry | Done | — | — |
| SP-653 | Evidence allowlisted npm chains | Done | — | Partial #160 |
| SP-654 | Runbook v2.7.0 operator UX | Done | SP-649,650,651,653 | — |
| SP-655 | CONTEXT Phase 71 capstone | Done | SP-649–654 | — |

```bash
spine tasks validate SP-649,SP-650,SP-651,SP-652,SP-653,SP-654,SP-655
node bin/spine.mjs plan SP-649,SP-650,SP-651,SP-652,SP-653,SP-654,SP-655
```

**Wave plan:** Wave 0 SP-649/651/652; Wave 1 SP-650/653; Wave 2 SP-654; Cap SP-655.

**Phase 71 exit criteria (PRD §9):**

- [x] #202 closed (implementation landed)
- [x] Template testing commands pass evidence validator
- [x] Doctor `.gitignore` includes `.pi/`
- [x] #160 Phase B narrow shipped (Phase C remains open)
- [x] Runbook + CONTEXT Phase 71 complete; Next Task ID → SP-656
- [x] `npm run release:check` green on publish HEAD (operator publish gate)
- [x] **v2.7.0 published** — npm `2.7.0` / tag `v2.7.0` (2026-07-13); Release [29292811533](https://github.com/beettlle/pi-spine/actions/runs/29292811533); GitHub [v2.7.0](https://github.com/beettlle/pi-spine/releases/tag/v2.7.0)

**Prior release:** **v2.6.0 published** — npm `2.6.0` / tag `v2.6.0` (2026-07-13); Phase 70 clear.

**Deferred backlog:** #160 Phase C (`testing.review` slot); #135 (Dashboard DAG); #127 (Mailbox steering); #124 (Parallel wave strategies); #120 (Journal integrity); #43 (Monitoring toolkit). Dogfood follow-ups picked up in Phase 72: #205, #206, #207.

**Release note:** v2.7.0 — Operator UX: wrong-cwd missing-config hints (#202), template/evidence parity, `.pi/` gitignore doctor hygiene, allowlisted `&&` gate-evidence chains (#160 Phase B).

**Phase 71 complete (SP-649–655 → v2.7.0 published).** PRD: [`docs/PRD-v2.7.0-operator-ux-evidence-handoff.md`](../docs/PRD-v2.7.0-operator-ux-evidence-handoff.md). Manifest: [`spine-tasks/_authoring/release-v2.7.0/manifest.md`](_authoring/release-v2.7.0/manifest.md).

### Phase 72 — v2.8.0 dogfood land reliability (SP-REL280)

**Source:** [`docs/release/post-mortem-v2.7.0-batch-20260713T171709.md`](../docs/release/post-mortem-v2.7.0-batch-20260713T171709.md) §7 P0  
**Manifest:** [`spine-tasks/_authoring/release-v2.8.0/manifest.md`](_authoring/release-v2.8.0/manifest.md)  
**Operator approved scope:** yes (2026-07-13 — hygiene + bugs only; 0 enhancements)

| Task | Summary | Status | Deps | Closes |
|------|---------|--------|------|--------|
| SP-656 | `.pi-smart-router` auto-clean markers | Done | — | Partial #205 |
| SP-657 | Post-DONE orphan auto-heal | Done | — | Partial #205 |
| SP-658 | Diagnose headline honesty | Done | SP-657 | #205 |
| SP-659 | `graphify-out` regenerate-after-clean | Done | SP-656 | #206 |
| SP-660 | Single resume owner | Done | — | #207 |
| SP-661 | Runbook v2.8.0 dogfood land | Done | SP-656–660 | — |
| SP-662 | CONTEXT Phase 72 capstone | Done | SP-656–661 | — |

```bash
spine tasks validate SP-656,SP-657,SP-658,SP-659,SP-660,SP-661,SP-662
node bin/spine.mjs plan SP-656,SP-657,SP-658,SP-659,SP-660,SP-661,SP-662
```

**Wave plan:** Wave 0 SP-656/660/657; Wave 1 SP-659/658; Wave 2 SP-661; Cap SP-662.

**Phase 72 exit criteria:**

- [x] #205 closed (implementation landed — SP-656 + SP-657 + SP-658)
- [x] #206 closed (implementation landed — SP-659)
- [x] #207 closed (implementation landed — SP-660)
- [x] Runbook + CONTEXT Phase 72 complete; Next Task ID → SP-663
- [ ] `npm run release:check` green on publish HEAD (operator publish gate)
- [ ] **v2.8.0 published** — awaiting operator approve publish (minor); do **not** claim published until bump + tag

**Deferred backlog:** #160 Phase C (`testing.review` slot); #135 (Dashboard DAG); #127 (Mailbox steering); #124 (Parallel wave strategies); #120 (Journal integrity); #43 (Monitoring toolkit).

**Release note (placeholder — not published):** v2.8.0 — Dogfood land: `.pi-smart-router` auto-clean + post-DONE orphan heal + diagnose honesty (#205), `graphify-out` regenerate-after-clean (#206), single resume owner (#207).

**Phase 72 implementation complete (SP-656–662). Publish remains operator-gated.** Manifest: [`spine-tasks/_authoring/release-v2.8.0/manifest.md`](_authoring/release-v2.8.0/manifest.md). Post-mortem: [`docs/release/post-mortem-v2.7.0-batch-20260713T171709.md`](../docs/release/post-mortem-v2.7.0-batch-20260713T171709.md).

### Phase 73 — v2.9.0 release

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-663 | Wait redriving recovery | Done | — |
| SP-664 | Named agent model profiles | Done | — |
| SP-665 | Show task title in dashboard | Done | — |
| SP-666 | Runbook hybrid models | Done | SP-664 |
| SP-667 | CONTEXT Phase 73 capstone | Done | SP-663–666 |

### Phase 74 — v2.10.0 release

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-668 | Auto-stage untracked files before contract verify | Done | — |
| SP-672 | Execution-only task type in PROMPT frontmatter | Done | — |
| SP-669 | Parse Matrix section from PROMPT.md and expand in planner | Done | SP-672 |
| SP-670 | Substitute matrix variables in contract and steps | Done | SP-669 |
| SP-671 | Execute matrix sub-lanes in parallel worktrees | Done | SP-670, SP-672 |
| SP-673 | Document parametric matrix and execution-only tasks | Done | SP-671, SP-672 |

**Phase 74 exit criteria:**

- [x] #219 closed (SP-668)
- [x] #217 closed (SP-669–671)
- [x] #218 closed (SP-672; docs SP-673)
- [x] Runbook + CONTEXT Phase 74 complete; Next Task ID → SP-674
- [x] `npm run release:check` green on publish HEAD
- [x] **v2.10.0 published** — tag `v2.10.0`, npm `pi-spine@2.10.0` (2026-07-20); Release [29720019872](https://github.com/beettlle/pi-spine/actions/runs/29720019872); GitHub [v2.10.0](https://github.com/beettlle/pi-spine/releases/tag/v2.10.0)

**Release note:** v2.10.0 — Parametric matrix tasks (`## Matrix` parse/substitute/execute, #217), execution-only `Type: execute` tasks (#218), auto-stage untracked fileScope files before contract verify (#219), operator runbook docs.

**Phase 74 complete and published (SP-668–673 → v2.10.0).** Manifest: [`spine-tasks/_authoring/release-v2.10.0/manifest.md`](_authoring/release-v2.10.0/manifest.md).

### Phase 75 — v2.11.0 release (stet gate review + metrics usage + quota headroom)

**Authoring:** 2026-07-20 · Manifest: [`spine-tasks/_authoring/release-v2.11.0/manifest.md`](_authoring/release-v2.11.0/manifest.md)

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-674 | Gate `testing.review` evidence slot | Done | — |
| SP-675 | Stet review script + Approach 2 docs | Done | SP-674 |
| SP-676 | Run-metrics usage fields | Done | — |
| SP-677 | `spine metrics show` usage rollups | Done (salvaged) | SP-676 |
| SP-678 | Quota snapshot builder | Done | SP-676 |
| SP-679 | `spine metrics quota` CLI | Done (salvaged) | SP-677, SP-678 |
| SP-680 | Quota HTML report renderer | Done (salvaged) | SP-678 |
| SP-681 | Optional quota provider probes | Done | SP-678 |
| SP-682 | QUICK-REFERENCE + runbook metrics/stet docs | Done | SP-675, SP-677, SP-679, SP-680 |

**Phase 75 exit criteria:**

- [x] #160 closed (SP-674–675)
- [x] #208 closed (SP-676–677)
- [x] #220 closed (SP-678–681)
- [x] Runbook + CONTEXT Phase 75 complete; Next Task ID → SP-683
- [x] `npm run release:check` green on publish HEAD (`865c73cc`)
- [x] **v2.11.0 published** — tag `v2.11.0`, npm `pi-spine@2.11.0` (2026-07-22); Release [29939390891](https://github.com/beettlle/pi-spine/actions/runs/29939390891); GitHub [v2.11.0](https://github.com/beettlle/pi-spine/releases/tag/v2.11.0)

**Release note:** v2.11.0 — Gate `testing.review` for stet/external review CLIs (#160), run-metrics usage/cost rollups (#208), provider quota headroom CLI + HTML + optional probes (#220).

**Phase 75 complete and published (SP-674–682 → v2.11.0).** Manifest: [`spine-tasks/_authoring/release-v2.11.0/manifest.md`](_authoring/release-v2.11.0/manifest.md).

### Phase 76 — v2.12.0 release (mid-release dogfood bugs #221–#223)

**Authoring:** 2026-07-22 · Manifest: [`spine-tasks/_authoring/release-v2.12.0/manifest.md`](_authoring/release-v2.12.0/manifest.md)

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-683 | Reconcile `needs_integrate` when gate pending | Done | — |
| SP-684 | Wait/skill land-loop recipes after diagnose fix | Done | SP-683 |
| SP-685 | Harden `destroyGitRepo` ENOTEMPTY teardown | Done | — |
| SP-686 | Coverage-safe metrics redaction test layout | Done | — |

**Phase 76 exit criteria:**

- [x] #221 closed (SP-683–684)
- [x] #223 closed (SP-685)
- [x] #222 closed (SP-686)
- [x] Runbook + CONTEXT Phase 76 complete; Next Task ID → SP-687
- [x] `npm run release:check` green on publish HEAD (`de6f73d9` / `cd3dfd19`)
- [x] **v2.12.0 published** — tag `v2.12.0`, npm `pi-spine@2.12.0` (2026-07-22)

**Release note:** v2.12.0 — Reconcile gate-pending `needs_integrate` diagnosis & land-loop wait recipes (#221), hardened `destroyGitRepo` fixture teardown for `ENOTEMPTY` (#223), coverage-safe metrics redaction test layout guidance (#222).

**Phase 76 complete and published (SP-683–686 → v2.12.0).** Manifest: [`spine-tasks/_authoring/release-v2.12.0/manifest.md`](_authoring/release-v2.12.0/manifest.md).

**Deferred:** #213, #212, #211, #209, #135, #127, #124, #120, #43 (enhancement budget declined this release).

### Phase 77 — v2.12.1 stabilization (matrix + quota bugs; abandon unpublished v3)

**Authoring:** 2026-07-25 · Manifest: [`spine-tasks/_authoring/release-v2.12.1/manifest.md`](_authoring/release-v2.12.1/manifest.md)

**Rollback note:** Abandoned unpublished v3.0.0 tip preserved on `backup/v3.0.0-abandoned-20260725` (`c9a799dd`). Local `main` reset to CI-green `origin/main` before this phase.

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-687 | Wire `runQuotaProbes` into metrics quota CLI | Done | — |
| SP-688 | Run `worktreeSetupHook` for matrix sub-lanes | Done | — |
| SP-689 | Propagate matrix fields through `buildPlan` | Rolled back; #226 deferred | — |
| SP-690 | Cap nested matrix concurrency to remaining slots | Done | SP-688 |

**Phase 77 exit criteria:**

- [x] #237 closed (SP-687)
- [x] #224 closed (SP-688)
- [x] #226 deferred after plan-time virtual row IDs caused production `task_not_found`; parent-task planning restored in SP-690
- [x] #227 closed (SP-690)
- [x] Operator approved scope (2026-07-25)
- [x] `npm run release:check` green on publish HEAD
- [x] **v2.12.1 published** — tag `v2.12.1` @ `f519d4f5`; npm `2.12.1` (2026-08-02); release run [30770173115](https://github.com/beettlle/pi-spine/actions/runs/30770173115)

**Deferred:** #226 until #228-compatible planner/engine scheduling; abandoned v3 enhancement packets; #225/#228–#232/#238 matrix epic features; P3 enhancements #120/#124/#135/#213/#212/#211/#209/#127/#43.

**Engineering post-mortem:** [`docs/release/post-mortem-v2.12.1.md`](../docs/release/post-mortem-v2.12.1.md) — findings F1–F10 and follow-up issues #245–#249.

### Phase 78 — v2.12.2 post-mortem follow-ups (#245–#249)

**Authoring:** 2026-08-02 · Manifest: [`spine-tasks/_authoring/release-v2.12.2/manifest.md`](_authoring/release-v2.12.2/manifest.md)

**Profile:** patch with operator override (docs + #245 strategy + #246 suite-dir guard; defer #248 doctor and #245 V8 root-cause).

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-691 | Release-operator scope approval + model-pin gates | Done | — |
| SP-692 | Document slash-commands V8 coverage strategy | Done | — |
| SP-693 | Post-publish smoke ETARGET retry | Done | SP-691 |
| SP-694 | Guard TEST_GLOBS covers every suite directory | Done | — |

**Phase 78 exit criteria:**

- [x] #249 closed (SP-691)
- [x] #248 closed docs ACs (SP-691; doctor/preflight deferred)
- [x] #245 closed strategy path (SP-692)
- [x] #247 closed (SP-693)
- [x] #246 closed (SP-694)
- [x] Operator approved scope (2026-08-02)
- [x] `npm run release:check` green on publish HEAD (`26c4d60a` / tag `8b8697c8`)
- [x] **v2.12.2 published** — tag `v2.12.2`, npm `pi-spine@2.12.2` (2026-08-03); Release [30791394158](https://github.com/beettlle/pi-spine/actions/runs/30791394158); CI [30791392837](https://github.com/beettlle/pi-spine/actions/runs/30791392837)

**Release note:** v2.12.2 — Release-operator scope-approval / model-pin hard gates (#249/#248), slash-commands V8 coverage strategy docs (#245), TEST_GLOBS suite-dir discovery guard (#246), post-publish smoke ETARGET retry (#247).

**Deferred:** #248 optional doctor/preflight; #245 V8 attribution root-cause; #226/#228 matrix planner redesign.

---

### Phase 79 — v2.12.3 plan review + matrix first-class rows (#250, #226, #228)

**Authoring:** 2026-08-03 · Manifest: [`spine-tasks/_authoring/release-v2.12.3/manifest.md`](_authoring/release-v2.12.3/manifest.md)

**Profile:** patch with operator override (#250 + coupled #226+#228; defer matrix epic children #225/#229–#232).

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-695 | Engine-owned plan review phase after worker `.DONE` | Done | — |
| SP-697 | First-class matrix row lane competitors (schedule core) | Done | SP-695 |
| SP-698 | Matrix parent aggregation + supersede SP-690 docs | Done | SP-697 |
| SP-696 | Supersede #226 (docs/verify; no planner virtual rows) | Done (option A) | SP-698 |

**Phase 79 exit criteria:**

- [x] #250 closed (SP-695)
- [x] #228 closed (SP-697 + SP-698) — confirm issue close on publish
- [x] #226 closed as **superseded by #228** (SP-696 option A; no `buildPlan` re-propagation)
- [x] Operator approved scope (2026-08-03)
- [x] `npm run release:check` green on publish HEAD
- [x] v2.12.3 published

**Release note:** v2.12.3 — Engine-owned plan review after `.DONE` (#250); first-class matrix row lane scheduling (#228); #226 superseded (parent-only `buildPlan`; runtime rows via #228).

**Deferred:** #225 epic remainder; #229–#232 matrix children; optional future engine virtual plan-ID redesign (old option B); other enhancement backlog.

---

### Phase 80 — v2.13.0 painless ops (#251, #238 + post-mortem)

**Authoring:** 2026-08-09 · Manifest: [`spine-tasks/_authoring/release-v2.13.0/manifest.md`](_authoring/release-v2.13.0/manifest.md)

**Profile:** minor — composition A (painless ops). Operator approved scope 2026-08-09. Worker pin: `kimi-coding/k3` (no mid-release pin edits).

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-699 | Post-mortem v2.12.3 release process (`SP-699-post-mortem-v2-12-3`) | Done | — |
| SP-700 | Doctor/preflight quota-risk escalate warning | Done | — |
| SP-701 | Map anthropic + github-copilot quota pool IDs | Done | — |
| SP-702 | Optional anthropic/copilot probes + QUICK-REFERENCE | Done | SP-701 |

**Phase 80 exit criteria:**

- [x] Operator approved scope (2026-08-09)
- [x] SP-699–SP-702 `.DONE` and integrated on `main`
- [x] Post-integrate `release:check` green after each wave
- [x] #251 closed; #238 closed
- [x] `npm run release:check` green on publish HEAD (`aa56622a` / tag `v2.13.0`)
- [x] CI green on HEAD; **v2.13.0 published** — npm `pi-spine@2.13.0`; Release [31759391384](https://github.com/beettlle/pi-spine/actions/runs/31759391384)

**Release note:** v2.13.0 — v2.12.3 post-mortem; advisory doctor quota-risk warn (#251); anthropic/github-copilot quota pools + optional probes (#238).

**Deferred:** #225/#229–#232 matrix children; #209–#213 P3 backlog; other enhancements.

---

### Phase 81 — v2.14.0 painless ops (#120, #213 + post-mortem + CI no-signal docs)

**Authoring:** 2026-08-15 · Manifest: [`spine-tasks/_authoring/release-v2.14.0/manifest.md`](_authoring/release-v2.14.0/manifest.md)

**Profile:** minor — composition A (painless ops). Operator approved scope 2026-08-15. Worker pin: `kimi-coding/k3` (no mid-release pin edits). GitNexus: `appendJournalEvent` CRITICAL / `parseReviewVerdict` HIGH — packets scoped additive / audit-first.

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-703 | Post-mortem v2.13.0 (`SP-703-post-mortem-v2-13-0`) | Done | — |
| SP-704 | CI cancelled / no-signal publish recovery | Done | — |
| SP-705 | Journal checksum + append serialize (#120) | Done | — |
| SP-706 | Review/plan JSON parser fence audit (#213) | Done | — |

**Phase 81 exit criteria:**

- [x] Operator approved scope (2026-08-15)
- [x] SP-703–SP-706 `.DONE` and integrated on `main`
- [x] Post-integrate `release:check` green after each wave
- [x] #120 closed or partial recorded; #213 closed
- [x] `npm run release:check` green on publish HEAD (`86aedc62` / tag `v2.14.0`)
- [x] CI green on HEAD (cancelled = no signal → `workflow_dispatch`); **v2.14.0 published** — npm `pi-spine@2.14.0`; Release [31961325552](https://github.com/beettlle/pi-spine/actions/runs/31961325552)

**Release note:** v2.14.0 — v2.13.0 post-mortem; CI no-signal publish recovery; journal checksum/serialize (#120); review parser fence audit (#213).

**Deferred:** #225/#229–#232 matrix children; remaining P3 backlog (#209–#212); #124/#127/#135/#43.

---

### Phase 82 — v2.14.1 consumer bugfix patch (#252–#256)

**Authoring:** 2026-08-19 · Manifest: [`spine-tasks/_authoring/release-v2.14.1/manifest.md`](_authoring/release-v2.14.1/manifest.md)

**Profile:** patch — composition A (consumer bugfix). Operator approved scope 2026-08-20. Worker pin: `kimi-coding/k3` (do not change mid-release). Post-ship findings from git-ai batch `20260815T223806`.

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-707 | Post-mortem v2.14.0 | Done | — |
| SP-708 | Worker-runner flush pi output on DONE-missing (#253) | Done | — |
| SP-709 | spine wait --until failed matches phase failed (#252) | Done | — |
| SP-710 | Gate evidence cargo/task allowlist (#254) | Done | — |
| SP-711 | Lane commit ignore .pi/.pi-smart-router (#255) | Done | — |
| SP-712 | Doctor ETIMEDOUT on list-models advisory (#256) | Done | — |

**Phase 82 exit criteria:**

- [x] Operator approved scope (2026-08-20)
- [x] SP-707–SP-712 `.DONE` and integrated on `main`
- [x] Post-integrate `release:check` green after each wave
- [x] #252–#256 closed
- [x] `npm run release:check` green on publish HEAD (`80d4f76c` / tag `v2.14.1`)
- [x] CI green on HEAD before tag; **v2.14.1 published** — npm `pi-spine@2.14.1`; Release [32591899492](https://github.com/beettlle/pi-spine/actions/runs/32591899492)

**Release note:** v2.14.1 — Consumer bugfixes (#252–#256): worker-runner output on DONE-missing, spine wait failed match, gate evidence cargo/task, lane commit `.pi` ignore, doctor list-models ETIMEDOUT advisory; post-mortem v2.14.0; CI migrate fixture + coverage diagnostic fixes.

---

### Phase 83 — v2.15.0 brutal-audit hardening (#257–#261, #263)

**Authoring:** 2026-08-22 · Manifest: [`spine-tasks/_authoring/release-v2.15.0/manifest.md`](_authoring/release-v2.15.0/manifest.md)

**Profile:** minor — composition A (brutal-audit P0/P1 security + reliability). Operator approved scope 2026-08-22. Worker pin: `kimi-coding/k3`; mid-release pin override to `hard` / `google/gemini-3.1-pro-preview` for Kimi quota 403 (restored to `default` after land).

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-713 | Post-mortem v2.14.1 + brutal-audit release context | Done | — |
| SP-714 | Validate and uniquify batch IDs (#258) | Done | — |
| SP-715 | Engine liveness pairs PID with engineStartedAt (#259) | Done | — |
| SP-716 | Unify secret redaction across channels (#260) | Done | — |
| SP-717 | Atomic batch-history append; no silent wipe (#261) | Done | — |
| SP-718 | Salvage eligible after final-review spawn failure (#257) | Done | — |
| SP-719 | Wire tests/arch and tests/fs into npm test (#263) | Done | — |

**Phase 83 exit criteria:**

- [x] Operator approved scope (2026-08-22)
- [x] SP-713–SP-719 `.DONE` and integrated on `main`
- [x] Post-integrate `release:check` green after each wave
- [x] #257–#261, #263 closed (or closable from landed work)
- [x] `npm run release:check` green on publish HEAD (`f8e4366d` / tag `v2.15.0`)
- [x] CI green on HEAD; **v2.15.0 published** — npm `pi-spine@2.15.0`; Release [32783424944](https://github.com/beettlle/pi-spine/actions/runs/32783424944); post-publish smoke OK

**Release note:** v2.15.0 — Brutal-audit hardening: batch ID validation (#258), engine PID+starttime liveness (#259), unified secret redaction (#260), atomic batch-history (#261), salvage after final-review spawn failure (#257), arch/fs tests on ship gate (#263); post-mortem v2.14.1.

**Deferred:** #264 global batch-state lock; #265–#271 review caps / review.mjs split / type burn-down / perf; matrix epic #225.

---

### Phase 84 — v2.16.0 brutal-audit follow-on (#264–#271, #262)

**Authoring:** 2026-08-25 · Manifest: [`spine-tasks/_authoring/release-v2.16.0/manifest.md`](_authoring/release-v2.16.0/manifest.md)

**Profile:** minor — docs + bugs #264/#268/#269 + enhancements #265/#262/#271 (operator override: 3 enhancements > profile 1–2). Operator approved scope 2026-08-25. Worker pin: `zai/glm-5.3` (no mid-release thrash).

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-720 | Post-mortem v2.15.0 + release follow-on context | Done | — |
| SP-721 | Docs: contract testCommand vs gate evidence (#268 Partial) | Done | — |
| SP-722 | Global inter-process lock for batch-state writers (#264) | Done | — |
| SP-723 | Harden contract testCommand (#268) | Done | — |
| SP-724 | File-scope brace globs + ext probes (#269) | Done | — |
| SP-725 | Separate review attempt caps (#265) | Done | — |
| SP-726 | Set-based dedup in parse/profile/analyze (#271) | Done | SP-724 |
| SP-727 | Extract review-poll.mjs (#262 Partial) | Done | SP-725 |
| SP-728 | Extract review-stub.mjs (#262 Partial) | Done | SP-727 |
| SP-729 | Extract review-code + review-final (#262 Partial) | Done | SP-728 |
| SP-730 | Extract review-plan; thin coordinator (#262) | Done | SP-729 |

**Phase 84 exit criteria:**

- [x] Operator approved scope (2026-08-25)
- [x] SP-720–SP-730 `.DONE` and integrated on `main`
- [x] Post-integrate `release:check` green after each wave
- [x] #264, #268, #269, #265, #271, #262 closed when landed
- [x] `npm run release:check` green on publish HEAD (gate5 `EXIT=0`, 2521 pass, 89.37% coverage)
- [x] CI green on HEAD; published **v2.16.0** 2026-08-28 after operator approval

**Release note (published):** v2.16.0 — Brutal-audit follow-on: batch-state lock (#264), contract testCommand harden (#268), file-scope analyze probes (#269), review attempt caps (#265), review.mjs phase split (#262), Set dedup (#271); post-mortem v2.15.0. Tag `v2.16.0` @ `37dd5362`; [release workflow](https://github.com/beettlle/pi-spine/actions/runs/33205175897); CI @ `0cca3bda` ([33203409616](https://github.com/beettlle/pi-spine/actions/runs/33203409616), [33203414187](https://github.com/beettlle/pi-spine/actions/runs/33203414187)).

**Deferred:** #266, matrix epic #225 / #229–#232, P3 backlog. (#267/#270 shipped in v2.17.0)

### Phase 85 — v2.17.0 lint-churn + fake-async / import-cycle (#270, #267)

**Authoring:** 2026-08-28 · Manifest: [`spine-tasks/_authoring/release-v2.17.0/manifest.md`](_authoring/release-v2.17.0/manifest.md)

**Profile:** minor — pre-landed contract lint-warn (`3df30b4e`) + enhancements #270/#267 (operator override: 0 bugs). Operator approved scope 2026-08-28. Worker pin: `zai/glm-5.3`.

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| *(pre-landed)* | Contract lint-missing warn + skill/rule sync | Done (`3df30b4e`) | — |
| SP-731 | Fake-async CLI/config/analyze (#270 Partial) | Done | — |
| SP-732 | Fake-async batch merge/queue/review-spawn (#270) | Done | — |
| SP-733 | Import cycle: resume leaf off engine-lanes facade (#267 Partial) | Done | SP-732 |
| SP-734 | Import cycle: merge ↔ post-merge-limbo leaf (#267 Partial) | Done | SP-733 |
| SP-735 | Import cycle: batch-state-io / meta-reconstruct (#267 Partial) | Done | SP-734 |
| SP-736 | Empty ALLOWED_CLUSTER_CYCLES (#267) | Done | SP-733–735 |

**Phase 85 exit criteria:**

- [x] Operator approved scope (2026-08-28)
- [x] SP-731–SP-736 `.DONE` and integrated on `main`
- [x] SP-736: `ALLOWED_CLUSTER_CYCLES` empty; tracked limbo/reconcile cycles eliminated via `resume-validation.mjs` leaf rewire
- [x] Post-integrate `release:check` green after each wave
- [x] #270, #267 closed when landed
- [x] `npm run release:check` green on publish HEAD (`c3f4f892` / tag `7fce3187`)
- [x] CI green on HEAD; published **v2.17.0** 2026-08-30 after operator approval

**Release note (published):** v2.17.0 — Contract lint in testCommand warn; fake-async removal (#270); engine-lanes import cycle break (#267). Tag `v2.17.0` @ `7fce3187`; [release workflow](https://github.com/beettlle/pi-spine/actions/runs/33337787518); CI @ `c3f4f892` ([33336467358](https://github.com/beettlle/pi-spine/actions/runs/33336467358)); GitHub [v2.17.0](https://github.com/beettlle/pi-spine/releases/tag/v2.17.0).

**Deferred:** #266, matrix epic #225 / #229–#231, P3 backlog. (#232 staged in Phase 86 / v2.18.0)

### Phase 86 — v2.18.0 land-loop reliability + matrix LLM subst (#272–#276, #232)

**Authoring:** 2026-08-30 · Manifest: [`spine-tasks/_authoring/release-v2.18.0/manifest.md`](_authoring/release-v2.18.0/manifest.md)

**Profile:** minor — bugs #272–#275 + enh #276 + #232. Docs override: 0 standalone (deltas inside packets). Operator approved scope 2026-08-30. Worker pin ended on `allegretto` / `kimi-coding/k3` (mid-release override 2026-09-02 after Z.ai spend).

| Task | Summary | Status | Deps |
|------|---------|--------|------|
| SP-737 | Stall watchdog static-null progress (#272) | Done | — |
| SP-738 | Honor `.DONE` before timeout failure (#273) | Done | SP-737 |
| SP-739 | salvage --integrate opens missing gate (#274) | Done | — |
| SP-740 | Gate reopen for completed phase + runbook §5.2 (#275) | Done | SP-739 |
| SP-741 | Worker foreground verification guardrail (#276) | Done | — |
| SP-742 | LLM matrix per-row PROMPT substitution (#232) | Done | SP-740 |

**Phase 86 exit criteria:**

- [x] Operator approved scope (2026-08-30)
- [x] SP-737–SP-742 `.DONE` and integrated on `main`
- [x] Post-integrate `release:check` green after wave 0 (`/tmp/pi-spine-post-integrate-wave-0-retry.log`)
- [x] Post-integrate `release:check` green after wave 1 (`/tmp/pi-spine-post-integrate-wave-1-retry.log`)
- [x] Post-integrate / Phase 5 `release:check` green before publish (`/tmp/pi-spine-release-check.log` — 2558 pass, 89.50%)
- [x] #272, #274, #276 closed when wave 0 landed
- [x] #273, #275 closed when wave 1 landed
- [x] #232 closed when wave 2 landed
- [x] `npm run release:check` green on publish HEAD (`a38991dc` pre-bump; tag `a8a1b42a`)
- [x] CI green on HEAD; published **v2.18.0** 2026-09-03 after operator approval

**Release note (published):** v2.18.0 — Land-loop reliability: stall static-null progress (#272), honor `.DONE` before timeout (#273), salvage opens missing gate (#274), gate reopen for completed phase (#275); worker foreground verification (#276); LLM matrix per-row PROMPT substitution (#232). Tag `v2.18.0` @ `a8a1b42a`; [release workflow](https://github.com/beettlle/pi-spine/actions/runs/33698016417); CI @ `a38991dc` ([33694899161](https://github.com/beettlle/pi-spine/actions/runs/33694899161)); GitHub [v2.18.0](https://github.com/beettlle/pi-spine/releases/tag/v2.18.0). Post-publish smoke OK.


### Phase 87 — v2.19.0 operator handoff quality (#282, #281, #278, #279)

**Authoring:** 2026-09-04 · Manifest: [`spine-tasks/_authoring/release-v2.19.0/manifest.md`](_authoring/release-v2.19.0/manifest.md)

**Profile:** minor — docs-shaped #282/#281 + enh #278/#279. Bugs: 0 (operator override — none open). Operator approved scope 2026-09-04. Worker pin: `zai/glm-5.3-flash` / `activeProfile: default` (pre-execution switch from allegretto).

| Task | Mission | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-743 | Operator handoff quality bar (runbook + operator rule) | S | #282 | Done |
| SP-744 | Disambiguate PROMPT Assessment → Risk / Problem theory | S | #281 | Done |
| SP-745 | Diagnose `background[]` + `assessmentReason` | M | #278 | Done |
| SP-746 | issue-draft / handoff SBAR-shaped sections | M | #279 | Done |

**Phase 87 exit criteria:**

- [x] Operator approved scope (2026-09-04)
- [x] SP-743–SP-746 `.DONE` and integrated on `main`
- [x] Post-integrate `release:check` green after wave 0 (LOC split `2c1a2abd`; `/tmp/pi-spine-post-integrate-wave-0-retry.log`)
- [x] Post-integrate coverage gate green after wave 1 (`/tmp/pi-spine-coverage-check-retry.log` — #222 isolation 90.46%)
- [x] #282, #281, #278 closed when wave 0 landed; #279 closed when wave 1 landed
- [x] CI green on pre-bump HEAD `58d1aa79` ([33916294750](https://github.com/beettlle/pi-spine/actions/runs/33916294750))
- [x] Published **v2.19.0** 2026-09-04 after operator approval

**Release note (published):** v2.19.0 — Operator handoff quality: runbook/operator-rule handoff packet (#282), PROMPT Risk/Problem theory (#281), diagnose `background[]`/`assessmentReason` (#278), issue-draft/handoff SBAR sections (#279). Tag `v2.19.0` @ `a73b9ced`; [release workflow](https://github.com/beettlle/pi-spine/actions/runs/33918406120); CI @ `58d1aa79` ([33916294750](https://github.com/beettlle/pi-spine/actions/runs/33916294750)); GitHub [v2.19.0](https://github.com/beettlle/pi-spine/releases/tag/v2.19.0). Post-publish smoke OK (retry after registry lag F9/#247).

### Phase 88 — v2.20.0 close all open P2 issues (#280, #277, #266, #229, #230)

**Authoring:** 2026-09-05 · Manifest: [`spine-tasks/_authoring/release-v2.20.0/manifest.md`](_authoring/release-v2.20.0/manifest.md)

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-747 | Gate approve/reject `--synthesis` | S | #280 | Done |
| SP-748 | Optional Google quota probe | M | #277 | Done |
| SP-749 | `@ts-nocheck` CI/arch guard (Phase 0) | S | #266 Partial | Done |
| SP-750 | Phase 1 high-risk typing | M | #266 Closes | Done |
| SP-751 | Matrix env vars + `matrixMaxParallel` | M | #229 | Done |
| SP-752 | Per-row matrix status/retry/cancel | M | #230 | Done |

**Phase 88 exit criteria:**

- [x] Operator approved release scope (manifest)
- [x] SP-747–SP-752 `.DONE` and integrated on `main`
- [x] All five P2 issues CLOSED on GitHub
- [x] `npm run release:check` green; CI green on HEAD (`06b984f6` / [33995467069](https://github.com/beettlle/pi-spine/actions/runs/33995467069))
- [x] Published **v2.20.0** 2026-09-05 after operator approval

**Release note (published):** v2.20.0 — Close open P2 backlog: gate `--synthesis` (#280), Google quota probe (#277), `@ts-nocheck` Phase 0–1 (#266), matrix env/`matrixMaxParallel` (#229), per-row matrix status/retry/cancel (#230). Tag `v2.20.0` @ `90297be8`; [release workflow](https://github.com/beettlle/pi-spine/actions/runs/33996284816); CI @ `06b984f6` ([33995467069](https://github.com/beettlle/pi-spine/actions/runs/33995467069)); GitHub [v2.20.0](https://github.com/beettlle/pi-spine/releases/tag/v2.20.0).

**Deferred:** matrix epic remainder #225/#231; P3 backlog (#212, #211, #209, #135, #127, #124, #43); #266 Phase 2–3 typing follow-ups if filed.

### Phase 89 — v2.21.0 wait UX + dependency Waves A–B (#286, #285)

**Authoring:** 2026-09-13 · Manifest: [`spine-tasks/_authoring/release-v2.21.0/manifest.md`](_authoring/release-v2.21.0/manifest.md)

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-753 | wait human match/timeout headlines (P0) | S | #286 Partial | Pending |
| SP-754 | wait start banner + progress (P1) | S | #286 Partial | Pending |
| SP-755 | Wave A: pi-coding-agent 0.85 + audit clear | M | #285 Partial | Pending |
| SP-756 | wait progress docs + agent guidance (P2) | S | #286 Closes | Pending |
| SP-757 | Document minPiVersion / engines floors | S | #285 Partial | Pending |
| SP-758 | Wave B: TypeScript 6 + ESLint 10 | M | #285 Partial | Pending |

**Phase 89 exit criteria:**

- [x] Operator approved release scope (manifest)
- [ ] SP-753–SP-758 `.DONE` and integrated on `main`
- [ ] #286 CLOSED; #285 left OPEN or commented for Wave C deferral
- [ ] `npm run release:check` green; CI green on HEAD
- [ ] Publish **v2.21.0** only after operator approval

**Deferred:** #285 Wave C (Actions majors); #283/#284 typing; matrix epic #225/#231; P3 backlog.

### Phase 90 — v2.22.0 MastodonML incident cluster (#287–#292) + peer 0.87

**Authoring:** 2026-09-21 · Manifest: [`spine-tasks/_authoring/release-v2.22.0/manifest.md`](_authoring/release-v2.22.0/manifest.md)

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-759–SP-767 | DirtyWorktree / salvage / evidence / peer 0.87 | S/M | #287–#292 + peer | Done |

**Release note (published):** v2.22.0 — see manifest publish checklist. #285 Wave C still deferred.

### Phase 91 — v2.23.0 Actions Wave C (#285) + engine-lanes typing (#283)

**Authoring:** 2026-09-26 · Manifest: [`spine-tasks/_authoring/release-v2.23.0/manifest.md`](_authoring/release-v2.23.0/manifest.md)

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-768 | Wave C: Actions majors (v7 / github-script v9) | S | #285 Partial | Done |
| SP-769 | Document Actions majors | S | #285 Closes | Done |
| SP-770 | Type small engine-lanes + facade | M | #283 Partial | Done |
| SP-771 | Type review-* engine-lanes | M | #283 Partial | Done |
| SP-772 | Type matrix/merge engine-lanes | M | #283 Closes | Done |
| SP-773 | Document engine-lanes typing | S | #283 docs | Done |

**Phase 91 exit criteria:**

- [x] Operator approved release scope (manifest)
- [x] SP-768–SP-773 `.DONE` and integrated on `main` (merges `a01aede1`, `f29761cc`, `49966b25`, `0d3dc628`)
- [x] #285 and #283 CLOSED
- [ ] `npm run release:check` green; CI green on HEAD
- [ ] Publish **v2.23.0** only after operator approval

**Deferred:** #284 typing Phase 3; matrix epic #225/#231; P3 backlog; TypeScript 7 / `@types/node` 26.

---

### Phase 92 — v2.24.0 reconcile/doctor typing (#284) + dev dep hygiene

**Authoring:** 2026-09-26 · Manifest: [`spine-tasks/_authoring/release-v2.24.0/manifest.md`](_authoring/release-v2.24.0/manifest.md)

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-774 | Type reconcile-batch/orphan + reconcile facade | M | #284 Partial | Done |
| SP-775 | Type reconcile classify/diagnosis/context/light-cache | M | #284 Partial | Done |
| SP-776 | Type run-doctor-checks | S | #284 Closes | Done |
| SP-777 | Document reconcile/doctor typing | S | #284 docs | Done |
| SP-778 | Same-major dev dependency hygiene | S | — | Done |

**Phase 92 exit criteria:**

- [x] Operator approved release scope (manifest)
- [x] SP-774–SP-778 `.DONE` and integrated on `main`
- [x] #284 CLOSED
- [ ] `npm run release:check` green; CI green on HEAD
- [ ] Publish **v2.24.0** only after operator approval

**Deferred:** matrix epic #225/#231; P3 backlog; TypeScript 7 / `@types/node` 26.

### Phase 93 — v2.25.0 brutal-audit P0 + P1 quick wins (#296–#298, #300, #303, #306, #308)

**Authoring:** 2026-09-27 · Manifest: [`spine-tasks/_authoring/release-v2.25.0/manifest.md`](_authoring/release-v2.25.0/manifest.md)

| SP-* | Summary | Size | Issue | Wave | Status |
|------|---------|------|-------|------|--------|
| SP-779 | Stall watchdog observes worker exit before deadline | M | #308 Closes | 1 | Done |
| SP-780 | Journal tolerates torn lines | M | #296 Closes | 1 | Done |
| SP-781 | Matrix row runtime metachar guard | S | #297 Partial | 1 | Done |
| SP-782 | Integrate base-ref compare-and-swap | M | #298 Partial | 1 | Done |
| SP-783 | Matrix row shell timeout + output cap | S | #297 Closes | 2 | Done |
| SP-784 | Integrate checkout sync safety | M | #298 Closes | 2 | Done |
| SP-785 | Unified task-ID discovery (SP-1000+) | M | #300 Closes | 2 | Done |
| SP-786 | Quarantine corrupt batch-state | M | #303 Closes | 2 | Done |
| SP-787 | Worker spawn hardening | M | #306 Closes | 3 | Done |
| SP-788 | Engine crash journaling | S | #306 Partial | 3 | Done |
| SP-789 | Runbook: recovery-evidence hardening | S | docs | 3 | Done |

**Phase 93 exit criteria:**

- [x] Operator approved release scope (manifest)
- [x] SP-779–SP-789 `.DONE` and integrated on `main` (waves 1–3: `658c2bad`, `0a239bfb`, `e9ffc7c8`)
- [x] #296, #297, #298, #300, #303, #306, #308 CLOSED
- [x] `npm run release:check` green (2709/2709, 89.96% lines on `v2.25.0`); CI green on HEAD
- [x] Publish **v2.25.0** only after operator approval (published 2026-09-27; post-publish smoke OK)

**Deferred:** P1 #299, #301, #302, #304, #305, #307; P2 #309–#323; TypeScript 7 / `@types/node` 26.

### Phase 94 — v2.26.0 state and lock hardening + remaining P1s (#293, #299, #301, #302, #304, #305, #307)

**Authoring:** 2026-09-27 · Manifest: [`spine-tasks/_authoring/release-v2.26.0/manifest.md`](_authoring/release-v2.26.0/manifest.md)

| SP-* | Summary | Size | Issue | Wave | Status |
|------|---------|------|-------|------|--------|
| SP-790 | Refuse post-archive batch-state resurrection | M | #293 Closes, #301 Partial | 1 | Done |
| SP-798 | Lane merge out-of-scope fail-closed | M | #304 Closes | 1 | Done |
| SP-799 | Async contract shell runner | M | #305 Partial | 1 | Done |
| SP-801 | Worker fails closed when pi is missing | S | #299 Closes | 1 | Done |
| SP-791 | Atomic batch-state update helper | M | #301 Partial | 2 | Done |
| SP-792 | Abort/complete/dismiss archive in-lock state | M | #301 Partial | 2 | Done |
| SP-793 | `bypassOwnerCheck` rename + bypass audit | M | #301 Closes | 2 | Done |
| SP-800 | Async contract verification | M | #305 Closes | 2 | Done |
| SP-794 | Lock steal-by-rename | M | #302 Partial | 3 | Done |
| SP-795 | Durable `writeJsonAtomic` | S | #302 Partial | 3 | Done |
| SP-796 | Shrink terminal lock sections | M | #302 Partial | 3 | Done |
| SP-797 | Async engine lock wait | M | #302 Closes | 3 | Done |
| SP-802 | Sequence wait deadline + stall exit | M | #307 Closes | 4 | Done |
| SP-803 | Runbook: v2.26.0 state and lock hardening | S | docs | 4 | Done |

**Phase 94 exit criteria:**

- [x] Operator approved release scope (manifest)
- [x] SP-790–SP-803 `.DONE` and integrated on `main` (waves 1–4: `92a53711`, `d631f3d8`, `56fecde6`, `54989646`)
- [x] #293, #299, #301, #302, #304, #305, #307 CLOSED
- [x] `npm run release:check` green (2769/2769, 90.04% lines on `v2.26.0`); CI green on HEAD
- [x] Publish **v2.26.0** only after operator approval (published 2026-10-03; post-publish smoke OK)

**Deferred:** P2 #309–#323; #294; #332 (reviewer exits with no artifact); #333 (`detached-start-orphan-timeout` flake); TypeScript 7 / `@types/node` 26.

### Phase 95 — v2.27.0 provider quota fallback (#329) + review integrity (#328, #330, #332, #333)

**Authoring:** 2026-10-03 · Manifest: [`spine-tasks/_authoring/release-v2.27.0/manifest.md`](_authoring/release-v2.27.0/manifest.md) · Pin `hard` (zai/glm-5.3); wave 1 starts after the z.ai weekly reset (2026-10-05 17:01 UTC)

| SP-* | Summary | Size | Issue | Wave | Status |
|------|---------|------|-------|------|--------|
| SP-804 | Provider quota error classifier | S | #329 Partial | 1 | Done |
| SP-805 | `agents.quotaFallbackProfile` + profile override env | M | #329 Partial | 1 | Done |
| SP-812 | Isolate tests and CLI final reviews from the live journal | S | #328 Partial | 1 | Done |
| SP-815 | No salvage recommendation under a live engine | S | #330 Closes | 1 | Done |
| SP-806 | Worker quota failure classification | M | #329 Partial | 2 | Done |
| SP-807 | Quota fallback decision | S | #329 Partial | 2 | Done |
| SP-813 | Refuse untrusted review honors; contract before final honor | M | #328 Closes | 2 | Done |
| SP-814 | Reviewer no-artifact re-spawn + reviewer logs | M | #332 Closes, #294 Partial | 2 | Done |
| SP-808 | Quota fallback state + sticky profile override | M | #329 Partial | 3 | Done |
| SP-816 | Deflake detached-start orphan-timeout test | S | #333 Closes | 3 | Done |
| SP-817 | Replace micromatch with picomatch | S | security | 3 | Done |
| SP-818 | pi-coding-agent dev pin ^1.0.1 | S | deps | 3 | Done |
| SP-809 | Quota fallback auto-retry | M | #329 Partial | 4 | Done |
| SP-810 | Quota fallback diagnose + doctor surface | M | #329 Partial | 4 | Done |
| SP-811 | Docs: quota fallback + v2.27.0 runbook | S | #329 Closes | 4 | Done |

**Phase 95 exit criteria:**

- [x] Operator approved release scope (manifest)
- [x] SP-804–SP-818 `.DONE` and integrated on `main`
- [x] #328, #329, #330, #332, #333 CLOSED
- [x] `npm audit --omit=dev` 0 high
- [x] `npm run release:check` green (2877/2877, 90.39% lines on `2751a6aa`); CI green on HEAD
- [x] Publish **v2.27.0** only after operator approval (published 2026-10-10; post-publish smoke OK)

### Phase 96 — v2.27.1 reviewer extension isolation (#334) + rules manifest churn (#315) + gate streak fail-closed (#314)

**Authoring:** 2026-10-10 · Manifest: [`spine-tasks/_authoring/release-v2.27.1/manifest.md`](_authoring/release-v2.27.1/manifest.md) · Patch profile · Pin `default` (zai/glm-5.3-flash, medium; operator 2026-10-13), escalation `hard`, quota fallback `allegretto`

| SP-* | Summary | Size | Issue | Wave | Status |
|------|---------|------|-------|------|--------|
| SP-828 | Stet contract review on `qwen/qwen3.8-27b` + OpenJev critic; contract script counts active findings | S | — (operator) | 0 | Done |
| SP-829 | Hermetic worker-prompt-rules tests (`release:check` red after `13ea1975`) | S | — (operator) | 0b | Done |
| SP-830 | Integrate removes branch-deleted paths from the base checkout | S | #346 Closes | 0b | Done |
| SP-819 | Reviewer spawns pass `pi -ne` by default; `agents.reviewer.loadUserExtensions` opt-out | S | #334 Partial | 1 | Done |
| SP-820 | Classify reviewer provider request errors (`*_review_provider_error`) | S | #334 Partial | 1 | Done |
| SP-823 | Idempotent rules manifest sync; drop deprecated merge wrapper | S | #315 Closes | 1 | Done |
| SP-824 | Gate streak reset failure fails closed and is journaled | S | #314 Partial | 1 | Done |
| SP-821 | Diagnose recommends re-review, not salvage, for review-infra failures | S | #334 Partial | 2 | Done |
| SP-822 | Doctor warns about context-rewriting pi extensions | S | #334 Partial | 2 | Done |
| SP-825 | Docs: reviewer isolation and re-review recovery | S | #334 Closes | 2 | Done |
| SP-826 | Worker tail prompt names Contract testCommand; worker.md sent once | S | #335 Closes | 2 | Done |
| SP-827 | Execute tasks run at effective Review Level 0 (+ validate warning) | S | #336 Closes | 2 | Done |

**Stet gating (added 2026-10-11):** SP-828 lands first (release wave 0) and every code packet's Contract ends with the stet review — `default` for SP-819, SP-820, SP-821, SP-824, SP-827; `lenient` for SP-822, SP-823, SP-826; SP-825 (docs) has no stet step. `lanes.maxParallel` is 2 for this release. See "Stet batch policy (current)" under Phase 58.

**Phase 96 exit criteria:**

- [x] Operator approved release scope (manifest; 10 tasks — patch cap 8, operator override; 2026-10-14)
- [x] SP-828 `.DONE` and integrated on `main` before wave 1 starts (`31cd2314`)
- [x] SP-829 and SP-830 `.DONE` and integrated on `main` before wave 1 starts; post-integrate `release:check` green (`089a7903`, fix `5df55050`)
- [x] Wave 1 SP-819, SP-820, SP-823, SP-824 `.DONE` and integrated on `main`; post-integrate `release:check` green (`1b0a522a`)
- [x] Wave 2 SP-821, SP-822, SP-826, SP-827 `.DONE` and integrated on `main`; post-integrate `release:check` green (`42fb9c66`)
- [x] SP-825 `.DONE` and integrated on `main` (`846effde`); `release:check` green on final `HEAD`
- [x] #334, #315, #335, #336, #346 CLOSED; #314 progress noted (stays open for streak locking)
- [x] `npm run release:check` green; CI green on HEAD (`e3482d03` / [38686308991](https://github.com/beettlle/pi-spine/actions/runs/38686308991))
- [x] Publish **v2.27.1** only after operator approval (`7ca76c60`, [release.yml 38687934667](https://github.com/beettlle/pi-spine/actions/runs/38687934667), stage approved 2026-10-15, smoke OK)

### Phase 97 — Numeric task ID sort (#352, P0) + local worker model trial

**Authoring:** 2026-10-15 · Worker: trial profile `qwen-flash` (`llama.cpp/qwen3.8-flash-next-iq3_s`, medium, 32.8K context) via `SPINE_AGENT_PROFILE_OVERRIDE`; reviewers unchanged (`google/gemini-3.1-pro-preview`, high). `activeProfile` stays `default`.

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-831 | Planner and `spine deps` sort task IDs with `compareTaskIds` (SP-999 before SP-1000) | S | #352 Closes | **Done** (`ea16ee56`) |

**Batch env:** `SPINE_STET_NO_AUTO_FINISH=1`, `SPINE_AGENT_PROFILE_OVERRIDE=qwen-flash`, `STET_CRITIC_ENABLED=false` (the llama.cpp server holds `127.0.0.1:8080`, the OpenJev critic port; `.review/config.toml` unchanged).

- [x] SP-831 integrated `ea16ee56` (batch `20261017T040331-ba48`); `lmstudio/meta/muse-glimmer` worker trial skipped stet triage and `.DONE`, so `google/gemini-4-argon` finished the worker run; release:check green (2955/2955)

### Phase 98 — Release v2.28.0: reviewer profiles, per-task worker profiles, reviewer metrics, quota fixes

**Authoring:** 2026-10-17 · Manifest: `spine-tasks/_authoring/release-v2.28.0/manifest.md` · Worker: `activeProfile: sonnet` (`anthropic/claude-sonnet-5-5`, high); quota fallback `gemini4`. GLM and Kimi pools exhausted — no `zai/*` / `kimi-coding/*` pins. After SP-834 lands, reviewer profiles are switched on so no worker is reviewed by its own model family.

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-832 | Reviewer profile resolution + model-family guard | M | #355 Partial | **Done** (`49c6a719`) |
| SP-833 | PROMPT `**Profile:**` / `**Thinking:**` / `**Reviewer Profile:**` | M | #340, #355 Partial | **Done** (`cdfe5e7a`) |
| SP-834 | Engine reviews use effective reviewer profile | M | #355 Closes | **Done** (`8b5d9996`) |
| SP-835 | Worker per-task profile/thinking override | M | #340 Partial | Done `7ecae1dc` |
| SP-836 | `retry --profile` + `escalatePolicy` | M | #340 Closes | Done (`c391a40d`, merge `69a85f17`) |
| SP-837 | Reviewer rows in run-metrics | M | #325 Closes | Done (`8c269742`, merge `69a85f17`) |
| SP-838 | Google/Anthropic quota classification | S | #351 Partial | Done `bcadee3b` |
| SP-839 | Z.ai/Kimi quota probes | S | #351 Closes | Done `5179fa03` |
| SP-840 | Engine code review baseline | S | #343 Closes | Done `5a91c788` |
| SP-841 | Worker prompt drops per-step plan review | S | #354 Closes | Done `8114d3c6` |
| SP-842 | Heartbeat reads live preflight state | S | #353 Closes | Done `8dbf7fcf` |
| SP-843 | Quota fallback expiry / clear | M | #350 Closes | Staged |

### Phase 100 — Release v2.29.0: lane commit keep paths, separate contract review step

**Authoring:** 2026-10-22 · Manifest: `spine-tasks/_authoring/release-v2.29.0/manifest.md` (guardrails: ≤ 2 M packets, scope freeze at Phase 3, published global binary only, chain depth ≤ 2). Scope approval pending.

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-844 | Lane commit keep paths (`.review/`), one sanitizer, `.DONE` survival | M | #349 Closes | Done — integrated `a78f5098` |
| SP-845 | `reviewCommand` + `contract.reviewTimeoutMs` + `contract.reviewPolicy` | M | — | Done — integrated `a78f5098` |

### Phase 101 — Release v2.30.0: stet v1.4.0 adoption, diagnosis and land-loop fixes

**Authoring:** 2026-11-01 · Manifest: `spine-tasks/_authoring/release-v2.30.0/manifest.md` (guardrails carried from v2.29.0; Batch A without stet, Batch B with blocking stet `reviewCommand`, switched to advisory for retries). Scope approved 2026-11-01. Published v2.30.0 2026-11-06.

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-846 | Stet contract script: severity/confidence threshold gate | S | — | Done — integrated `655973a5` |
| SP-847 | Runbook + stet overview: threshold gate, v1.4.0 floor | S | — | Done — integrated `655973a5` |
| SP-848 | Authoring: stet in `reviewCommand`, strictness by size | S | — | Done — integrated `655973a5` |
| SP-854 | `pi-coding-agent` 1.4.0; `npm audit` no high | S | — | Done — integrated `655973a5` |
| SP-849 | Doctor: stet version floor v1.4.0 | S | — | Done — integrated `45fd75c4` |
| SP-850 | Task in review is not state drift; live engine → wait | S | #356 Closes | Done — integrated `45fd75c4` |
| SP-851 | Detached resume ignores pre-resume failed state | S | #370 Closes | Done — integrated `45fd75c4` |
| SP-852 | Worker rules loader skips oversize rule | S | #337 Closes | Done — integrated `45fd75c4` |
| SP-853 | `worker.rules_selected` post-load fields | S | #345 Closes | Done — integrated `901e003f` |
| SP-855 | Code/final reviewer rules scoped to task files | S | #357 Closes | Done — integrated `45fd75c4` |
| SP-856 | Integrate/complete suggest wait while engine finalizes | S | #371 Closes | Done — integrated `45fd75c4` |

### Phase 102 — Release v2.31.0: wait/pause-retry/salvage dogfood + stet range + git-ai snapshot + peer 1.5.2

**Authoring:** 2026-11-16 · Manifest: `spine-tasks/_authoring/release-v2.31.0/manifest.md`. Scope approved 2026-11-16. **Published v2.31.0** 2026-11-17 — tag `v2.31.0` (`6710faa0`), npm `latest` 2.31.0 (OIDC stage + 2FA approve `172ac1ad-da11-40e0-8ec8-f63b5a77325e`), global smoke OK. #338 deferred. Closed #372–#376.

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-857 | Runbook: wait / pause-retry / salvage recovery | S | — | Done — batch `20261117T000334-0f39` |
| SP-858 | Docs: git-ai notes + peer 1.5.2 | S | — | Done — batch `20261117T000334-0f39` |
| SP-859 | mutating-help ignores refs/notes + .git/ai | S | #372 Closes | Done — closed |
| SP-860 | wait ignores needs_retry while siblings run | S | #375 Closes | Done — closed |
| SP-861 | pause/retry without stale_engine_pid dead-end | S | #376 Closes | Done — closed |
| SP-862 | complete/dismiss after salvage without --force | S | #374 Closes | Done — closed |
| SP-863 | Stet review bounded to task commits | S | #373 Closes | Done — closed |
| SP-864 | Lockfile pi-coding-agent 1.5.2 | S | — | Done — batch `20261117T000334-0f39` |

---

| Priority | Requirement | Phase | Status |
|----------|-------------|-------|--------|
| ~~P1~~ | Phase 3 recovery + multi-lane | 3 | **Done (TP-015–019)** |
| **P1** | Review fail-closed | 4 | **Staged (TP-020)** |
| **P1** | Integrate gate + evidence | 4 | **Staged (TP-021)** |
| P2 | Honest post-mortem | 4 | **Staged (TP-022)** |
| ~~P1~~ | Pending batch scope (`spine batch start pending` / `spine run pending`) | 5 | **Done (TP-024)** |
| ~~P1~~ | Dashboard server + SSE (NFR-OBS-02) | 5 | **Done (TP-023)** |
| ~~P2~~ | Dashboard UI + parity (NFR-OBS-04, GAP-UX-03) | 5 | **Done (TP-025, TP-026)** |
| ~~P3~~ | Dashboard CLI startup operator hints | 5 | **Done (TP-027)** |
| P3 | Doctor `maxParallel` sizing hint | 5 | **Done (TP-028)** |
| **P2** | `/spine-deps` + dependency graph CLI | 8 | **Done (TP-031)** |
| ~~P2~~ | `/spine-settings` + settings CLI (FR-CFG-03) | 8 | **Done (TP-035)** |
| ~~P2~~ | Worker MCP tools (§14.5) | 8 | **Done (TP-036–038)** |
| ~~P1~~ | Multi-task batch resume | 8 | **Done (TP-039–041)** |
| ~~P1~~ | Lane packing vs parallel execution (GAP-SCHED-01) | 8 | **Done (TP-042)** |
| **P1** | Local install + adoption fixture (pre-publish) | 9 | **Staged (TP-043–044)** |
| **P1** | Stub-free + real-pi dogfood | 9 | **Staged (TP-047–048)** |
| **P2** | Operator runbook + env overrides | 9 | **Staged (TP-046, TP-049)** |
| **P2** | Taskplane coexistence guard | 9 | **Staged (TP-045)** |
| **P3** | createAgentSession backend (v1.1) | 9 | **Staged (TP-050)** |
| **P0** | Stall worker output capture (FR-STALL-01) | 11 | **Done (SP-056)** |
| **P1** | Checkpoint warnings + salvage inspect | 11 | **Done (SP-057, SP-058)** |
| **P2** | Optional WIP commit on stall | 11 | **Staged (SP-059)** |
| **P1** | Stall epic docs + SAT-020 fixture | 11 | **Done (SP-060)** |
| **P1** | 77% code coverage policy | 12 | **Staged (SP-061)** |
| **P1** | Agent prompt improvements (worker/reviewer/supervisor) | 12 | **Staged (SP-062–069)** |




### Phase 114 — Release v2.45.0: diagnostics bugs (#465) + oldest P2s (#312, #317, #318, #323)

**Authoring:** 2026-12-27 · Manifest [`spine-tasks/_authoring/release-v2.45.0/manifest.md`](_authoring/release-v2.45.0/manifest.md). Operator closed stale epic #324, asked to implement/close P2s oldest-to-newest after bug fixes, then added #323. Scope approved 2026-12-27. Pause after packet creation — Phase 4 not started. **2026-12-27 split:** M packets SP-1007/SP-1009/SP-1010/SP-1014 superseded into S packets SP-1017–SP-1026 for the flash worker pin; 21 tasks vs minor cap 15 (operator override). **2026-12-27 Kimi routing:** SP-1002, SP-1003, SP-1004, SP-1005, SP-1011, SP-1012, SP-1013, SP-1015, SP-1016, SP-1024, SP-1025, and SP-1026 use `**Profile:** allegretto`; SP-1021 and SP-1023 stayed on flash because wave 0 was already running.

| SP-* | Summary | Size | Bucket | Status |
|------|---------|------|--------|--------|
| SP-1002 | Evidence summary matches live gate and integrate state (#465) | S | Bug | **Done** |
| SP-1003 | Gate stays closed when required test evidence is missing (#465) | S | Bug | **Done** |
| SP-1004 | Quiet `stale_engine_pid` on healthy diagnose (#465) | S | Bug | **Done** |
| SP-1005 | Preflight names the failing check (#465) | S | Bug | **Done** |
| SP-1006 | Supervisor observations only on change plus heartbeat (#312) | S | Enh | **Done** |
| SP-1007 | Incremental journal reader for reconcile ticks (#312) | M | Enh | **Superseded** by SP-1017, SP-1018 |
| SP-1017 | Incremental journal reader leaf (#312) | S | Enh | **Done** |
| SP-1018 | Reconcile and supervisor use incremental journal (#312) | S | Enh | **Done** |
| SP-1008 | Fail fast when `agentSession` cannot isolate lanes (#317) | S | Enh | **Done** |
| SP-1009 | Per-lane tool context for `agentSession` workers (#317) | M | Enh | **Superseded** by SP-1019, SP-1020 |
| SP-1019 | Pass `agentSession` env and timeouts (#317) | S | Enh | **Done** |
| SP-1020 | Per-lane tool context for `agentSession` workers (#317) | S | Enh | **Done** |
| SP-1010 | Replace `SPINE_TEST_*` production hooks with injection (#318) | M | Enh | **Superseded** by SP-1021–SP-1024 |
| SP-1021 | Inject `gitPorcelain` failure seam (#318) | S | Enh | **Done** |
| SP-1022 | Inject git inspection failure seam (#318) | S | Enh | **Done** |
| SP-1023 | Inject strip-DONE failure seam (#318) | S | Enh | **Done** |
| SP-1024 | Arch guard against `SPINE_TEST_*` hooks (#318) | S | Enh | **Done** |
| SP-1011 | Document the diagnostics fixes (#465) | S | Docs | **Done** |
| SP-1012 | Document supervisor, agentSession, and test-hook changes | S | Docs | **Done** |
| SP-1013 | Pre-landed warning ignores declared dependency paths (#465) | S | Bug | **Done** |
| SP-1014 | Branch coverage threshold and recovery-module floors (#323) | M | Enh | **Superseded** by SP-1025, SP-1026 |
| SP-1025 | Aggregate branch coverage threshold (#323) | S | Enh | **Done** |
| SP-1026 | Recovery-module coverage floors (#323) | S | Enh | **Done** |
| SP-1015 | Real-Pi workflow runs or skips explicitly (#323) | S | Enh | **Done** |
| SP-1016 | Document CI branch coverage and real-Pi gate (#323) | S | Docs | **Done** |

**Release scope ID:** `SP-1002,SP-1003,SP-1004,SP-1005,SP-1006,SP-1008,SP-1011,SP-1012,SP-1013,SP-1015,SP-1016,SP-1017,SP-1018,SP-1019,SP-1020,SP-1021,SP-1022,SP-1023,SP-1024,SP-1025,SP-1026`

**v2.45.0 release:** Shipped as npm `pi-spine@2.45.0` (tag `v2.45.0`) on 2026-12-28. All 21 tasks done across 10 batches; #324, #465, #312, #317, #318, and #323 closed. Post-integrate coverage isolation `280fa685`, journal inode reuse `59f8b271`, and resume.mjs owning-suite tests `b9e6e4e6` kept the 78% `resume.mjs` floor. Tag `v2.45.0` @ `794551cf`; [release workflow](https://github.com/beettlle/pi-spine/actions/runs/52248073038); CI @ `794551cf` ([52248070978](https://github.com/beettlle/pi-spine/actions/runs/52248070978)); GitHub [v2.45.0](https://github.com/beettlle/pi-spine/releases/tag/v2.45.0). Post-publish smoke OK; global `spine` is 2.45.0.

### Phase 113 — Release v2.44.0: planner controls (#453, #469, #470, #471) + v2.43.0 lesson bugs

**Authoring:** 2026-12-24; #472 packets 2026-12-26 · Manifest [`spine-tasks/_authoring/release-v2.44.0/manifest.md`](_authoring/release-v2.44.0/manifest.md). Operator required #453, #469, #470, #471 (2026-12-24) and #472 (2026-12-26). Scope approved 2026-12-26. #469 split into SP-984–SP-987 and SP-995–SP-996; #470 into SP-981–SP-983 and SP-994; #472 into SP-999, SP-1001, SP-1000. Bugs from the v2.43.0 lessons: #460, #461, #462, #463, #466.

| SP-* | Summary | Size | Bucket | Status |
|------|---------|------|--------|--------|
| SP-975 | Sync on land resolves absolute taskFolder (#460) | S | Bug | **Done** |
| SP-976 | Worker usage sidecar never fails a done task (#461) | S | Bug | **Done** |
| SP-977 | `batch complete` works right after integrate (#463) | M | Bug | **Done** |
| SP-978 | Deterministic early-honor reviewer test (#466) | S | Bug | **Done** |
| SP-979 | Non-JS full-suite commands in packing weight (#471) | S | Enh | **Done** |
| SP-980 | Planner Review Level 2 caps (#453) | S | Enh | **Done** |
| SP-981 | `prefer` soft edges in dependencies.json (#470) | S | Enh | **Done** |
| SP-982 | Soft-edge normalization and report module (#470) | S | Enh | **Done** |
| SP-983 | Soft-edge wave deferral + `waves.honorSoftEdges` (#470) | S | Enh | **Done** |
| SP-984 | `**Blocked Until Closed:**` packet header (#469) | S | Enh | **Done** |
| SP-985 | Manual task holds CLI (#469) | S | Enh | **Done** |
| SP-986 | External-gate held-task resolver (#469) | S | Enh | **Done** |
| SP-987 | Honor external gates and holds in `spine plan` (#469) | S | Enh | **Done** |
| SP-988 | Operator docs: planner controls and external gates | S | Docs | **Done** |
| SP-989 | Authoring docs: `Blocked Until Closed` and soft edges | S | Docs | **Done** |
| SP-990 | `spine wait --until` group aliases (#458) | S | Enh | **Done** |
| SP-991 | `spine wait --until` group aliases in docs and skills (#459) | S | Docs | **Done** |
| SP-992 | Gitignored-dirt recovery command that works (#461) | S | Bug | **Done** |
| SP-993 | Planner per-profile concurrency cap (#453) | S | Enh | **Done** |
| SP-994 | Soft edges as planner tie-breakers (#470) | S | Enh | **Done** |
| SP-995 | Tracker issue-state lookup (#469) | S | Enh | **Done** |
| SP-996 | Honor external gates and holds in `batch start` (#469) | S | Enh | **Done** |
| SP-997 | Bump `pi-coding-agent` to 1.12.0 | S | Enh | **Done** |
| SP-998 | Post-land fix commits are not `human_base_diverged` (#462) | S | Bug | **Done** |
| SP-999 | Configurable Contract command character limit (#472) | S | Enh | **Done** |
| SP-1000 | Document `contract.testCommandMaxLength` (#472) | S | Docs | **Done** |
| SP-1001 | Honor configured Contract command length at parse call sites (#472) | S | Enh | **Done** |

**Release scope ID:** `SP-975,SP-976,SP-977,SP-978,SP-979,SP-980,SP-981,SP-982,SP-983,SP-984,SP-985,SP-986,SP-987,SP-988,SP-989,SP-990,SP-991,SP-992,SP-993,SP-994,SP-995,SP-996,SP-997,SP-998,SP-999,SP-1000,SP-1001`

**v2.44.0 release:** Shipped as npm `pi-spine@2.44.0` (tag `v2.44.0`) on 2026-12-27. All 27 tasks done across 12 batches; #453, #458, #459, #460–#463, #466, #469–#472 closed. Post-integrate fixture hotfixes `c0bb8ca1` / `bd628b9a` kept `formatPlanHuman` tests alive through unstubbed `npm test`. Tag `v2.44.0` @ `7ac6ce30`; [release workflow](https://github.com/beettlle/pi-spine/actions/runs/52148837160); CI @ `7ac6ce30` ([52148835097](https://github.com/beettlle/pi-spine/actions/runs/52148835097)); GitHub [v2.44.0](https://github.com/beettlle/pi-spine/releases/tag/v2.44.0). Post-publish smoke OK; global `spine` is 2.44.0.

### Phase 112 — Release v2.43.0: onboarding overhaul + #436 core planner packing

**Authoring:** 2026-12-18 · Packets only (release not started; no manifest yet). Trigger: a clean consumer `spine init` hit a dead end — preflight suggests `spine init` for `dependencies.json` problems, init never writes that file, and the authoring rule documented an `edges` format the engine rejects. Profile: minor with operator override (3 enhancement features — deps commands SP-956+SP-967, rules install SP-957+SP-968, `init --repair` SP-964; 16 tasks vs cap 15). M packets SP-956/957/962 split into S halves (SP-967–SP-969) for the flash worker pin; SP-964 stays the single M. Issues #437–#452 filed 2026-12-19 and linked as `Closes #N` in each onboarding Mission.

**2026-12-19 update:** Manifest [`spine-tasks/_authoring/release-v2.43.0/manifest.md`](_authoring/release-v2.43.0/manifest.md); scope approved 2026-12-19. Operator added the core of [#436](https://github.com/beettlle/pi-spine/issues/436) (planner packs waves by file-scope disjointness) as SP-970–SP-974 (`Refs #436`); override widened to 4 enhancement features, 21 tasks. #436 remainder split to #453–#457. #360 and #361 closed after close-out audit. Planner scope runs **after** the onboarding scope so a planner change cannot repack onboarding waves mid-release.

| SP-* | Summary | Size | Bucket | Status |
|------|---------|------|--------|--------|
| SP-954 | dependencies.json v1 format in authoring rule + skill | S | Docs | **Done** |
| SP-955 | Split init into `src/init/*` (behavior-preserving) | S | Quality | **Done** |
| SP-956 | Pure `deps-file.mjs` module (empty file, shape detect, repair) | S | Enh | **Done** |
| SP-957 | Package spine rules + `spine rules install` | S | Enh | **Done** |
| SP-958 | Init scaffolds `dependencies.json` | S | Bug | **Done** |
| SP-959 | Preflight dependencies.json dead end | S | Bug | **Done** |
| SP-960 | Guard test for documented dependencies.json examples | S | Quality | **Done** |
| SP-961 | Commit-based release notes + remove stray `test.txt` | S | Quality | **Done** |
| SP-962 | Init testing-command detection | S | Bug | **Done** |
| SP-963 | Init next-steps output (commit before doctor) | S | Bug | **Done** |
| SP-964 | `spine init --repair` | M | Enh | **Done** |
| SP-965 | Greenfield onboarding E2E test | S | Quality | **Done** |
| SP-966 | Onboarding docs refresh (+ runbook `contract.enforceFileScope`) | S | Docs | **Done** |
| SP-967 | `spine deps init` / `spine deps repair` CLI | S | Enh | **Done** |
| SP-968 | Doctor advisory for drifted spine rules | S | Enh | **Done** |
| SP-969 | Init `baseBranch` detection, Flutter hook only for Flutter, no greenfield `TP-` prefix | S | Bug | **Done** |
| SP-970 | Merge lanes when a task overlaps several lanes (#436) | S | Bug | **Done** |
| SP-971 | Critical-path ordering of ready tasks (#436) | S | Enh | **Done** |
| SP-972 | Overlap components module (#436) | S | Enh | **Done** |
| SP-973 | Overlap-aware ready-set chunking (#436) | S | Enh | **Done** |
| SP-974 | Richer plan output: weights, profile, split reason (#436) | S | Enh | **Done** |

**Release scope ID:** `SP-954,SP-955,SP-956,SP-957,SP-958,SP-959,SP-960,SP-961,SP-962,SP-963,SP-964,SP-965,SP-966,SP-967,SP-968,SP-969`

**Planner scope ID (runs last):** `SP-970,SP-971,SP-972,SP-973,SP-974`

**v2.43.0 release:** Shipped as npm `pi-spine@2.43.0` (tag `v2.43.0`) on 2026-12-21. All 21 tasks done across 10 batches (onboarding W0–W5, planner W0–W3); #436–#452 closed. Post-integrate fixes `d949046b`, `f5c50ada`; SP-973 contract amendment `f396eea5`. Lessons filed as #460–#466.

**Planned waves (`spine plan`, 2026-12-18):** W0 SP-954/955/956/961 · W1 SP-957→SP-967 (serial lane, shared `bin/spine.mjs`)/958/960 · W2 SP-959/962/963/968 · W3 SP-969 (planner `split` chunk 2 of ready-set 2, maxTasks 4) · W4 SP-964/965 · W5 SP-966. Hot paths serialized by real deps or shared File Scope: `src/init/*`, `tests/spine-init.test.mjs`, `bin/spine.mjs`. Analyze overlap warnings (SP-957/SP-967, SP-962/SP-969) are intentional same-lane serialization.

### Phase 111 — Release v2.42.0: CONTRIBUTING + CheckResult remaining sites + doctor PATH checkout CLI + File Scope allow-list

**Authoring:** 2026-12-12 · Manifest: [`spine-tasks/_authoring/release-v2.42.0/manifest.md`](_authoring/release-v2.42.0/manifest.md). Operator asked to create the release packets after studying v2.32–v2.41 docs and landed work. Empty pending backlog / empty `bug` label backlog — bugs counted with override (doctor PATH remediations + remaining #361 CheckResult burn-down). Worker pin: `zai/glm-5.3-flash` (`default`); quota fallback `allegretto`. Scope approved 2026-12-12. **Published v2.42.0** 2026-12-13 UTC — `850710b8`, tag `v2.42.0`, npm `latest` 2.42.0 (OIDC stage + 2FA approve stage `6e9ef69a-542b-4661-917d-34007302eee8`), global smoke OK. #360 and #361 remain Partial/open. Do not redo #309/#310 fail-closed diagnosis, #400 waiter, SP-941 stale-detail, README landing, or SP-944–SP-946 standing orders.

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-947 | CONTRIBUTING.md + README/INDEX links | S | CONTRIBUTING gap (no issue) | Done |
| SP-948 | Runbook: quota-risk doctor signal is shipped | S | runbook leftover | Done |
| SP-949 | Operator docs for CheckResult unknown | S | #361 Partial | Done |
| SP-950 | Doctor PATH remediations prefer checkout CLI | S | doctor PATH | Done |
| SP-951 | Contract change-list failed git diff is unknown | S | #361 Partial | Done |
| SP-952 | Reconcile git helpers surface CheckResult unknown | S | #361 Partial | Done |
| SP-953 | Contract option: flag files added outside File Scope | S | #360 Partial | Done |

**Release scope ID:** `SP-947,SP-948,SP-949,SP-950,SP-951,SP-952,SP-953`

**Phase 111 exit criteria:**

- [x] Operator approved release scope / development start (2026-12-12)
- [x] Packets committed; Phase 4 execute waves
- [x] All SP-947–SP-953 `.DONE` and integrated on `main`
- [x] Post-integrate `release:check` green each wave
- [x] #361 / #360 remain Partial/open as scoped
- [x] Operator approved publish → bump minor → v2.42.0 published (OIDC stage + 2FA approve)

**Deferred:** #395 remaining; #400 optional status one-liner; #339/#341/#326/#362/#363/#317/#312; sidecar epic #390–#396; OpsSink #413–#427; typescript 7 / `@types/node` 26.

**Operator hygiene (not a packet):** `spine rules sync` on `main` after worker waves; restore `AGENTS.md` / `CLAUDE.md` if GitNexus `analyze` rewrites symbol counts.

### Phase 110 — Release v2.41.0: README landing rewrite + doctor/dashboard UX + pi-coding-agent 1.10.0 + worker/reviewer standing orders

**Authoring:** 2026-12-12 · Manifest: [`spine-tasks/_authoring/release-v2.41.0/manifest.md`](_authoring/release-v2.41.0/manifest.md). Scope approved 2026-12-12. Original worker pin `kimi-coding/k3.1-pro` (`allegretto`); live waves ran `zai/glm-5.3-flash` / `default` after kimi weekly quota 429 (`fe4eae28`). Empty pending backlog / empty `bug` label backlog — remaining bugs are doctor stale-detail UX + #400 waiter callout (operator override). Original M README (manifest SP-938) split into SP-938 first screen + SP-939 remainder. SP-944–SP-946 added as operator-requested standing-order work (docs-bucket override). Rules-manifest **sync** is operator hygiene on `main` (`spine rules sync`), not a worker packet — workers cannot edit `.spine/` except the agent copies listed in SP-944/SP-945 File Scope. **Published v2.41.0** 2026-12-13 UTC — `920b0932`, tag `v2.41.0`, npm `latest` 2.41.0 (OIDC stage + 2FA approve stage `8dbb4411-e244-4173-8564-f3b65e1d4b15`), global smoke OK. #400 remains Partial/open.

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-938 | README first screen: pitch, install, quick start | S | README gap (no issue) | Done |
| SP-939 | README remainder: core ideas, tables, status, license | S | README gap (no issue) | Done |
| SP-940 | Docs nav sync after README rewrite | S | README follow-through | Done |
| SP-941 | Doctor stale rules-manifest detail names drifted fields | S | doctor UX | Done |
| SP-942 | Dashboard: VL serialized-waiter reason | S | #400 Partial | Done |
| SP-943 | Bump `@earendil-works/pi-coding-agent` → 1.10.0 | S | dep drift | Done |
| SP-944 | Tighten worker standing orders | S | operator request (no issue) | Done |
| SP-945 | Reviewer five-gate rubric | S | operator request (no issue) | Done |
| SP-946 | Align authoring docs with engine-owned review | S | operator request (no issue) | Done |

**Release scope ID:** `SP-938,SP-939,SP-940,SP-941,SP-942,SP-943,SP-944,SP-945,SP-946`

**Phase 110 exit criteria:**

- [x] Operator approved release scope / development start
- [x] Packets committed; Phase 4 execute waves
- [x] All SP-938–SP-946 `.DONE` and integrated on `main`
- [x] Post-integrate `release:check` green each wave; CI green on version commit `920b0932`
- [x] #400 remains Partial/open as scoped
- [x] Operator approved publish → bump minor → v2.41.0 published (OIDC stage + 2FA approve)

**Deferred:** #395 remaining; #361 remaining; #339/#341/#360; sidecar epic #390–#396; OpsSink #413–#427; typescript 7 / `@types/node` 26.

**Operator hygiene (not a packet):** `spine rules sync` on `main` after worker waves, because Do NOT bans `.spine/` except the SP-944/SP-945 agent copies.


### Phase 109 — Release v2.40.0: dogfood hygiene + dashboard occupancy/log UX + pi-coding-agent 1.9.1

**Authoring:** 2026-12-11 · Manifest: [`spine-tasks/_authoring/release-v2.40.0/manifest.md`](_authoring/release-v2.40.0/manifest.md). Scope approved 2026-12-11. Worker pin: `kimi-coding/k3.1-pro` (`allegretto`). Empty pending backlog / empty `bug` label backlog — bug quota filled with doctor hygiene + dashboard correctness (operator override).

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-931 | Dogfood `.gitattributes` export-ignore | S | hygiene (#389 follow) | Done |
| SP-932 | Docs: #395 Partial — sidecar STATUS location + overrides | S | #395 Partial | Done |
| SP-933 | Untrack tracked+gitignored coverage policy test | S | doctor hygiene | Done |
| SP-934 | Dashboard: lane occupancy during REVISE / long verify | S | #400 Partial | Done |
| SP-935 | Dashboard: discriminate empty Worker log reasons | S | #347 Closes | Done — closed |
| SP-936 | Dashboard: expected log path + `lane logs --follow` hint | S | #348 Closes | Done — closed |
| SP-937 | Bump `@earendil-works/pi-coding-agent` → 1.9.1 | S | dep drift | Done |

**Release scope ID:** `SP-931,SP-932,SP-933,SP-934,SP-935,SP-936,SP-937`

**Phase 109 exit criteria:**

- [x] Operator approved release scope (2026-12-11)
- [x] Packets committed; Phase 4 execute waves
- [x] All SP-931–SP-937 `.DONE` and integrated on `main`
- [x] Post-integrate `release:check` green each wave; CI green on version commit `500f052f`
- [x] #347/#348 CLOSED after land; #395/#400 remain Partial/open as scoped
- [x] Operator approved publish → bump minor → v2.40.0 staged (awaiting 2FA; npm still 2.39.0 until approve)

**Deferred:** #361 remaining; #339/#341/#360; sidecar epic #390–#396; OpsSink #413–#427; typescript 7 / `@types/node` 26.


### Phase 108 — Release v2.36.0: VL→slot-pool (#358) + barrier honesty (#327) + dashboard port fallback (#388)

**Authoring:** 2026-11-30 · Manifest: [`spine-tasks/_authoring/release-v2.36.0/manifest.md`](_authoring/release-v2.36.0/manifest.md). Scope approved 2026-11-30; **amended** 2026-11-30 (split SP-897 M→S+S; add #388). Worker pin: `zai/glm-5.3-flash`, quota fallback `allegretto`. **Published v2.36.0** 2026-12-01 — `0fcd4f26`, tag `v2.36.0`, npm `latest` 2.36.0 (OIDC stage + 2FA approve), global smoke OK. Closed #327 #358 #388.

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-897 | VL slot-pool dispatch helper | S | #358 Partial | Done |
| SP-903 | Engine: wire VL→slot-pool; drop tick barriers | S | #358 Partial | Done |
| SP-898 | Persist `task.laneNumber` at VL dispatch | S | #358 Partial | Done |
| SP-899 | Resume: remaining VLs via slot pool | S | #358 Partial | Done |
| SP-900 | Stub early-dispatch + overlap serialize tests | S | #358 Partial | Done |
| SP-901 | Dashboard/status free-slot conflict-wait honesty | S | #327 Closes | Done — closed |
| SP-902 | Docs: FR-SCHED ticks advisory; runtime slot-pool | S | #358 Closes | Done — closed |
| SP-904 | Dashboard preferred-port EADDRINUSE fallback | S | #388 Partial | Done |
| SP-905 | Docs: dashboard preferred-port auto-fallback | S | #388 Closes | Done — closed |

**Release scope ID:** `SP-897,SP-898,SP-899,SP-900,SP-901,SP-902,SP-903,SP-904,SP-905`

**Phase 108 exit criteria:**

- [x] Operator approved release scope (2026-11-30)
- [x] Operator approved amended scope (2026-11-30 — SP-897 split + #388)
- [x] Operator approved packet commit (2026-11-30) — Phase 4 execute still pending
- [x] Operator approved Phase 4 execute (2026-11-30) — all waves + land loops
- [x] All SP-897–SP-905 `.DONE` and integrated on `main` (`cd250810`, 2026-12-01)
- [x] Post-integrate `release:check` green each wave; CI green on final HEAD ([46594021578](https://github.com/beettlle/pi-spine/actions/runs/46594021578))
- [x] #358, #327, and #388 CLOSED after land
- [x] Operator approved publish (2026-12-01) — bump minor → v2.36.0
- [x] Tag `v2.36.0` @ `0fcd4f26`; `release.yml` OIDC stage success ([46696405926](https://github.com/beettlle/pi-spine/actions/runs/46696405926)); GitHub [v2.36.0](https://github.com/beettlle/pi-spine/releases/tag/v2.36.0)
- [x] Maintainer 2FA approve staged package `7adc4c3c-8968-4479-ac2d-6b73f5b21cfc`; post-publish smoke OK; global `spine` v2.36.0

**Release note:** v2.36.0 — VL→slot-pool dispatch (drop tick barriers, #358); dashboard barrier honesty (#327); preferred-port `EADDRINUSE` auto-fallback (#388). Tag `v2.36.0` @ `0fcd4f26`; [release workflow](https://github.com/beettlle/pi-spine/actions/runs/46696405926); GitHub [v2.36.0](https://github.com/beettlle/pi-spine/releases/tag/v2.36.0). Post-publish smoke OK.

### Release v2.36.1 (patch) — #397 lane-binding fix

- [x] **v2.36.1 published** (2026-12-02) — tag `v2.36.1` @ `0521ed48`; fix `e2c745b7`; manifest [`spine-tasks/_authoring/release-v2.36.1/manifest.md`](_authoring/release-v2.36.1/manifest.md)
- [x] CI green on `e2c745b7`; `release.yml` [46988135884](https://github.com/beettlle/pi-spine/actions/runs/46988135884) OIDC stage success; GitHub [v2.36.1](https://github.com/beettlle/pi-spine/releases/tag/v2.36.1)
- [x] Maintainer 2FA approve staged package `8c2e74c8-022b-4f6a-b3e2-0cf2040aeb76`; post-publish smoke OK; global `spine` v2.36.1

**Release note:** v2.36.1 — Batch retry rejected lanes whose `taskIds` disagreed with `task.laneNumber` after resume slot rebind (#397). `rebindTasksToLane` keeps both sides in sync; resume and fresh-start binds share it.

**Deferred:** pi-coding-agent 1.7.0 peer bump; TS7 / `@types/node` 26; #361; #339; remaining enh backlog.

### Release v2.37.0 (minor) — #399 advisory File Scope (**published**)

**Authoring:** 2026-12-04 · Manifest: [`spine-tasks/_authoring/release-v2.37.0/manifest.md`](_authoring/release-v2.37.0/manifest.md). Scope approved 2026-12-04; **amended** 2026-12-04 (second-pass S-only split). Worker pin `zai/glm-5.3-flash`. **Published v2.37.0** 2026-12-05 — `920cf95c`, tag `v2.37.0`, npm `latest` 2.37.0 (OIDC stage + 2FA approve stage `12986ada-fbf3-4b1d-839e-a842a19f90d6`), global smoke OK. Closed #399. Partial #389 remains open.

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-906 | `lanes.fileScopeMode` config + resolver (strict default) | S | #399 Partial | Done |
| SP-907 | Characterize advisory-compatible parse, size, rule match (tests only) | S | #399 Partial | Done |
| SP-908 | Analyzer overlap severity: advisory → warning | S | #399 Partial | Done |
| SP-909 | Advisory worker/reviewer prompts, merge guidance | S | #399 Partial | Done |
| SP-912 | Advisory salvage: bounded WIP auto-commit (Review Level 2) | S | #399 Partial | Done |
| SP-913 | Advisory single-lane multi-task start | S | #399 Partial | Done |
| SP-914 | `create-spine-tasks` advisory docs (after SP-909) | S | #399 Closes | Done — closed |
| SP-910 | `npm audit` critical/high fix (pi-coding-agent / pi-mcp / cross-spawn / minimatch) | S | — | Done |
| SP-911 | Docs: colocated release hygiene (export-ignore, `files` allowlist) | S | #389 Partial | Done |

**Release scope ID:** `SP-906,SP-907,SP-908,SP-909,SP-910,SP-911,SP-912,SP-913,SP-914`

**Batches:** W0 `20261204T235055-9519` · W1 `20261205T002157-a4c7` · W2 `20261205T013306-a9b3` · W3 `20261205T022021-e47b`

**Phase 5–6:** Pre-tag CI green on `549bfe6b` ([47470472899](https://github.com/beettlle/pi-spine/actions/runs/47470472899)); porcelain unquote fix for Linux CI; `npm version minor` → `2.37.0`. Tag `v2.37.0` @ `920cf95c`; `release.yml` [47472588797](https://github.com/beettlle/pi-spine/actions/runs/47472588797); GitHub [v2.37.0](https://github.com/beettlle/pi-spine/releases/tag/v2.37.0). Maintainer 2FA approve staged package `12986ada-fbf3-4b1d-839e-a842a19f90d6`; post-publish smoke OK; global `spine` v2.37.0.

**Release note:** v2.37.0 — `lanes.fileScopeMode: "advisory"` (#399): File Scope as scheduling/rule hint with fail-closed deny-lists and Contract gates; advisory salvage bounds; single-lane multi-task start; colocated release-hygiene docs (#389 Partial); npm audit critical/high clear via pi-coding-agent lockfile bump.

**Deferred:** TS7 / `@types/node` 26; #361; #339; #389 doctor/`release-hygiene` apply; remaining enh backlog.


### Phase 105 — Release v2.33.1: emergency patch worker-usage salvage + json-mode failure summary

**Authoring:** 2026-11-21 · Manifest: `spine-tasks/_authoring/release-v2.33.1/manifest.md`. Scope approved 2026-11-21 (emergency patch #380/#381). **Published v2.33.1** 2026-11-22 — `834ee202`, tag `v2.33.1`, npm `latest` 2.33.1 (OIDC stage + 2FA approve), global smoke OK. Closed #380 #381. Outside-spine hotfix.

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-881 | Exclude worker-usage.json from salvage/dirty | S | #380 Closes | Done — outside-spine hotfix |
| SP-882 | Summarize --mode json failure for task.failed | S | #381 Closes | Done — outside-spine hotfix |


### Phase 104 — Release v2.33.0: Sep/Oct bugs + run-metrics usage producers

**Authoring:** 2026-11-19 · Manifest: `spine-tasks/_authoring/release-v2.33.0/manifest.md`. Scope approved 2026-11-19 (bug-only minor). **Published v2.33.0** 2026-11-21 — `74c2726f`, tag `v2.33.0`, npm `latest` 2.33.0 (OIDC stage + 2FA approve), global smoke OK. Closed #331 #294 #310 #311 #319 #338. Filed follow-ups #377 #378 #379; stet #40.

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-873 | Post-hoc Step 0 plan review prompt | S | #331 Closes | Done — closed |
| SP-874 | Step-0 plan review ordering | S | #294 Closes | Done — closed |
| SP-875 | Reconcile git helpers fail-closed | S | #310 Closes | Done — closed |
| SP-876 | Matrix lane slot leak + packet errors | S | #311 Closes | Done — closed |
| SP-877 | Audit leftovers (fileScope / contract.errors / fake-async) | S | #319 Closes | Done — closed |
| SP-878 | Parse pi `--mode json` usage stream | S | #338 Partial | Done |
| SP-879 | Worker JSON usage → task metrics | S | #338 Partial | Done |
| SP-880 | Reviewer JSON usage → review metrics | S | #338 Closes | Done — closed |


### Phase 103 — Release v2.32.0: contract/gate fail-closed + dashboard Host/SSE + Taskplane default drop

**Authoring:** 2026-11-18 · Manifest: `spine-tasks/_authoring/release-v2.32.0/manifest.md`. Scope approved 2026-11-18. **Published v2.32.0** 2026-11-19 — `28a826de`, tag `v2.32.0`, npm `latest` 2.32.0 (OIDC stage + 2FA approve), global smoke OK. Closed #309 #314 #313 #316 #359 #344. Theme: contract/gate fail-closed + dashboard Host/SSE + Taskplane default drop.

| SP-* | Summary | Size | Issue | Status |
|------|---------|------|-------|--------|
| SP-865 | Runbook: contract artifacts / must-not-change fail-closed | S | — | Done — batch `20261118T215035-07b5` |
| SP-866 | Runbook: gate streak lock + integrate gate line | S | — | Done — batch `20261119T164557-52e2` |
| SP-867 | Contract: reject `..`; fix `**`; fail-closed git diff | S | #309 Closes | Done — closed |
| SP-868 | Gate streak RMW lock (#314 remainder) | S | #314 Closes | Done — closed |
| SP-869 | Validate `--batch` IDs + review baseline | S | #313 Closes | Done — closed |
| SP-870 | Dashboard Host allowlist, snapshot errors, SSE cap | S | #316 Closes | Done — closed |
| SP-871 | Integrate omits approval-required Gate line after success | S | #359 Closes | Done — closed |
| SP-872 | Drop Taskplane from default worker alwaysInclude | S | #344 Closes | Done — closed |


---

## Verification

From `.pi/taskplane-config.json`:

- **unit:** `npm run typecheck && npm test`
- **build:** `npm run typecheck && npm test`

Run full `npm test` for any batch-touching change (`npm run typecheck && SPINE_WORKER_STUB=1 npm test`).

---

## Key Files

| Category | Path |
|----------|------|
| Tasks | `spine-tasks/` |
| PRD | `docs/PRD.md` |
| Gap list | `docs/compatibility/taskplane-gap-list.md` |
| Package | `bin/spine.mjs`, `src/batch/` |

---

## Technical Debt / Future Work

- **TP-020** — `taskplane-tasks/TP-020-review-fail-closed/PROMPT.md`
- **TP-021** — `taskplane-tasks/TP-021-integrate-gate/PROMPT.md`
- **TP-022** — `taskplane-tasks/TP-022-honest-postmortem/PROMPT.md`
- **TP-023** — `taskplane-tasks/TP-023-dashboard-server/PROMPT.md`
- **TP-025** — `taskplane-tasks/TP-025-dashboard-ui/PROMPT.md`
- **TP-026** — `taskplane-tasks/TP-026-dashboard-parity/PROMPT.md`
- **TP-027** — `taskplane-tasks/TP-027-dashboard-cli-startup/PROMPT.md`
- **TP-028** — `taskplane-tasks/TP-028-doctor-suggest-max-parallel/PROMPT.md`
- FR-INIT-05 `spine init --preset taskplane-compat` — **Staged (TP-030)**
- `spine migrate-from-taskplane` — **Staged (TP-030)**
