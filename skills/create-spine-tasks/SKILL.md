---
name: create-spine-tasks
version: 1.2.0
description: Decomposes PRDs and feature briefs into spine task packets (PROMPT.md, STATUS.md) under spine-tasks/ for autonomous execution via spine batch. Use when asked to "create a spine task", "decompose a PRD", "stage tasks for spine", "write PROMPT.md for spine", "create SP-* tasks", or queue work for spine workers.
---

# Create Spine Tasks

Creates structured task packets (`PROMPT.md` + `STATUS.md`) for autonomous execution via **pi-spine** (`spine batch start`, `/spine`). The spine engine handles waves, worktree lanes, checkpoint discipline, cross-model review, integrate gates, and the dashboard — so `PROMPT.md` stays focused on **what** to build, not **how** the orchestrator runs.

Works from a local pi-spine checkout (`pi install /path/to/pi-spine -l`) or after `pi install npm:pi-spine`.

## Architecture

```
PRD / brief
    │
    ├─ Lean authoring ─────────────────────────────────────────────┐
    │   Step 0? → Step A → Step B → Step C                       │
    │                                                             │
    └─ Full authoring ───────────────────────────────────────────┤
        Step 0? → A.5 clarify → A.6 checklist → B slice → C.5 analyze? → C
                                                                  │
create-spine-tasks skill     → PROMPT.md + STATUS.md (+ dependencies.json edits)
                             → optional _explore/ and _authoring/ artifacts
spine-orchestrator extension → Slash commands, batch guidance
spine CLI                      → tasks validate, tasks analyze, plan, batch start, gates
  ├─ .spine/agents/worker.md   → Worker standing orders (checkpoint discipline)
  ├─ .spine/agents/reviewer.md → Reviewer rubric
  └─ .spine/spine-config.json  → tasks root, testing commands, lanes, gates
```

The skill only creates and updates task files. Execution behavior lives in pi-spine and the worker/reviewer agent prompts. Authoring artifacts under `{tasksRoot}/_explore/` and `{tasksRoot}/_authoring/` inform decomposition — they are not batch engine input.

## Prerequisites

**If `.spine/spine-config.json` does not exist**, the project has not been initialized. Tell the user to run `spine init` first — the skill needs `paths.tasksRoot` (default `spine-tasks/`) and testing commands.

**Migrants from Taskplane:** `spine migrate-from-taskplane` or `spine init --tasks-root taskplane-tasks` keeps existing `TP-*` folders. Use the configured tasks root and ID prefix from `{tasksRoot}/CONTEXT.md`, not hard-coded `spine-tasks/`.

## Configuration

**Read `.spine/spine-config.json` first.** Primary keys:

| Key | Purpose |
|-----|---------|
| `paths.tasksRoot` | Task folder root (default `spine-tasks`) |
| `testing.test` / `testing.build` / `testing.testWithCoverage` | Test, build, and **coverage gate** commands for PROMPT.md verification (pi-spine default: `npm run coverage:check`, **≥77% line coverage**) |
| `referenceDocs` | Tier 3 docs for "Context to Read First" (also injected into worker tail when not in `neverLoad`) |
| `standards` | Explicit rule/doc paths; when `.cursor/rules/` exists these **append** after auto-selected rules (deduped) |
| `neverLoad` | Docs that must NOT appear in any task or worker context |

Override tasks root at runtime with `SPINE_TASKS_ROOT` (env > file).

---

## PRD → Task Decomposition

Use this workflow when the user supplies a PRD, epic brief, or feature spec instead of a single task description.

### Authoring modes

Pick **lean** or **full** before decomposition. Terminology aligns with [spec-kit presets](https://github.com/github/spec-kit): lean skips pre-slice quality gates; full runs clarify, checklist, and optional LLM analyze before slicing.

| Mode | Pipeline | When to use |
|------|----------|-------------|
| **Lean** | Optional Step 0 explore → Step A read → Step B slice → Step C track | Greenfield or brownfield with clear PRD paths; single S/M task; quick experiments; operator already validated requirements |
| **Full** | Step 0 (if brownfield) → Step A.5 clarify → Step A.6 checklist → Step B slice → optional Step C.5 analyze → Step C track | L/XL epics; ambiguous or conflicting requirements; security/compliance surface; parallel wave planning; production-grade decomposition |

**Lean** mirrors spec-kit's lean preset (Specify → Plan → Tasks): move from sources to packets with minimal upstream gates. **Full** mirrors the standard spec-kit path (adds Clarify, Checklist, and Analyze before implementation) — use skill Steps A.5/A.6/C.5 or external [Path 4 spec-kit](../../docs/adoption/upstream-execution-workflow.md#path-4--spec-kit-optional-upstream) upstream, then convert artifacts into spine packets.

Default to **lean** when the operator does not specify a mode and signals are weak. Switch to **full** when any row in the full-mode table applies.

### Step 0: Explore (optional — brownfield / large epics)

Run **before** Step A when decomposition needs codebase discovery. Authoring-only — `spine tasks validate` does **not** require explore artifacts.

**When to run:**

| Signal | Why explore helps |
|--------|-------------------|
| Brownfield repo | Unfamiliar modules; map touch points before File Scope |
| L/XL epic | Must split anyway; findings drive disjoint scopes per wave |
| File Scope uncertainty | PRD lacks concrete paths; investigate before slicing |
| Parallel wave planning | Need non-overlapping scopes for lane affinity |
| Post-refactor on `main` | Re-explore; mark prior findings `Status: superseded` |

**When to skip:**

- Greenfield with clear PRD and known paths
- Single S/M task with concrete `## File Scope` already
- Migrating existing Taskplane packets unchanged

**Constraints (read-only):**

- No commits; no file edits outside read targets
- Output path: `{tasksRoot}/_explore/{slug}/findings.md` (git-tracked by default)
- Findings inform `## File Scope` in downstream packets (Step B) — not batch engine input

**Workflow:**

1. Read-only investigation — search code, read docs, trace dependencies.
2. Write `{tasksRoot}/_explore/{slug}/findings.md` using [references/explore-template.md](references/explore-template.md) (v1.3 §6.3 schema: Summary, Codebase areas, Risks, Suggested file scopes, Open questions).
3. Link the slug in `{tasksRoot}/CONTEXT.md` — explore table row or `Explore complete: {slug}` with date and path.
4. Use **Suggested file scopes** from findings when slicing tasks in Step B.

See [docs/adoption/upstream-execution-workflow.md](../../docs/adoption/upstream-execution-workflow.md) for optional zero-pi upstream composition (pi-spine does not invoke zero-pi).

### Step A: Read sources

1. PRD / brief / epic doc (user-provided path)
2. `{tasksRoot}/CONTEXT.md` — current phase, **Next Task ID**, execution policy
3. Existing `{tasksRoot}/dependencies.json` and open task folders (avoid duplicate work)

### Step A.5: Clarify (optional — ambiguity pass before slice)

Run **after** Step A when using **full** authoring mode or when the PRD/brief needs ambiguity resolution before decomposition. Authoring-only — `spine tasks validate` does **not** require clarify artifacts.

External equivalent: [spec-kit `/speckit.clarify`](https://github.com/github/spec-kit) — see [Path 4](../../docs/adoption/upstream-execution-workflow.md#path-4--spec-kit-optional-upstream).

**When to run:**

| Signal | Why clarify helps |
|--------|-------------------|
| Ambiguous PRD / brief | Scope, acceptance criteria, or deps unclear before slicing |
| L/XL epic | Must split anyway; resolved decisions drive wave boundaries |
| Conflicting requirements | Multiple sources or stakeholders need reconciliation |
| Post-explore open questions | Step 0 findings left decomposition blockers |
| Full authoring pipeline | Operator wants clarify → checklist → slice before packets |

**When to skip:**

- **Lean** mode with unambiguous PRD and concrete paths
- Single S/M task with no open requirements questions
- Migrating existing Taskplane packets unchanged
- Prior `{tasksRoot}/_authoring/{slug}/clarify.md` still `Status: complete`

**Constraints (read-only on sources):**

- No commits; no file edits outside read targets and the clarify artifact
- Output path: `{tasksRoot}/_authoring/{slug}/clarify.md` (git-tracked by default)
- Clarify informs Step B slicing — not batch engine input

**Workflow:**

1. Read-only review — PRD/brief, explore findings (if any), CONTEXT.md.
2. Write `{tasksRoot}/_authoring/{slug}/clarify.md` using [references/clarify-template.md](references/clarify-template.md) (Summary, Open questions, Assumptions, Resolved decisions, Blockers for decomposition).
3. Link the slug in `{tasksRoot}/CONTEXT.md` — clarify table row or `Clarify complete: {slug}` with date and path.
4. Use **Resolved decisions** and resolved **Open questions** when slicing tasks in Step B.

### Step A.6 — Requirements checklist (optional)

Run **after Step A.5 — Clarify** and **before Step B — Slice**. Authoring-only — `spine tasks validate` does **not** require checklist artifacts.

**Purpose:** Validate requirement quality ("unit tests for requirements") before decomposition — inspired by spec-kit `/speckit.checklist`. Checks whether the PRD/brief is complete, measurable, and slice-ready; does **not** verify implementation.

**Output path:** `{tasksRoot}/_authoring/{slug}/checklist.md` using [references/requirements-checklist-template.md](references/requirements-checklist-template.md).

**When to run:**

| Signal | Why checklist helps |
|--------|---------------------|
| After clarify with open assumptions | Surfaces requirement gaps before slicing |
| L/XL epic or multi-task decomposition | Catches missing NFRs and edge cases early |
| Security- or compliance-touching work | Forces explicit auth/data handling in requirements |
| Vague acceptance language | Converts ambiguity into measurable criteria |
| Parallel wave planning | Ensures disjoint scopes are justified by clear requirements |

**When to skip:**

- Single S/M task with concrete File Scope and measurable acceptance criteria
- Greenfield with a short, unambiguous brief and no security surface
- Migrating existing spine packets unchanged
- Requirements already validated; no open items in `clarify.md`

**Workflow:**

1. Read PRD/brief, `clarify.md` (if present), and project standards referenced in the brief.
2. Write `{tasksRoot}/_authoring/{slug}/checklist.md` — cover acceptance criteria quality, security, edge cases, testability, and non-functional requirements (see template).
3. Resolve or explicitly defer `[Gap]` items before Step B; do **not** duplicate Step 0 explore `findings.md` (explore maps codebase; checklist validates requirements).
4. Link the slug in `{tasksRoot}/CONTEXT.md` when checklist informs decomposition.

**Authoring order:** clarify → checklist → slice (Step A.5 → A.6 → B).

### Step B: Slice into spine tasks

| Rule | Guidance |
|------|----------|
| **Size** | Target **M** (2–4 h). **L** → split when possible. **XL** → **must** split into multiple S/M tasks with dependencies. |
| **Steps** | Max **4** implementation steps per task (exclude Testing & Verification / Documentation & Delivery). More steps → split. |
| **Step numbering** | Number steps sequentially starting at 0 with **no duplicates** (`### Step N:`). `spine tasks validate` rejects duplicate step numbers (see issue #148 / SP-435). |
| **Two-deliverable test** | If your Steps can be grouped into two clusters with no data dependency between them, split into separate tasks even if the step count is ≤4. The #1 sizing mistake is bundling two independent deliverables in one M task. |
| **Parallel waves** | Prefer **≤4** M-sized tasks per ready-set. Configure `waves.maxTasks` and `waves.mode: "split"` so the planner owns capacity mini-waves; 8-task mega-waves stall pi workers (see Phase 15 / SP-086–088). |
| **False deps** | Edge only for **real data deps** (B needs A's output on disk). Preference-order, "nice to finish first", or capacity-only edges are **not** deps — they force size-1 waves and empty parallel lanes. Ordering preference goes in the `dependencies.json` `prefer` soft-edge section (never blocks; see [Dependencies Format](#dependencies-format)), never in `tasks`. Independent deliverables → same ready-set + disjoint File Scope; planner `split` handles capacity. |
| **Scope** | One deliverable per task; disjoint **File Scope** when tasks can run in parallel. |
| **IDs** | Use `Next Task ID` from CONTEXT.md; increment after each new task. Greenfield spine projects typically use `SP-###`; Taskplane migrants may keep `TP-###`. |
| **Waves** | Order via `## Dependencies` and `{tasksRoot}/dependencies.json`. |
| **Type** | Pick `execute` / matrix / `llm` per [Step 2a](#step-2a-choose-task-type) before writing steps. Deterministic work never needs an LLM worker. |
| **Review** | Score complexity (below). Level 1 is the code default; Level 0 for execute and docs-only; Level 2 only for security, data-model, or hot shared modules. |

#### Capacity splitting anti-patterns

An oversized topological ready-set is a **planner capacity concern**, not evidence of missing dependency edges. `spine tasks analyze` compares ready-set size with `waves.maxTasks` and explains whether `waves.mode` will split, warn, or fail. Let the engine/planner own mini-wave splitting.

| Anti-pattern | Required path |
|--------------|---------------|
| Inventing fake dependencies to force smaller waves | Remove capacity-only edges. Keep true peers independent and configure `waves.maxTasks` with `waves.mode: "split"`; the planner creates ordered mini-waves without changing the dependency graph. |
| Hand-picking task ID lists as the default mini-wave automation | Use the configured planner `split` path for normal runs. Manual ID picking is a **last resort** only when the required subset cannot be expressed by readiness and capacity config; document that exception explicitly. |

Split evidence (Phase 55: five composite tasks, each split into exactly two children) lives in [references/authoring-evidence.md](references/authoring-evidence.md#two-deliverable-split-phase-55).

### Step C.5: Analyze (optional — LLM structural review after slice)

Run **after** Step B and **before** Step C when using **full** authoring mode and the operator wants an LLM-authored structural review of drafted packets. Authoring-only — `spine tasks validate` does **not** require analyze artifacts.

External equivalent: [spec-kit `/speckit.analyze`](https://github.com/github/spec-kit) — cross-artifact consistency check before implementation.

**Purpose:** Read-only review of drafted PROMPT/STATUS packets and dependency graph — wave sizing, scope overlap, missing deps, explore/authoring refs. Complements deterministic **`spine tasks analyze`** (CLI structural checks after decomposition).

**Output path:** `{tasksRoot}/_authoring/{slug}/analyze.md` — LLM-authored, read-only report (not batch engine input).

**When to run:**

| Signal | Why LLM analyze helps |
|--------|----------------------|
| Multi-task wave with ≥4 M-sized tasks | Catch scope overlap and wave stall risk before batch |
| First decomposition on a new epic slug | Sanity-check packet quality before operator approval |
| Full authoring pipeline | Close the loop after clarify → checklist → slice |
| Operator requests pre-batch review | Human gate before `spine batch start` |

**When to skip:**

- **Lean** mode or single S/M packet
- Operator will run only `spine tasks analyze pending` (deterministic CLI suffices)
- Packets already reviewed in a prior batch iteration

**Workflow:**

1. Read drafted task folders, `dependencies.json`, and any `_authoring/{slug}/clarify.md` or `checklist.md`.
2. Write `{tasksRoot}/_authoring/{slug}/analyze.md` — structural findings, wave recommendations, blocking issues for operator (resolve before batch).
3. Fix packet issues identified in analyze.md before Step C tracking updates.
4. After Step C, run **`spine tasks analyze pending`** for deterministic structural checks (wave M-count, ready-set size vs `waves.maxTasks` / `waves.mode`, explore refs, PROMPT/JSON deps drift).

### Step C: Update tracking

After creating packets:

1. **`{tasksRoot}/CONTEXT.md`** — increment `Next Task ID`; add rows to the phase table for new tasks
2. **`{tasksRoot}/dependencies.json`** — add a `tasks` entry for each new task (machine-parseable; see [Dependencies Format](#dependencies-format))
3. Report launch commands: `spine tasks validate pending` (fix contract/PROMPT errors first), `spine tasks analyze pending` (structural checks — wave sizing, deps drift, explore refs), `spine plan pending`, then `spine batch start <id>`

**Example — serial when data deps are real** (handlers import schema; tests call handlers):

| Task | Mission | Deps |
|------|---------|------|
| `SP-010-api-schema` | Add request/response types + validation | None |
| `SP-011-api-handlers` | Implement routes using schema | SP-010 |
| `SP-012-api-tests` | Integration tests + docs | SP-011 |

`spine plan` correctly shows one lane per wave here — serial is required.

**Counter-example — parallel when deliverables are independent** (no shared output; disjoint File Scope):

| Task | Mission | Deps | File Scope |
|------|---------|------|------------|
| `SP-020-skill-dor` | Tighten skill DoR checklist | None | `skills/create-spine-tasks/SKILL.md` |
| `SP-021-runbook-note` | Add operator recovery note | None | `docs/adoption/operator-runbook.md` |

Same wave, no edges → `spine plan` should report **`2 lanes in parallel`**. If it collapses to `1 lane`, check overlapping scopes or accidental deps — do not "fix" with preference-order edges.

---

## Single-Task Creation Workflow

### Step 1: Determine location and next ID

1. Read `paths.tasksRoot` from `.spine/spine-config.json`
2. Read `{tasksRoot}/CONTEXT.md` → **Next Task ID** counter
3. Use that ID for the new folder; **increment the counter** in the same edit

If `CONTEXT.md` is missing (pre-init legacy repo), ask the user to run `spine init` or create `{tasksRoot}/CONTEXT.md` from [references/context-template.md](references/context-template.md).

### Step 2: Assess complexity and size

**You MUST score and assign review level before creating PROMPT.md.**

Quick reference (full rubric in [Complexity Assessment](#complexity-assessment)):

- Score each dimension 0–2: Blast radius, Pattern novelty, Security, Reversibility
- Sum → Level: 0–1→L0, 2–5→L1, 6–8→L2; **Security = 2 or Reversibility = 2 → L2** regardless of sum
- Size: S (<2h), M (2–4h), L (4–8h), XL (8h+ → must split)

**Code tasks default to Level 1** (plan + final review). Level 0 is for `Type: execute` tasks, docs-only tasks, and trivial config knobs. Level 2 adds a code review spawn per task — reserve it for security, data-model, or hot shared-module changes ([evidence](references/authoring-evidence.md#review-level-recalibration-token-cost-audit-oct-2026)).

### Step 2a: Choose task type

Every LLM worker turn costs tokens; a shell command does not. Decide the task type **before** writing steps:

| Work | Type | Why |
|------|------|-----|
| Deterministic script with a known command (generator, smoke run, evidence collection, deploy, mechanical validation) | `**Type:** execute` | Engine runs Contract `runCommand` in the lane worktree; no LLM worker, no turns spent waiting on output |
| Same command across N targets (regions, fixtures, models, files) | `**Type:** execute` + `## Matrix` | One packet fans out into rows; `matrixMaxParallel` throttles; failed rows retry alone (`spine batch retry 'SP-X[rowId]'`) |
| Design, refactor, judgment across files, writing tests | `**Type:** llm` (default) | Needs reasoning and STATUS checkpointing |
| Script needs to be **written** and then **run** for a long time | Split: `llm` task authors the script → `execute` task (dep edge) runs it | The LLM never supervises a long-running command (the background-and-exit failure in [#276](https://github.com/beettlle/pi-spine/issues/276)) |

Execute-task rules:

- Set **Review Level 0** — nothing for a reviewer to judge. Until [#336](https://github.com/beettlle/pi-spine/issues/336) lands, Level ≥ 1 still spawns plan and final reviewers on execute tasks.
- Provide `runCommand` **and** a cheap `testCommand` proof (`test -f out/report.json`). Without `runCommand`, the engine runs `testCommand` as the job and again at contract verify — the expensive command runs twice.
- Required sections and a `### Step N: Testing & Verification` step are still validated; keep steps short (the engine does not execute them).
- Contract commands refuse `$`, backticks, `;`, `|`, `||`, and lone `&`; wrap complex logic in a script (`sh scripts/run-row.sh`).
- Syntax and row semantics: [operator-runbook §2.4–2.5](../../docs/adoption/operator-runbook.md#24-matrix-tasks-parametric-sub-lanes); template: [prompt-template.md](references/prompt-template.md#execute-task-variant).

### Step 3: Create task folder

```
{tasksRoot}/{PREFIX-###-slug}/
├── PROMPT.md
└── STATUS.md
```

Folder name must match the PROMPT heading ID (FR-TASK-01): `# Task: SP-042 — slug name`.

### Step 4: Create PROMPT.md

Use [references/prompt-template.md](references/prompt-template.md). Spine-specific requirements:

- **Environment** — include `npm run typecheck && SPINE_WORKER_STUB=1 npm test` when that is the project test command
- **Git Commit Convention** — `feat(SP-###): …` at step boundaries
- **Review ownership (FR-WORK-07)** — the batch engine runs plan, code (Level ≥ 2), and final reviews after the worker creates `.DONE`. Do **not** author per-step `spine_review_step` calls or review notes into steps; checkpoint markers (`**Plan-review checkpoint**`, `**Code review checkpoint**`) are engine hints, not worker tool calls
- **Testing step (required for all tasks)** — every packet MUST include `### Step N: Testing & Verification` inside `## Steps`, placed **before** `## Completion Criteria`. This applies to **docs-only Review Level 0 tasks** as well — omitting the step causes `prompt_parse_failed` at batch launch (SP-075). Docs-only tasks run **scoped** tests: `rg -l '<changed doc path or anchor>' tests/` and run only the hits (none → note "no tests reference this doc"); post-integrate `release:check` owns the full suite. Use `--test-reporter=dot` on `node --test` commands so passing tests do not flood the worker context. **Code tasks:** Contract `testCommand` must prefix project lint/analyze (`npm run lint &&` for pi-spine).
- **Coverage gate** — when a **Size L** task changes application code (or the Contract sets `minLineCoverage`), add a coverage verification checkbox in the Testing step using `testing.testWithCoverage` (≥77% line coverage policy). S/M tasks rely on post-integrate `release:check` for coverage.
- **Contract (required for new SP-\* tasks)** — add `## Contract` after `## File Scope` using [references/contract-template.md](references/contract-template.md). Include `testCommand` for code tasks; use `` `true` `` for docs-only S tasks. When `testCommand` is `` `true` `` (docs-only), **always** include `fileScopeMustChange` listing at least one documentation deliverable path — without it, workers can pass contract by creating only `.DONE` (SP-214 batch `20260612T204048`, SP-457 batch `20260703T022335`). When using `fileScopeMustNotChange`, follow parallel-only semantics and never ban `spine-tasks/**` (see contract template and [File Scope and parallel batches](#file-scope-and-parallel-batches)). Legacy `TP-*` packets may omit Contract when `contract.legacyTaskIdPrefixes` includes `TP-`.
- **Completion** — worker creates `{task-folder}/.DONE`; batch engine may auto-commit remaining work
- **Documentation Requirements ↔ File Scope ([#144](https://github.com/beettlle/pi-spine/issues/144))** — every path under **Must Update** in `## Documentation Requirements` **must** also appear in `## File Scope`. Advisory docs belong in **Check If Affected**, not Must Update. Example: if Must Update lists `docs/adoption/operator-runbook.md`, add that path to File Scope alongside code paths — otherwise workers must choose between scope and documentation obligations (SP-435, SP-451).

### Step 5: Create STATUS.md

Use the STATUS template in [references/prompt-template.md](references/prompt-template.md). Match PROMPT step structure; omit if the engine will auto-generate (prefer creating it).

### Step 6: Update dependencies (when needed)

If the task depends on others, update **both**:

- `## Dependencies` in PROMPT.md (orchestrator parses this)
- `{tasksRoot}/dependencies.json` (canonical graph for `spine plan`)

### Step 7: Report launch command

```bash
spine tasks validate pending
spine tasks analyze pending
spine plan pending
spine preflight
SPINE_WORKER_STUB=1 spine batch start SP-042   # stub / CI
# SPINE_WORKER_STUB=0 spine batch start SP-042 # real pi workers
```

In pi: `/spine-plan pending` then `/spine SP-042` (single-task) or `spine batch start pending` for a wave.

---

## Complexity Assessment

### Review Levels

| Level | Label | Engine reviews after `.DONE` (real pi) | Use for |
|-------|-------|----------------------------------------|---------|
| 0 | None | None | `Type: execute`, docs-only, trivial config |
| 1 | Plan Only | Plan + final | **Default for code tasks** |
| 2 | Plan + Code | Plan + code + final | Security, data-model / migration, hot shared modules (`engine*.mjs`, `parse-prompt.mjs`, reconcile, worktree) |
| 3 | Full | Same as Level 2 (`isReviewTypeRequired` treats 3 like 2) | Do not assign — no extra review type exists |

**Environment compatibility ([#150](https://github.com/beettlle/pi-spine/issues/150)):** Review Level **2+** requires cross-model reviewer support in the execution environment. If running `SPINE_WORKER_STUB=1`, reviews are simulated — do not assign Level 2+ for tasks that need real cross-model review unless the operator has verified environment capability (preflight / batch config). Level 2+ in an unsupported environment can stall or kill lanes (e.g. SP-190 review spawn failure).

**Review ownership (FR-WORK-07):** The batch engine — not the worker — runs reviews. Plan and final reviews run at Level ≥ 1; code reviews at Level ≥ 2; every review executes in the batch engine **after the worker creates `.DONE`**. Workers do not call `spine_review_step` (in-worker calls are skipped in real-pi batches). Final verdicts: `PASS`, `REVISE`, or `REPLAN` (scope wrong — operator edits PROMPT then retries). See [PRD v1.3](../docs/PRD-v1.3-upstream-execution-bridge.md) FR-UXB-04.

### Scoring (0–2 per dimension)

| Dimension | 0 (Low) | 1 (Medium) | 2 (High) |
|-----------|---------|------------|----------|
| **Blast radius** | Single file | Single module | Multiple modules/services |
| **Pattern novelty** | Existing patterns | Adapting patterns | New patterns |
| **Security** | No auth/data | Touches auth | Modifies auth/encryption |
| **Reversibility** | Easy revert | Needs migration | Data model change |

Score 0–1 → Level 0 · 2–5 → Level 1 · 6–8 → Level 2 · Security = 2 or Reversibility = 2 → Level 2. `Type: execute` → Level 0 regardless of score.

### Per-step override and checkpoint markers

Individual steps can override the task-level review:

```markdown
### Step 3: Add RBAC middleware
> **Review override: code review** — This step touches authorization.
```

**Checkpoint markers** (`**Plan-review checkpoint**`, `**Code review checkpoint**`) consolidate reviews on single-deliverable tasks. Default is per-step reviews when steps are independent.

---

## Task Sizing

| Size | Duration | Action |
|------|----------|--------|
| **S** | < 2 hours | Create as-is |
| **M** | 2–4 hours | Ideal — create as-is |
| **L** | 4–8 hours | Split if possible |
| **XL** | 8+ hours | **Must split** — never ship a single PROMPT with Size XL (validator rejects) |
| **L** | 4–8 hours | **Prefer split** into 2–3 M tasks; if kept, set Size L and expect longer stall budget (SP-088) |

**Rule of thumb:** More than **4** implementation steps → split. More than **8** file-scope paths → narrow or split. Prefer waves of ≤4 M tasks; 8-task waves stalled pi workers ([evidence](references/authoring-evidence.md#mega-wave-stalls-phase-13--phase-15)).

---

## Tiered Context Loading

| Tier | What | Loaded by |
|------|------|-----------|
| **1** | PROMPT.md + STATUS.md | Always |
| **2** | `{tasksRoot}/CONTEXT.md` | When listed in "Context to Read First" |
| **3** | Specific reference docs | Only what the task needs |
| **4** | Cursor rules (when `.cursor/rules/` exists) | **Workers:** auto-selected per task via profile `worker.*`, PROMPT File Scope globs, `config.standards` append (FR-WORK-05). **Reviewers:** separate `profile.reviewer.*` selection with review-type scope — plan uses File Scope; code uses git diff paths with File Scope fallback on empty diff or git error; final uses baseline diff paths with File Scope fallback; 16 KiB cap, no `referenceDocs` (FR-REV-08) |

Populate "Context to Read First" from `referenceDocs` in spine config. Never list docs in `neverLoad`.

**Parent split (successor tasks — [#146](https://github.com/beettlle/pi-spine/issues/146)):** When this task is a child of a superseded parent (e.g. SP-419 split into SP-466 + SP-467), add a line in **Context to Read First**:

```markdown
- `Parent split: SP-### — [what was split out]`
```

Example: SP-466 lists `Parent split: SP-419 — API schema types` so reviewers can trace decomposition history.

When authoring tasks for Cursor-based repos, **File Scope drives glob-matched worker rules** — include concrete paths (e.g. `src/**/*.mjs`, not only `src/`) so language packs activate. The same File Scope applies to **plan review** rule matching; code reviews match globs against changed diff paths instead. Preview worker selection with `spine rules select --task <id>`; preview reviewer selection with `spine rules select --role reviewer --review-type plan|code|final --task <id>`. See [docs/design/cursor-rules-discovery.md](../../docs/design/cursor-rules-discovery.md).

---

## STATUS.md Hydration

STATUS.md is the worker's memory between iterations. Match PROMPT.md granularity — outcome-level checkboxes, not line-by-line implementation scripts.

Use `⚠️ Hydrate` when items depend on runtime discovery:

```markdown
### Step 2: Handle migration
**Status:** ⬜ Not Started
> ⚠️ Hydrate: Expand based on schema gaps identified in Step 1

- [ ] Implement v1→v2 compatibility (details depend on Step 1 findings)
```

**Workers MUST NOT add, remove, or renumber steps at runtime.** Hydration expands checkboxes within existing steps only.

---

## Dependencies Format

The planner **machine-parses** dependencies — use exact patterns:

```markdown
## Dependencies

- **None**

- **Task:** SP-010 (schema types must exist)
- **External:** Docker compose stack running on port 8080
```

Also add to `{tasksRoot}/dependencies.json` (v1 schema):

```json
{
  "version": 1,
  "tasks": {
    "SP-011": ["SP-010"]
  }
}
```

Keys are **bare task IDs** like `SP-011` — not folder slugs. `checkDependenciesJson` enforces `version: 1`, a `tasks` object keyed by IDs matching `TASK_ID_RE` (`SP-###`), each listing the IDs that task depends on. Use `[]` for no dependencies and give every task folder a key. Note: `spine deps --json` prints an edges report — it is not the file format.

### Soft edges — `prefer` (#470)

Hard edges say "cannot start before"; soft edges say "prefers to land after" without blocking. Declare ordering preference in an optional top-level `prefer` object in `dependencies.json` (same shape as `tasks`) — never in `tasks`:

```json
{
  "version": 1,
  "tasks": {
    "SP-042": [],
    "SP-043": []
  },
  "prefer": {
    "SP-043": ["SP-042"]
  }
}
```

`prefer["SP-043"] = ["SP-042"]` reads "SP-043 prefers to land **after** SP-042". Semantics:

- **Soft edges never block.** The planner uses surviving edges for tie-breaks, lane order, and wave deferral (`spine plan` reports them under `plan.softEdges` when `waves.honorSoftEdges` is not `"off"`); conflicting or cyclic preferences are **dropped with a reason** — `not_selected`, `self`, `hard_edge_conflict`, `cycle` — never a planning failure.
- **Preference-order belongs in `prefer`, not `tasks`.** A hard edge for "nice to finish first" is the False-deps anti-pattern (Step B): it forces size-1 waves and empty parallel lanes. `prefer` expresses the same intent while preserving parallelism.
- Preflight validates **shape only**: unknown task folders and self edges are advisory warnings, not errors.

**Blocked Until Closed (external gates, #469):** when the true blocker is an **external tracker issue — not a spine task** — do not invent a hard edge to a task that does not exist. Add the optional header field instead:

```markdown
**Blocked Until Closed:** #469, jira:456
```

Refs are comma-separated: bare `#N` resolves against the configured `integrations.issues.provider`; `provider:N` names the tracker explicitly (provider is lowercase kebab-case). Malformed refs fail `spine tasks validate` (`expected #N or provider:N`). For stages with **no tracker signal at all** (device runs, hardware QA), use operator holds instead: `spine tasks hold <ID> --reason "…"` / `spine tasks release <ID>` (persisted in gitignored `.spine/task-holds.json`).

---

## File Scope and parallel batches

`## File Scope` drives lane affinity. Overlapping scope → same lane (serial). Disjoint scope → parallel lanes.

When decomposing a PRD, assign non-overlapping file scopes to tasks that should run in parallel.

**Shared docs / hot files collapse lanes:** Shared `CONTEXT.md`, `README.md`, area docs, or hot modules (e.g. `bin/spine.mjs`, `src/batch/engine.mjs`) in multiple same-wave File Scopes pack those tasks onto one virtual lane. Keep shared-doc edits **serial** (dependency edge or separate wave) or **out of** parallel mates' scopes — do not list the same shared path on two intended-parallel tasks.

**`fileScopeMustNotChange` (parallel lanes only):** When a packet includes `fileScopeMustNotChange` in `## Contract`, use it only to guard **product paths that concurrent tasks on different lanes** must not edit in the same wave — not to isolate paths touched by **prior serialized tasks** on the same lane. When `spine plan` reports `File scope overlaps (tasks serialized to the same lane)`, those tasks run sequentially on one lane; use disjoint `fileScopeMustChange` paths instead of relying on must-not-change. Full semantics and examples: [references/contract-template.md](references/contract-template.md#filescopemustnotchange-semantics).

**Never ban `spine-tasks/**`:** Do **not** list `spine-tasks/**` or the **current task folder** in `fileScopeMustNotChange`. Workers must update `STATUS.md`, create `.DONE`, and may write `.reviews/` — banning those paths causes `contract.verified` failures even when implementation is correct.

**Worker rules:** File Scope also drives **glob-matched Cursor rules** injected into batch workers (FR-WORK-05). Tasks touching `**/*.{js,mjs}` activate JS standards; Swift/Python tasks need scope paths that match those rule globs. Keep scope precise — wide scope pulls more rules and increases prompt byte usage.

**Reviewer rules (FR-REV-08):** Plan reviews use the same File Scope for glob matching; code reviews use changed paths from `git diff`, falling back to the File Scope when the diff is empty or git fails (#357). Final reviews use baseline diff paths when available, else the File Scope — code and final reviews never run with an empty scope when the packet has a File Scope. Worker-only packs (`taskplane-worker-cursor.mdc`) are excluded from reviewer context by default.

**Documentation paths in File Scope ([#144](https://github.com/beettlle/pi-spine/issues/144)):** Every path under **Must Update** in `## Documentation Requirements` **must** also appear in `## File Scope`. If a doc is advisory only, move it to **Check If Affected** — do not require workers to edit paths outside File Scope. Mismatches (e.g. SP-435, SP-451) caused out-of-scope edits and merge dirty-file failures.

**Advisory File Scope (`lanes.fileScopeMode` [#399](https://github.com/beettlle/pi-spine/issues/399)):** `.spine/spine-config.json` selects `strict` (default) or `advisory`; any other value fails closed. Use **strict** (the default) for tasks with concrete, enumerable scopes — File Scope is a hard allowlist and out-of-scope edits fail closed. Use **advisory** when a repo opts in because scope cannot be fully known upfront (exploratory refactors, Mission-driven work): `## File Scope` is then a **coarse starting map** — a partial, coarse, or empty list is acceptable, and workers may edit any non-excluded file the Mission and Acceptance Criteria require. Even in advisory, `fileScopeMustNotChange` deny-lists and Contract gates still bind — for **code tasks in advisory repos treat `fileScopeMustNotChange` as the enforced boundary** (precise product paths, never `spine-tasks/**`), and workers log out-of-scope edits in STATUS **Discoveries**.

**Advisory salvage rule:** an empty File Scope in advisory mode never auto-commits lane WIP on stall — salvage refuses with `advisory_scope_unbounded` (recommended action `review_unbounded_wip`) instead of staging whatever is dirty. List the intended paths even in advisory, or expect manual review of unbounded WIP. Worker usage sidecars (`worker-usage.json`) are excluded from dirty-path detection and salvage commits in both modes, so advisory tasks never auto-commit or misreport sidecar writes ([#394](https://github.com/beettlle/pi-spine/issues/394)).

---

## Docs-only contract pattern (FR-STA-12)

Use when the task delivers **documentation only** — no application code changes. Pair with Review Level 0 and Size S when appropriate.

### Required fields

| Field | Value |
|-------|-------|
| `testCommand` | `` `true` `` |
| `fileScopeMustChange` | At least one documentation deliverable path (same paths in `## File Scope`) |

Without `fileScopeMustChange`, workers can pass contract by creating only `.DONE` (SP-214 batch `20260612T204048`, SP-457 batch `20260703T022335`).

### Recommended scope guard ([#142](https://github.com/beettlle/pi-spine/issues/142))

Add `fileScopeMustNotChange` on product-code directories so accidental edits fail contract verify before merge:

```markdown
| fileScopeMustNotChange | `src/**`, `bin/**` |
```

Never ban `spine-tasks/**` — workers must update `STATUS.md` and create `.DONE`. Full example: [references/contract-template.md](references/contract-template.md#docs-only-with-scope-guard-recommended).

### Docs-only vs scoped `node --test`

| Use docs-only (`testCommand: true`) | Use scoped `node --test` instead |
|-------------------------------------|----------------------------------|
| Skill, runbook, or README edits only | Any `src/**`, `bin/**`, or test file change |
| Review Level 0, Size S, no code deliverable | Size S/M patch with an existing targeted test |
| Contract proof is doc mtime, not test output | Contract must prove code behavior |

Docs-only tasks still include `### Step N: Testing & Verification` — run the tests that reference the changed docs (`rg -l '<doc path>' tests/`), not the full suite; post-integrate `release:check` covers the rest. Contract `` `true` `` only means final verify does not re-run tests. See [contract-template decision table](references/contract-template.md#docs-only-vs-scoped-node---test).

---

## Cost-aware authoring

Packet shape decides most of a batch's token spend. Each choice below removes LLM turns or reviewer spawns without weakening the merge gate (post-integrate `release:check` still runs the full suite and coverage on `main`).

| Lever | Cheaper choice | Cost avoided |
|-------|----------------|--------------|
| Task type | `Type: execute` (+ `## Matrix`) for deterministic commands ([Step 2a](#step-2a-choose-task-type)) | Entire LLM worker session; worker turns spent waiting on long command output |
| Review Level | 1 for code, 0 for execute/docs ([Review Levels](#review-levels)) | Code-review spawn per task (Level 2); plan + final spawns (Level 0) |
| Testing step | Scoped `node --test --test-reporter=dot <files>`; docs-only runs only `rg -l` hits | Full-suite runs per task; passing-test output in worker context |
| File Scope | Concrete paths, not directories | Glob-matched rule packs injected on every worker turn |
| Context to Read First | Only docs the task needs | Re-reading large docs each iteration |
| Size | S/M with ≤4 steps | Iteration count; stall retries |

**Measure before and after:** `spine metrics show --batch <id>` (or `--last 5`, `--json`) reports outcome, duration, and attempts per task. Token and cost columns stay empty until [#338](https://github.com/beettlle/pi-spine/issues/338) populates them — compare duration and retry counts until then. Background data: [references/authoring-evidence.md](references/authoring-evidence.md).

---

## Thin packets (issue narrative vs packet Contract) — #385 / #382

**Dual-layer seam:** the issue tracker (GitHub provider by default) holds goals and discussion (human/intake SoR). Packets under `paths.tasksRoot` hold Contract, File Scope, Steps, Do NOT, and STATUS (agent/engine SoR). Do **not** paste full issue threads into worker context.

| Layer | Keep here | Do not dump here |
|-------|-----------|------------------|
| Issue tracker entry (GitHub by default) | Narrative, ACs discussion, comments, board labels | Machine Contract / File Scope as the only source of truth |
| Packet `## Mission` | One short paragraph + `Closes #N` / `Partial #N` pointing at the issue | Multi-page issue body or all comment history |
| Packet Contract / File Scope / Steps / Do NOT | Complete, local, authoritative for the batch | “See issue for File Scope” without listing paths |
| Context to Read First | Few high-signal paths the worker needs | Unbounded “read all comments on #N” or pasted mega-dumps |

**Good Mission example:**

```markdown
## Mission

Closes #384 — Scaffold SP-* packets from an issue-tracker issue via `spine tasks from-issue`. Keep Contract stubs incomplete until the operator fills File Scope.
```

**Fat-context anti-pattern:** Pasting the entire issue body plus comment thread into Context to Read First or Mission. Prefer the `#N` link and a one-line pointer; use `neverLoad` for docs that must stay out of worker context.

**Advisory validate (deferred):** A warn-only `spine tasks validate` heuristic for mega Context dumps is **deferred** — hard to distinguish legitimate multi-doc Context from dumps without false positives, and hard-fail on any issue link is explicitly out of scope for #385. Authors rely on this DoR item until a later advisory lands.

## Hydrate from a tracker issue — `spine tasks from-issue` (#384 / #382)

Thin CLI path from an open issue-tracker issue (GitHub provider by default) to a stub packet. Fetches the issue title via `gh issue view --json`, scaffolds `{tasksRoot}/SP-###-<slug>/`, and stops before inventing Contract content:

```bash
spine tasks from-issue 384                  # Mission "Closes #384" (default)
spine tasks from-issue 384 --partial        # one of several tasks for the issue
spine tasks from-issue 384 --id SP-890 --slug hydrate-issue
spine tasks from-issue 384 --next-id SP-891 # explicit CONTEXT.md counter update
```

| Concern | Behavior |
|---------|----------|
| Task ID | `--id SP-###`, else **Next Task ID** read from `{tasksRoot}/CONTEXT.md` (read-only); fails loud when neither is available |
| Mission | First line `Closes #N — <title>` / `Partial #N` ([#147](https://github.com/beettlle/pi-spine/issues/147)); thin pointer to the issue, never the pasted body (#385) |
| Contract / File Scope / Steps | Required stubs with `TODO(operator)` markers; the Contract table ships **empty** so `spine tasks validate <id>` fails until the operator fills it |
| `dependencies.json` | Never written — add real `tasks` entries only, with confirmation |
| CONTEXT.md | Unchanged unless `--next-id SP-###` is passed explicitly |
| Exit codes | 0 scaffolded · 1 gh fetch / validation / existing-folder · 2 config or tasksRoot |

**Validate-after-fill loop (required):** the operator fills Contract / File Scope / Steps, then `spine tasks validate <id>` must pass before `spine tasks analyze`, `spine plan`, or `spine batch start`. Never start a batch from a scaffold with empty Contract rows — the packet fails validation by design until the fill-in is done.

**When to use which path:** `from-issue` is single-issue intake (one packet from one issue, operator completes the Contract). Use the full PRD decomposition workflow (Step A → Step C) when slicing an epic into many packets — the scaffold does not split work or infer File Scope.

---

## Unsupported (spine v1)

Do **not** generate Taskplane polyrepo **`#### Segment: <repoId>`** markers — pi-spine is monorepo-only (PRD §13.2). Split multi-repo work into separate tasks with dependencies instead.

## Do NOT (worker scope — include in every PROMPT)

Workers must **not** modify paths maintained by other processes ([#149](https://github.com/beettlle/pi-spine/issues/149)):

- `.spine/` — spine engine config, runtime, rules manifest
- `AGENTS.md`, `CLAUDE.md` — GitNexus / agent harness indexes
- `.gitnexus/` — code intelligence index

Include these in every packet's `## Do NOT` section. Workers editing these paths cause merge dirty-file failures (e.g. batch `20260703T051629`).

---

## Checklist (Definition of Ready)

Before reporting launch commands:

- [ ] Authoring mode chosen (lean default; full when ambiguity, L/XL epic, or security surface)
- [ ] `Next Task ID` read from CONTEXT.md and incremented
- [ ] Folder at `{tasksRoot}/{PREFIX-###-slug}/`
- [ ] Complexity scored; review level assigned (0–2; Level 1 for code unless security/data-model/hot module)
- [ ] Task type chosen ([Step 2a](#step-2a-choose-task-type)): deterministic commands are `Type: execute` (+ `## Matrix` for N targets), not LLM steps
- [ ] `Type: execute` tasks: Review Level 0, `runCommand` set, cheap `testCommand` proof (no double run of the job)
- [ ] No LLM step waits on a long-running command — split authoring (`llm`) from running (`execute`) ([#276](https://github.com/beettlle/pi-spine/issues/276))
- [ ] Size S/M/L — split if XL
- [ ] PROMPT.md from template: Mission, Dependencies, Context, File Scope, Contract (SP-\*), Steps, Do NOT, Git Commit Convention, Amendments
- [ ] Mission uses `Closes #N` or `Partial #N` on first line when tracking issue-tracker issues (GitHub by default) ([#147](https://github.com/beettlle/pi-spine/issues/147))
- [ ] Thin packet: short Mission + `#N` pointer; Contract/File Scope/Steps/Do NOT complete locally — no pasted issue-thread mega-dumps in Context ([#385](https://github.com/beettlle/pi-spine/issues/385) / [Thin packets](#thin-packets-issue-narrative-vs-packet-contract--385--382))
- [ ] Issue intake via `spine tasks from-issue`: Contract / File Scope / Steps filled and `spine tasks validate <id>` passing before plan/batch ([#384](https://github.com/beettlle/pi-spine/issues/384) / [Hydrate](#hydrate-from-a-tracker-issue--spine-tasks-from-issue-384--382))
- [ ] Split-successor tasks include `Parent split: SP-###` in Context to Read First ([#146](https://github.com/beettlle/pi-spine/issues/146))
- [ ] `## Do NOT` bans `.spine/`, `AGENTS.md`, `CLAUDE.md`, `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149)); list any other adjacent engine-owned path a worker could plausibly touch (e.g. `templates/agents/**` when editing sibling docs)
- [ ] Packet clarity — Mission names **one deliverable** (two independent deliverable clusters → split into two packets)
- [ ] Packet clarity — every STATUS checkbox maps to **one verifiable outcome** (a checkbox is not a procedure list; outcomes are checkable from disk state or command exit)
- [ ] Packet clarity — `## Completion Criteria` items are checkable from disk and test output (no "looks right", "is consistent" without a named check)
- [ ] Packet clarity — Contract lists `testCommand` plus `fileScopeMustChange` deliverable paths (and `fileScopeMustNotChange` for adjacent engine paths)
- [ ] Packet clarity — `## File Scope` is disjoint for wave mates (serial fallback documented when overlap is intentional)
- [ ] Packet clarity — no per-step `spine_review_step` calls or review notes; the engine reviews after `.DONE` (FR-WORK-07)
- [ ] Level 2+ only when operator environment supports cross-model review ([#150](https://github.com/beettlle/pi-spine/issues/150))
- [ ] If `testCommand` is `` `true` ``, `fileScopeMustChange` MUST list at least one deliverable path
- [ ] Every **Must Update** doc path also appears in `## File Scope` ([#144](https://github.com/beettlle/pi-spine/issues/144))
- [ ] Docs-only tasks: consider `fileScopeMustNotChange` on `src/**`, `bin/**` ([#142](https://github.com/beettlle/pi-spine/issues/142)); see [Docs-only contract pattern](#docs-only-contract-pattern-fr-sta-12)
- [ ] S/M patch Contract uses scoped `node --test` — not `npm test` or `npm test -- path` ([#141](https://github.com/beettlle/pi-spine/issues/141), SP-522)
- [ ] Code tasks (File Scope touches `src/**`, `bin/**`, `tests/**`, or `scripts/**`): Contract `testCommand` prefixes project lint/analyze (`npm run lint &&` for pi-spine)
- [ ] Shared-module behavior change: `rg` old strings in `tests/`; all hit files in `testCommand` or documented for post-integrate `release:check` ([post-integrate-regression-gate.md](../spine-release-operator/references/post-integrate-regression-gate.md))
- [ ] Ready-set capacity is configured via `waves.maxTasks` / `waves.mode`; `spine tasks analyze` findings are resolved without fake deps or routine manual ID picking ([#402](https://github.com/beettlle/pi-spine/issues/402))
- [ ] When parallelism is intended: `spine plan` shows `N lanes in parallel` for that wave — or document why overlapping scopes / real deps forced serial collapse ([#193](https://github.com/beettlle/pi-spine/issues/193))
- [ ] No false deps: edges only for real data dependencies; preference-order or capacity-only edges that force size-1 waves are rejected ([#193](https://github.com/beettlle/pi-spine/issues/193))
- [ ] `### Step N: Testing & Verification` present inside `## Steps` before `## Completion Criteria` (required even for docs-only Review Level 0)
- [ ] Testing step is scoped: `node --test --test-reporter=dot <files>` for code; `rg -l` hits only for docs-only — no full-suite run in S/M packets
- [ ] STATUS.md with matching steps (hydration markers where needed)
- [ ] `dependencies.json` updated when task has deps
- [ ] CONTEXT.md phase table updated for PRD decompositions
- [ ] Full mode: clarify/checklist/analyze artifacts complete or explicitly skipped with rationale
- [ ] Launch: `spine tasks validate pending` → `spine tasks analyze pending` → `spine plan pending` → `spine preflight` → `spine batch start <id>`

---

## Git Commit Convention

Workers commit at **step boundaries** with the task ID prefix:

- `feat(SP-042): complete Step 1 — init defaults`
- `fix(SP-042): handle missing config path`
- `hydrate: SP-042 expand Step 2 checkboxes`

Hydration commits (STATUS.md expansions) may happen mid-step for crash recovery.

---

## Key Principles

- **Self-contained PROMPT.md** — the worker has no memory of this conversation. Cross-model reviewers receive a **fresh spawn** (FR-REV-04) with only the review request, diff, and Contract — not `referenceDocs` or worker rules. Place acceptance criteria and spec references in PROMPT `## Mission`, `## Contract`, and step checkboxes.
- **Issue links in Mission ([#147](https://github.com/beettlle/pi-spine/issues/147))** — Use `Closes #N` when this task fully resolves the issue. Use `Partial #N` when this task is one of several addressing the issue. Place on the first line of `## Mission` (not `Closes: [#N]` or `GitHub: [#N]` variants).
- **Scoped `testCommand` for cross-model batches** — lane worktrees differ from dev checkouts; broad `flutter test` / `npm test` can fail in lanes even when targeted tests pass. See [cross-model authoring guidance](references/contract-template.md#cross-model-authoring-worker--reviewer) for the `testCommand` decision table.
- **Lint in code-task contracts** — prefix `testCommand` with project lint/analyze (`npm run lint &&` for pi-spine). Contract verify runs the authored command in-lane; without lint, ESLint failures surface only at operator post-integrate `release:check` (post-mortem v2.15.0 F-C). Docs-only (`testCommand: true`) stays exempt.
- **Scoped contract ≠ full regression** — changing shared modules (diagnosis, reconcile, parse-prompt) can break tests outside the task's scoped `testCommand`. Authors must `rg` old strings in `tests/` and include related test files in Contract, or rely on operator post-integrate `release:check` on `main` ([post-integrate-regression-gate.md](../spine-release-operator/references/post-integrate-regression-gate.md)).
- **S/M patch tasks: no coverage gate in Contract** — do not chain `npm run coverage:check` or bare `npm test` in `## Contract` `testCommand` on Size S/M tasks; integrate gate owns full coverage at merge. Use scoped `node --test path/to.test.mjs` (SP-521 / [#141](https://github.com/beettlle/pi-spine/issues/141)). `spine tasks validate` warns when violated.
- **Testing step required (never omit)** — every task packet needs `### Step N: Testing & Verification` inside `## Steps`, before `## Completion Criteria`. **Do not skip this for docs-only or Review Level 0 tasks** — the worker rejects packets without a Testing step. The step runs the Contract `testCommand` (scoped); for **Size L code deliverables**, also include `testing.testWithCoverage` and a **≥77% line coverage** checkbox (see prompt template). Docs-only and S/M tasks omit the coverage checkbox — post-integrate `release:check` runs the full suite and coverage once per wave.
- **Documentation in every task** — "Must Update" / "Check If Affected" prevent doc drift.
- **Concrete deliverables** — name files to create/modify; avoid shortcuttable vague steps.
- **False deps defeat parallelism** — edge only when B needs A's output; independent work gets disjoint File Scope and no edge. Never invent dependencies for capacity: planner `waves.mode: "split"` owns mini-waves, and manual ID picking is only a last resort. Verify intended parallel waves with `spine plan` (`N lanes in parallel`) before handoff ([#193](https://github.com/beettlle/pi-spine/issues/193), [#402](https://github.com/beettlle/pi-spine/issues/402)).
- **Local install** — skill ships with pi-spine; `pi install /path/to/pi-spine -l` loads `./skills`.

---

## References

- [references/prompt-template.md](references/prompt-template.md) — PROMPT.md and STATUS.md templates
- [references/contract-template.md](references/contract-template.md) — `## Contract` field guidance and examples (v2.0 §4)
- [references/explore-template.md](references/explore-template.md) — Step 0 `findings.md` schema (v1.3 §6.3)
- [references/clarify-template.md](references/clarify-template.md) — Step A.5 `clarify.md` schema (spec-kit `/speckit.clarify` equivalent)
- [references/requirements-checklist-template.md](references/requirements-checklist-template.md) — Step A.6 `checklist.md` schema (spec-kit `/speckit.checklist` equivalent)
- [references/context-template.md](references/context-template.md) — `{tasksRoot}/CONTEXT.md` scaffold
- [references/authoring-evidence.md](references/authoring-evidence.md) — incident and measurement data behind sizing, review-level, and testing rules
- [docs/PRD.md](../../docs/PRD.md) — task format spec (§13)
- [docs/adoption/bootstrap-checklist.md](../../docs/adoption/bootstrap-checklist.md) — greenfield setup
- [docs/adoption/operator-runbook.md](../../docs/adoption/operator-runbook.md) — execution policy
