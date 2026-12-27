# Contract template (spine v2.0)

Add a `## Contract` section to every new `SP-*` task `PROMPT.md`. Place it after `## File Scope` and before `## Steps`. The contract defines **machine-verifiable proof** checked at final review — not merely worker assertion.

Normative schema: [PRD v2.0 implementation handoff §4](../../docs/PRD-v2.0-implementation-handoff.md#4--contract-normative-schema).

**Taskplane migrants (`TP-*`):** When `contract.legacyTaskIdPrefixes` includes `TP-`, legacy tasks skip contract validation. New `SP-*` tasks require a contract when `contract.mode` is `required` (pi-spine default).

---

## Authoring format

```markdown
## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/final-verdict.test.mjs` |
| fileScopeMustChange | `src/batch/review.mjs`, `bin/spine-tasks.mjs` |
| fileScopeMustNotChange | `src/planner/**` |
| minLineCoverage | 77 |
| artifactsMustExist | `tests/batch/final-verdict.test.mjs` |
```

**Path list formatting:** wrap each path in its own backticks. Do **not** put multiple comma-separated paths inside one pair:

```markdown
| fileScopeMustChange | `bin/a.mjs`, `bin/b.mjs` |
```

Avoid `` `bin/a.mjs,bin/b.mjs` `` — `tasks validate` warns (or errors in required mode) and the parser must recover for legacy packets.

---

## Field guidance

| Field | When to include | Value format |
|-------|-----------------|--------------|
| `testCommand` | **Required** for code tasks (Review Level ≥ 1, Size M/L, or implementation steps) | Shell command in backticks; at most the configured `contract.testCommandMaxLength` characters (default 500); no newlines. **Code tasks:** prefix with project lint/analyze (`npm run lint &&` for pi-spine; `flutter analyze` scoped for Flutter). Contract verify executes this command at final review — lint runs in-lane when authored here. Post-integrate `release:check` remains the whole-repo backstop (full suite + coverage). Use `` `true` `` for docs-only S tasks with no code changes. When `` `true` ``, **always** pair with `fileScopeMustChange` (see below). |
| `reviewCommand` | Code tasks adding a stet review gate (SP-845); **omit** for docs-only and `Type: execute` packets | `` `bash scripts/spine-stet-contract-run.sh <lenient\|default\|strict> SP-###` ``. Runs **once** after `testCommand` passes (skipped when the test step fails), never retries, and is bounded by `contract.reviewTimeoutMs` (default 20 min) with policy `contract.reviewPolicy` (`blocking` default; `advisory` journals `contract.review_advisory` and records a STATUS Discoveries row instead of failing). **Never chain stet onto `testCommand`** — the review then runs under the 10-minute test timeout instead of its own. Strictness by size: S → `lenient` or `default`; M → `default`; security-sensitive → `strict`. The gate blocks only findings at severity `warning` or above with confidence ≥ 0.8 (override with `SPINE_STET_MIN_SEVERITY` / `SPINE_STET_MIN_CONFIDENCE`). |
| `fileScopeMustChange` | When you need proof specific paths were touched; **required** when `testCommand` is `` `true` `` | Comma-separated paths/globs relative to repo root; **one backtick per path** (not `` `a.mjs,b.mjs` ``). Trailing `/` means directory prefix match (e.g. `src/domain/types/` matches any file under that directory). For docs-only tasks, list at least one documentation deliverable path — without it, workers can pass contract by creating only `.DONE` (SP-214 batch `20260612T204048`, SP-457 batch `20260703T022335`). |
| `fileScopeMustNotChange` | When **parallel lanes** must not collide on product paths (see semantics below) | Comma-separated paths/globs relative to repo root; **one backtick per path** |
| `minLineCoverage` | Size L tasks that change application code (S/M rely on post-integrate `release:check` coverage) | Integer 0–100 (pi-spine policy: **77**) |
| `artifactsMustExist` | When deliverables must exist on disk | Comma-separated file paths; **one backtick per path** |
| `stallTimeoutMinutes` | Long external jobs (operator matrix, CI arms) exceeding global/size stall budget | Positive integer minutes; engine uses `max(global, size floor, contract)` |
| `extendGraceOnFileScope` | STATUS-only progress during long external work | `true` or `false`; when `true`, file-scope mtime extends stall grace for this task |
| `runCommand` | `Type: execute` tasks — the job the engine runs instead of an LLM worker | Shell command in backticks; same configured length limit (`contract.testCommandMaxLength`, default 500) and metacharacter rules as `testCommand` (no `$`, backticks, `;`, `\|`, `\|\|`, lone `&`; `&&` allowed). Wrap complex logic in a script. When absent, execute tasks fall back to `testCommand`, which then runs **twice** (as the job and again at contract verify). |
| `matrixMaxParallel` | `## Matrix` tasks that must not take every lane | Positive integer; effective row concurrency is `min(matrixMaxParallel, lanes.maxParallel)` |

Unknown field names produce **warnings** at validate time (not errors). Duplicate rows are errors.

---

## `fileScopeMustNotChange` semantics

**Parallel lanes only.** Use this field to guard product paths that **concurrent tasks on different lanes** must not edit in the same wave. It is **not** for isolating paths touched by **prior serialized tasks** on the same lane.

**How verify works today:** Final contract verify compares changed files on the lane branch against each pattern (currently `main...HEAD` cumulative diff until per-task scoping lands in SP-416). On a serialized lane, commits from earlier tasks remain in that diff — so `fileScopeMustNotChange` can fail even when the current worker behaved correctly.

**Planner overlap warning:** When `spine plan` reports:

```text
File scope overlaps (tasks serialized to the same lane):
  Wave N: SP-AAA ↔ SP-BBB
```

those tasks run **sequentially on one lane**, not in parallel. Do **not** rely on `fileScopeMustNotChange` to separate them; use distinct `fileScopeMustChange` paths or accept cumulative diff semantics until per-task verify ships. The overlap warning means **concurrency is already prevented** — `fileScopeMustNotChange` targets **different lanes** editing the same product path in the same wave.

**Advisory repos (`lanes.fileScopeMode: "advisory"`, [#399](https://github.com/beettlle/pi-spine/issues/399)):** File Scope there is a coarse starting map, so `fileScopeMustNotChange` becomes the primary **enforced boundary for code tasks** — deny-lists (plus Contract gates) carry the enforcement File Scope no longer provides. Keep deny-lists as precise product paths; every other semantic above (cumulative diff, planner overlap warning, never ban `spine-tasks/**`) still applies.

### Never ban `spine-tasks/**`

Workers **must** update `STATUS.md`, create `.DONE`, and may write `.reviews/`. These orchestration artifacts are not product-code scope violations.

- **Never** list `spine-tasks/**` in `fileScopeMustNotChange`.
- **Never** list the **current task folder** (e.g. `spine-tasks/SP-410-*/**`) — it blocks required worker outputs.

**Good** (parallel collision guard on product paths):

```markdown
| fileScopeMustNotChange | `extension/**`, `.spine/**` |
```

**Bad** (blocks required worker artifacts — fails `contract.verified` even when implementation is correct):

```markdown
| fileScopeMustNotChange | `extension/**`, `.spine/**`, `spine-tasks/**` |
```

**Bad** (blocks current task's `STATUS.md` and `.DONE`):

```markdown
| fileScopeMustNotChange | `spine-tasks/SP-410-contract-template-parallel-semantics/**` |
```

Symptom in journal: `testCommand` passes but `fileScopeMustNotChange` fails with messages like `forbidden change spine-tasks/SP-001/STATUS.md` or `.DONE`.

---

## Examples

### Minimal S task (code change)

```markdown
## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/tasks/validate-cli.test.mjs` |
```

### L task with coverage gate

```markdown
## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/tasks/validate-prompt.test.mjs` |
| reviewCommand | `bash scripts/spine-stet-contract-run.sh <lenient\|default\|strict> SP-###` |
| fileScopeMustChange | `src/tasks/packet/validate-prompt.mjs` |
| minLineCoverage | 77 |
```

### Docs-only Review Level 0 (no application code)

When `testCommand` is `` `true` ``, **always** include `fileScopeMustChange` listing at least one documentation file the task must modify. Without it, workers can pass contract by creating only `.DONE` — two batches were rejected for this reason (SP-214 batch `20260612T204048`, SP-457 batch `20260703T022335`).

Every path in `fileScopeMustChange` **must** also appear in PROMPT `## File Scope` ([#144](https://github.com/beettlle/pi-spine/issues/144)) — workers cannot edit out-of-scope deliverables without merge dirty-file failures.

```markdown
## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `docs/adoption/operator-runbook.md` |
```

### Docs-only with scope guard (recommended)

For docs-only tasks, add `fileScopeMustNotChange` on product-code directories so accidental worker edits to `src/**` or `bin/**` fail contract verify before merge — SP-457 post-mortem `20260703T051629` landed docs in-worker but merge failed on dirty `src/batch/`, `bin/`, `.spine/` paths ([#142](https://github.com/beettlle/pi-spine/issues/142)). Do **not** list `spine-tasks/**` here (workers must update `STATUS.md` and `.DONE`).

```markdown
## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `docs/adoption/operator-runbook.md` |
| fileScopeMustNotChange | `src/**`, `bin/**` |
```

### Docs-only vs scoped `node --test`

| Situation | Contract pattern |
|-----------|------------------|
| No application code changes; documentation or skill text only | `` `true` `` + `fileScopeMustChange` on deliverable doc paths (+ optional `fileScopeMustNotChange` on `src/**`, `bin/**`) |
| Small code change with an existing targeted test file | `` `npm run lint && npm run typecheck && node --test tests/feature.test.mjs` `` (see [scoped testCommand](#scoped-testcommand) below) |
| Code change but no narrow test yet; full suite unsafe in lane | Scoped command matching the Testing step, or split into a code task + docs task |

Use docs-only when the worker's only product deliverable is documentation. Use scoped `node --test` when the task changes application code — even Size S/M patches should not use bare `` `npm test` `` or `` `npm test -- path` `` in Contract ([#141](https://github.com/beettlle/pi-spine/issues/141)).

### Scope guard for parallel wave

```markdown
## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/final-verdict.test.mjs` |
| fileScopeMustChange | `src/batch/review.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/batch/journal.mjs` |
| artifactsMustExist | `tests/batch/final-verdict.test.mjs` |
```

### Operator matrix / long external job (SP-314)

Use when a task runs a multi-hour external matrix or CI arm with little in-repo checkpoint progress (only `STATUS.md` edits). Per-task override avoids raising global `lanes.stallTimeoutMinutes` for the whole batch.

```markdown
## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/status-classification-align.test.mjs` |
| stallTimeoutMinutes | 240 |
| extendGraceOnFileScope | true |
| fileScopeMustChange | `spine-tasks/SP-029-*/STATUS.md` |
```

Recommended: **240** minutes for jobs expected to run 2+ hours. Size S floor (90m) and global default (120m) are additive floors; contract value wins when higher.

When the long job is a **known command**, prefer an execute task (below) — an LLM worker supervising a multi-hour command burns turns waiting for output and can background the command and exit without `.DONE` ([#276](https://github.com/beettlle/pi-spine/issues/276)).

### Execute task (no LLM worker)

`**Type:** execute` in the PROMPT header; Review Level 0. The engine runs `runCommand`; `testCommand` is a cheap proof re-run at contract verify.

```markdown
## Contract

| Field | Value |
|-------|-------|
| runCommand | `sh scripts/collect-evidence.sh` |
| testCommand | `test -f out/evidence.json` |
| fileScopeMustChange | `out/evidence.json` |
```

**Anti-pattern:** only `testCommand` set to the expensive job (`` `sh scripts/collect-evidence.sh` ``) — the engine runs it as the job **and** again at verify.

### Execute matrix task

Add a `## Matrix` table to the PROMPT; `{matrix.<column>}` placeholders are substituted per row. Write row-distinct outputs so row branches merge cleanly. `matrixMaxParallel` caps concurrent rows (`min(matrixMaxParallel, lanes.maxParallel)`).

```markdown
## Matrix

| run_id | target |
|--------|--------|
| east | us-east-1 |
| west | us-west-2 |

## Contract

| Field | Value |
|-------|-------|
| runCommand | `sh scripts/smoke.sh {matrix.target} out/{matrix.run_id}.json` |
| testCommand | `test -f out/{matrix.run_id}.json` |
| fileScopeMustChange | `out/{matrix.run_id}.json` |
| matrixMaxParallel | 2 |
```

Rows also receive `SPINE_MATRIX_TASK_INDEX` (and Slurm/Kubernetes aliases); contract commands refuse `$`, so read them inside the script. Retry one failed row with `spine batch retry 'SP-X[rowId]'`. Full row semantics: [operator-runbook §2.4](../../../docs/adoption/operator-runbook.md#24-matrix-tasks-parametric-sub-lanes).

---

## Cross-model authoring (worker ≠ reviewer)

When the worker model differs from the reviewer model (e.g. worker `cursor/auto`, reviewer `google/gemini-3.1-pro-preview`), contract shape directly affects review outcomes. The most common cross-model failure is `review_exhausted` caused by broad `testCommand` or missing context — not reviewer rejection of code quality.

### Scoped `testCommand`

Prefer `` `node --test tests/feature.test.mjs` `` for targeted proof in Contract. `` `npm test -- path` `` runs the full npm test script in lane worktrees — `spine tasks validate` warns or errors (FR-STA-10 / SP-522).

Lane worktrees are **not** identical to the developer checkout. Worktree setup hooks, missing assets, pre-existing test failures, and Flutter/monorepo full-suite pollution can cause a scoped worker to pass targeted tests while the unscoped `testCommand` in Contract fails at final verify.

| Avoid | Prefer |
|-------|--------|
| `` `flutter test` `` / `` `npm test` `` (full suite in lane worktree) | Targeted command matching the Testing step: `` `flutter test test/unit/services/foo_test.dart` `` |
| Same command in Contract and global `testing.test` without verifying lane compatibility | Document when to use `` `true` `` (docs-only) vs scoped shell proof |
| Unscoped command producing >10 MB stdout (SP-426 `maxBuffer`) | Narrow test scope; prefer `` `node --test tests/feature.test.mjs` `` |

**Engine-side lane fixes:** [#78](https://github.com/beettlle/pi-spine/issues/78), [#80](https://github.com/beettlle/pi-spine/issues/80) track worktree setup hook and analyzer hygiene — docs alone cannot fix lane environment drift.

### Self-contained PROMPT for independent reviewers

Reviewers spawn as **fresh sessions** with no memory of the worker session (FR-REV-04). Cross-model reviewers receive:

| Worker sees | Reviewer sees |
|-------------|---------------|
| `taskplane-worker-cursor.mdc`, glob-matched language standards | Bounded rule subset via `profile.reviewer.*` (FR-REV-08); worker/authoring rules excluded |
| `referenceDocs` (e.g. `docs/constitution.md`) | **Not** auto-loaded; 16 KiB rule cap |
| Full PROMPT + STATUS in session, accumulated context | Fresh spawn; review request + diff + Contract only |

**Authoring implication:** Place acceptance criteria, spec references, and "done means" in PROMPT `## Mission`, `## Contract`, and step checkboxes — do not assume the reviewer read `IMPLEMENTATION.md`, domain plans, or `referenceDocs` unless quoted verbatim in PROMPT.

### `testCommand` decision table

| Task type | Recommended `testCommand` |
|-----------|---------------------------|
| Docs-only, no code changes | `` `true` `` **and** `fileScopeMustChange` with at least one deliverable doc path |
| `Type: execute` (deterministic job) | `runCommand` = the job; `testCommand` = cheap artifact proof (`` `test -f out/x.json` ``) |
| Single module, targeted tests exist (Size S/M) | `` `npm run lint && npm run typecheck && node --test tests/feature.test.mjs` `` or `` `flutter analyze && flutter test test/unit/services/foo_test.dart` `` |
| **Shared-module behavior change** (diagnosis, reconcile, parse-prompt, worktree, doctor) | `` `npm run lint &&` `` then chain **all** related `tests/**/*.test.mjs` from `rg` for old strings — not only the new test file (see below) |
| Full-suite safe in lane worktree (Size L) | `` `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 npm test` `` |
| Coverage gate required (pi-spine ≥77%, Size L) | `` `npm run lint && npm run coverage:check` `` |
| Long external job (>2h) | `` `npm run lint &&` `` scoped command + `stallTimeoutMinutes` and `extendGraceOnFileScope` in Contract (see SP-314 example above) |

### Shared-module behavior changes

When `fileScopeMustChange` touches modules whose output is asserted across multiple test files (e.g. `src/batch/diagnosis*.mjs`, `src/batch/reconcile.mjs`, `src/tasks/packet/parse-prompt.mjs`, `src/batch/worktree.mjs`, `bin/spine-doctor.mjs`):

1. Before finalizing Contract, run `rg -l 'old headline|old error phrase' tests/` for strings being replaced.
2. Include **every** hit file in `testCommand` (chain with `&&`), or document why post-integrate `release:check` on `main` will cover them ([post-integrate-regression-gate.md](../../spine-release-operator/references/post-integrate-regression-gate.md)).
3. List discovered test files in the Testing step checkboxes.

**Anti-pattern:** New test file only in `testCommand` while older tests still assert previous behavior (SP-560 / `detached-start-orphan-timeout.test.mjs` vs `diagnosis-parent-exit.test.mjs`).

---

## Validate before plan

After authoring packets, run:

```bash
spine tasks validate pending
```

Fix contract and PROMPT errors before `spine plan pending` or `spine batch start`.
