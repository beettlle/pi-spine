# Operator runbook (real projects)

Daily procedures for running pi-spine batches on a **consumer repository** — install through land loop, recovery, and Taskplane coexistence. Use this with the [bootstrap checklist](./bootstrap-checklist.md) for first-time setup.

**Normative behavior:** [PRD §12–18](../PRD.md) (gates, reconciliation, journal). This runbook is procedural, not a spec duplicate.

---

## Before you start

| Doc | When |
|-----|------|
| [local-install.md](./local-install.md) | First install from git checkout |
| [bootstrap-checklist.md](./bootstrap-checklist.md) | Greenfield or Taskplane migration |
| [upstream-execution-workflow.md](./upstream-execution-workflow.md) | PRD → task packets → batch (optional [zero-pi](https://pi.dev/packages/@gonrocca/zero-pi) or [spec-kit](https://github.com/github/spec-kit) upstream) |
| [real-pi-e2e.md](./real-pi-e2e.md) | Optional real-`pi` validation on adoption fixture |
| [component-maturity-matrix.md](./component-maturity-matrix.md) | L0–L4 per-component test/CI maturity audit ([#129](https://github.com/beettlle/pi-spine/issues/129)) |
| [flutter-worktree-guide.md](./flutter-worktree-guide.md) | Flutter lane worktrees — gitignored assets, analyzer scope, setup hook |

**CLI choice:** Prefer the published global CLI; pin a checkout path when developing pi-spine itself or when PATH drift is a concern:

```bash
# Recommended — published release (re-install after version bumps)
npm install -g pi-spine
# or: pi install npm:pi-spine

# Development — replace with your pi-spine checkout path
export SPINE="/absolute/path/to/pi-spine/bin/spine.mjs"
alias spine="node $SPINE"

# Or, after npm link from the checkout:
# alias spine="spine"   # global on PATH — re-link after git pull
```

Throughout this doc, `spine` means whichever invocation you chose (global `npm install -g`, `node …/bin/spine.mjs`, or linked checkout).

### Detached-first policy (default)

Omit `--attached`. Detached is the CLI default for `spine batch start` and `spine batch resume` — the engine survives parent shell exit ([#163](https://github.com/beettlle/pi-spine/issues/163), [#185](https://github.com/beettlle/pi-spine/issues/185)):

```bash
spine batch start pending --wave 2          # detached — engine survives parent shell exit
spine batch resume --force                  # detached orphan recovery
spine wait --until completed,needs_integrate,failed,aborted --timeout 4h   # quiet-wave set — see multi-lane wait wake rule (#375)
spine status --diagnose
```

In pi sessions, prefer **MonitorCreate** for detached start with an `onDone` prompt — see `skills/spine-release-operator/references/pi-async-orchestration.md`.

**`--attached` (persistent interactive terminal only):** Use only when **all** of the following hold: a human operator in iTerm/Terminal.app (or similar), the shell stays in the **foreground** for the full batch duration (often 30+ minutes), and you want the CLI to block until the engine finishes. Until you trust detached batches on a new repo, attached mode can help build confidence — but never from agent harnesses:

```bash
spine batch start SP-042 --attached   # human terminal — blocks until engine finishes
spine batch resume --attached
```

`spine doctor` warns when stdin is not a TTY or when agent/CI environment variables indicate a short-lived parent shell. **`batch start|resume --attached` now fails fast** in those contexts (SP-539, **Closes** [#163](https://github.com/beettlle/pi-spine/issues/163)) with detached-start remediation. Cursor Agent shells may background long commands after **~120 seconds** even when started from the IDE terminal — treat them like CI/agent harnesses (detached + monitor). **Do not** pass `--attached` from Cursor background shells, piped CI steps, or pi worker sessions — the parent exit orphans the engine (shell exit 137) and tasks stick in `running` until `engine.parent_died` reconciliation runs.

Default detached `start`/`resume` return when the engine **starts**, not when work completes. After detached return, always run `spine status --diagnose`.

**Single attached engine:** only one foreground `--attached` engine may own a batch at a time. `resilience.enginePid` is checked before attached `start`/`resume`. If that PID is still alive, the CLI fails fast with `attached_engine_already_running`. Use `spine batch resume --attached --force` to orphan the prior engine (`engine.orphan_terminated` in the journal) before handoff — do not run two `spine.mjs batch … --attached` processes for the same batch.

**PID-reuse-safe engine liveness (SP-715 / #259):** engine ownership checks pair `resilience.enginePid` with `resilience.engineStartedAt` — on macOS/Linux the recorded start time is compared against the live process start time (`ps lstart` / `/proc/<pid>/starttime`), so a recycled PID owned by an unrelated process is treated as a dead engine and no longer blocks writes or skips orphan recovery. **Windows limitation:** liveness remains PID-only (`kill(pid, 0)`), so a recycled PID can still masquerade as the engine there.

**Stale engine pid is not a live attached engine (SP-861 / [#376](https://github.com/beettlle/pi-spine/issues/376)):** a stale `resilience.enginePid` left behind by a paused-then-retried batch is not ownership. Detached `spine batch resume` / `resume --force` must not be refused with a false "Attached batch engine already running" — SP-861 clears the `stale_engine_pid` finding instead of blocking. **Recovered historical refusals stay quiet (SP-1004 / #465):** a healthy running or completed batch whose later writes succeeded does not print the old `stale_engine_pid` summary. A still-current ownership conflict, such as a live non-owner writer, remains loud. If `spine status --diagnose` reports `stale_engine_pid`, follow its `suggestedCommand`; do not kill engine PIDs blindly and do not reach for `resume --attached --force` to orphan an engine that is already dead. `resume --attached` stays reserved for a persistent human TTY and is never required to clear this class.

After `engine_orphaned`, `worker_orphaned`, `worker_done_missing`, or `state_drift`, detached `resume` defaults to `--wait-terminal` (blocks until terminal phase). Pass `--no-wait-terminal` for the old quick-return behavior.

**Orphan recovery tree:**

1. `spine status --diagnose` — read headline and `suggestedCommand`
2. `state_drift` → follow **`suggestedCommand`** from diagnose (agent-safe: detached `spine batch resume --force` when phase is `running` / engine dead / tasks terminal-success — SP-613 / [#196](https://github.com/beettlle/pi-spine/issues/196); `spine batch retry <id>` when the drift task is not `running` — SP-512). **Do not** background `resume --attached` from agent/non-TTY shells ([#163](https://github.com/beettlle/pi-spine/issues/163), [#185](https://github.com/beettlle/pi-spine/issues/185)). See **[Agent-safe state_drift recovery (#196)](#agent-safe-state_drift-recovery-196)** below.
3. `engine_orphaned` or `worker_orphaned` with dead PIDs → run the **`suggestedCommand`** (usually `spine batch retry <id>`). **No `batch pause` first** — retry reconciles orphan `running` tasks to `failed` and journals `task.failed` / `lane.died` when missing (SP-315). Then detached `spine batch resume --force` (or `resume --attached` only in a persistent human TTY). `worker_done_missing` → `spine batch retry <id>` only (worker already exited — do not use orphan-resume paths). When journal shows `batch.resumed` + `worker.rules_selected` with both PIDs dead, diagnosis upgrades to `engine_orphaned` — follow `suggestedCommand` (detached `resume --force` when tasks are terminal-success; otherwise retry / attached only for human TTY).
4. Never hand-edit `.spine/batch-state.json`

**Live-worker forced-resume guard (#426):** if a running task's sticky lane still has a live worker, `resume --force` fails closed with `live_task_resume_blocked` and journals `task.resume_rehome_blocked` rather than moving the task to another lane or emitting a second `task.started`. Wait for the original worker to finish, or stop it deliberately before resuming again; do not start a replacement lane while that worker still owns the attempt.

---

## 1. Install

On the **consumer** repo (your application, not the pi-spine repo):

```bash
# Slash commands + pi extension (required for /spine-*)
pi install /absolute/path/to/pi-spine -l

# Optional: global CLI for shells and CI
cd /absolute/path/to/pi-spine && npm link

# First-time spine layout
spine init

# Taskplane migrants — preview then apply
spine migrate-from-taskplane --dry-run --source .pi/taskplane-config.json
spine migrate-from-taskplane --source .pi/taskplane-config.json
```

Verify:

```bash
spine doctor
spine version   # confirms global npm link resolves (npm bin is a symlink to bin/spine.mjs)
```

**Version floors (Wave A, [#285](https://github.com/beettlle/pi-spine/issues/285)):** pi-spine requires **Node ≥ 22.19.0** (`engines.node`) and pi **≥ 0.80.0** (`pi.minPiVersion`); the optional peer `@earendil-works/pi-coding-agent` is tested against **^1.0.1**. `spine doctor` warns `pi version supported` when the installed pi is older than `pi.minPiVersion` — update pi before diagnosing further install failures.

When `PI_SPINE_ROOT` is unset, the CLI defaults it to the current working directory so `spine doctor` / preflight do not require a manual `export PI_SPINE_ROOT=$PWD` solely for a missing env var (SP-643 / [#203](https://github.com/beettlle/pi-spine/issues/203)). An explicit `PI_SPINE_ROOT` still wins; worker spawn continues to resolve the package root via `resolvePiSpineRoot`.

`spine doctor` prints an advisory **`lanes.maxParallel`** sizing line when config is valid (configured vs CPU-based suggestion). Use it with [§3 Orchestrator process model](#orchestrator-process-model-98) to estimate expected node process count during batches.

**Duplicate pi-spine installs (issue #128, SP-559):** Pi 0.75+ installs packages under `~/.pi/agent/npm/node_modules/` via `pi install npm:pi-spine`. If you previously ran `npm install -g pi-spine`, two copies can drift independently — `pi update` refreshes only the Pi-private copy while the global CLI runs stale code. `spine doctor` warns when both copies exist with **different versions** and suggests `npm uninstall -g pi-spine` plus `pi install npm:pi-spine`. Same-version pairs are tolerated.

**Pi CLI resolution (issue #128):** Doctor resolves the authoritative Pi entrypoint via `process.argv[1]` when spine runs inside a Pi session, then falls back through `npm root -g`, NVM (`NVM_BIN` / `NVM_SYMLINK`), and common static paths. When PATH `pi` differs from that resolution, doctor prints a **PATH mismatch** warning so you can align `PATH` with the Pi install you intend to use.

Global `npm link` / `npm install -g` invokes `spine` through a symlink on `PATH`. If `spine version` prints package and Node info, the CLI entrypoint is wired correctly (SP-099).

In pi: `pi list` should show `pi-spine`; try `/spine-plan pending`.

Details: [local-install.md](./local-install.md).

### 1.1 Cursor rules (FR-WORK-05)

When the consumer repo has `.cursor/rules/`, spine workers receive **auto-selected** rule files in their prompt tail (not the full rules tree). Full design: [cursor-rules-discovery.md](../design/cursor-rules-discovery.md).

| File | Purpose |
|------|---------|
| `.spine/rules-profile.json` | Always-include (`taskplane-worker-cursor.mdc` by default), never-include, discovery exclusions |
| `.spine/rules-manifest.json` | **Committed** inventory from last discovery scan |
| `config.standards` | Explicit paths that **append** after auto-selection (deduped) |
| `config.neverLoad` | Blocklist for all injected docs |

**After changing rules:**

```bash
spine rules sync
git add .spine/rules-manifest.json
git commit -m "chore: refresh rules manifest"
```

**Preview what a task will load:**

```bash
spine rules select --task SP-042
```

**Doctor warnings:**

| Code | Fix |
|------|-----|
| `RULES_MANIFEST_MISSING` | `spine rules sync` |
| `RULES_MANIFEST_STALE` | `spine rules sync` (rescan differs from committed manifest) |

Glob-triggered language packs match PROMPT **File Scope** via micromatch. Empty File Scope still loads profile always-includes and `alwaysApply` rules. Tune `.spine/rules-profile.json` or add paths to `config.standards` when workers miss expected rules.

**Journal audit:** batch journal events `worker.rules_selected` list `paths`, `mode`, and cap metadata per worker spawn.

### 1.2 Footprint modes: where packets and STATUS.md live (issue #395)

**Shipped today — colocated (default):** `spine init` writes the control plane next to product code. Task packets live at `<tasksRoot>/<task-id>/` (default root `spine-tasks/`, overridable — see [Absolute path overrides](#absolute-path-overrides-pathstaskstroot--pathsdataroot)), each holding `PROMPT.md`, `STATUS.md`, and `dependencies.json`. The completion marker lands at `<tasksRoot>/<task-id>/.DONE`. See the [bootstrap checklist tasks-root decision](./bootstrap-checklist.md#tasks-root-decision) for picking a root.

**Planned — sidecar (consumer default after [#392](https://github.com/beettlle/pi-spine/issues/392)):** task packets, `STATUS.md`, and spine runtime state move **outside the product tree** under the XDG data layout `~/.local/share/spine/<projectId>/`. `<projectId>` identifies the consumer repo, so multiple repos can share one spine data home without interleaving packets. This keeps `STATUS.md` and batch state out of release artifacts instead of relying on the colocated strip-before-ship hygiene in [#389](https://github.com/beettlle/pi-spine/issues/389).

> **Not shipped yet:** `spine init --mode sidecar` **does not exist** — do not use that flag. Until sidecar init and engine support land ([#392](https://github.com/beettlle/pi-spine/issues/392), [#393](https://github.com/beettlle/pi-spine/issues/393)), stay colocated. Footprint strategy and locked decisions: epic [#390](https://github.com/beettlle/pi-spine/issues/390).

#### Absolute path overrides (`paths.tasksRoot` / `paths.dataRoot`)

| Field | Shipped today | Planned under [#392](https://github.com/beettlle/pi-spine/issues/392) |
|-------|---------------|-----------------------------------------------------------------------|
| `paths.tasksRoot` in `.spine/spine-config.json` | ✅ Accepts absolute paths (stored/used as-is) or relative paths (resolved against the project root) | Becomes the sidecar override: point it at `~/.local/share/spine/<projectId>/` once the engine resolves XDG defaults |
| `SPINE_TASKS_ROOT` env var | ✅ Maps to `paths.tasksRoot`; absolute values accepted as-is, relative values must stay inside the project root (`..` rejected) | Same semantics; env wins over file for one-shot commands |
| `spine init --tasks-root` CLI flag | ⚠️ **Relative-only today** — init rejects absolute paths; configure an absolute root after init via config or env | Sidecar mode flag (`--mode sidecar`) sets the XDG default for you |
| `paths.dataRoot` | ❌ **Not in the shipped config schema** — setting it has no effect | Planned: absolute override for spine runtime/state data (batch state, metrics, reports) under the sidecar layout |

Precedence: `SPINE_TASKS_ROOT` env > `paths.tasksRoot` file config > init default `spine-tasks/`. `spine doctor` and `spine plan` read the resolved root — a root that moved without updating config makes tasks disappear from the board rather than error, so run `spine doctor` after any override change.

---

## 2. Task validation and preflight

**Human pre-batch gates:** Before your first batch (or after major decomposition), walk the [authoring approval checklist](./authoring-approval-checklist.md) — approve upstream spec/plan conversion, then run validate → analyze → plan → preflight. Authoring gates are operator habits; execution gates (`spine gate approve` after the wave) are separate — see the checklist comparison table.

### 2.1 Validate task packets (v1.3 — FR-UXB-02)

Run **before** `spine batch start` when authoring or editing `PROMPT.md` files. This is the same gate as upstream authoring — see [upstream-execution-workflow.md](./upstream-execution-workflow.md) Path 1 step 3.

**When to run:**

| Trigger | Command |
|---------|---------|
| After editing any `PROMPT.md` | `spine tasks validate <task-id>` or `spine tasks validate pending` |
| Before every batch | `spine tasks validate pending` (also runs inside `spine preflight`) |
| CI / automation | `spine tasks validate pending --json` (exit 0 pass, 1 validation fail, 2 config error) |

```bash
spine tasks validate pending
spine tasks validate pending --json
spine tasks validate SP-042 --warnings-only   # advisory STATUS/deps warnings only
```

**Scope:** `pending` (no `.DONE`), explicit task IDs, or `all` (every discovered packet). Scoped plans validate only selected tasks; `spine plan all` fails if any discovered packet is invalid.

Catches invalid headings, missing sections, missing Testing step, Size XL, and (v2.0) missing or invalid `## Contract` — the same rules as the planner (`prompt_parse_failed` at worker launch).

**Fixing validation errors:**

| Error pattern | Fix |
|---------------|-----|
| `em dash` / invalid heading | Use `# Task: SP-042 — Title` with U+2014 em dash, not hyphen |
| `Missing required sections` | Add Mission, Dependencies, File Scope, Steps, Completion Criteria, Do NOT |
| `Testing` / missing Testing step | Add `### Step N: Testing & Verification` under Steps |
| `Contract` missing or empty | Add `## Contract` table (§2.3) or set `contract.mode: "optional"` during migration. `spine tasks from-issue` scaffolds ship an empty Contract table by design (#384) — fill the stub rows before validate/batch |
| Size XL | Split into dependent S/M tasks (`skills/create-spine-tasks`) |

### 2.2 Preflight

Run **before every batch** (FR-BATCH-11). Fails fast on dirty git, active batch, broken deps, or orchestrator conflict.

```bash
spine tasks validate pending  # v1.3 — explicit validate before preflight
spine plan pending            # optional — see waves and lanes
spine preflight
spine preflight --json        # automation / CI
```

**Plan pending idle state (issue #99):** When all discovered tasks have `.DONE` on disk, `spine plan pending` prints a friendly summary (excluded count, `→ spine plan all` hint) and exits 0. No stack trace. JSON mode (`--json`) returns a synthetic empty plan with `tasksSelected: 0` and `tasksExcluded: N`.

| Check | What it catches |
|-------|-----------------|
| Doctor | Node, git, pi, config, agents, coexistence |
| Git clean | Uncommitted changes in working tree (`.pi/` session metadata ignored — same treatment as `.spine/runtime/` via `spine init` gitignore) |
| No active batch | Stale `.spine/batch-state.json` or Taskplane `.pi/batch-state.json` |
| Tasks + deps | Discoverable `PROMPT.md`; valid `dependencies.json` — a **missing** deps file is a ⚠️ warning ("planner treats as no dependencies", non-blocking); a present-but-broken file fails |
| Tasks validate (v1.3) | Invalid PROMPT packets for pending scope |
| Wave plan | Same planner output as `spine plan` (invalid PROMPTs fail here with actionable errors) |
| Tracked gitignored paths (advisory, [#289](https://github.com/beettlle/pi-spine/issues/289)) | Tracked files that also match `.gitignore`/exclude patterns — **warns, never blocks**; suggests the `git rm -r --cached` untrack remediation |

When validate, `spine plan`, or preflight fails with `Invalid PROMPT for …` or `PROMPT validation failed for N task(s):`, fix the listed `PROMPT.md` files before retrying. Fix `suggestedCommand` from failed preflight before `batch start`. Do **not** hand-edit `.spine/batch-state.json`.

**Failed checks are named (SP-1005 / #465):** a non-zero `spine preflight` lists every failed check ID and message, not only `Preflight failed.` An active-batch failure is self-contained: it names the batch ID and its diagnosis (for example, `no-active-batch: Batch <batchId> is running`). Resolve each named check before retrying preflight.

**Tracked+gitignored landmine ([#289](https://github.com/beettlle/pi-spine/issues/289)):** After the git-clean gate, preflight runs the advisory `tracked-gitignored` check. It fires when a tracked file also matches `.gitignore` — usually because it was committed before being ignored. Those files keep mutating **outside version control** in lane worktrees, then fail `DirtyWorktree` after an otherwise-PASS task. The check never fails preflight (operators may track such paths on purpose); it emits a ⚠️ warning that previews up to 3 paths (`+N more` when truncated) and suggests `git rm -r --cached -- <paths>` — untrack while keeping the working copies so `.gitignore` keeps them out of future commits. `spine doctor` surfaces the same advisory without incrementing `issueCount`.

**Dependencies-file recovery (SP-959/SP-967, #442):** Since SP-959 the deps check matches the planner: a **missing** `{tasksRoot}/dependencies.json` is a ⚠️ warning — `dependencies.json missing — planner treats as no dependencies` — with `→ spine deps init` (the command creates the empty v1 file; refuses when one exists). A **present-but-broken** file — legacy edges format, bare task map without `version`/`tasks`, wrong version, non-object tasks, invalid or unknown task IDs — fails the check with `→ spine deps repair`; run `spine deps repair --write` to apply (plain `spine deps repair` previews; `--json` is machine-readable). `spine init` scaffolds an empty v1 file, so the warning mainly affects pre-SP-958 installs and deleted files.

### 2.3 Contract authoring (v2.0 — FR-CDO-01)

New `SP-*` tasks require a `## Contract` section in `PROMPT.md` when `contract.mode` is `"required"` (default after `spine init`). Legacy `TP-*` tasks skip Contract validation via `legacyTaskIdPrefixes`.

```markdown
## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm test -- tests/example.test.mjs` |
| fileScopeMustChange | `src/example.mjs` |
| minLineCoverage | 77 |
```

**testCommand output limits (issue #86, SP-426):** Contract verification captures stdout/stderr from `testCommand` with a **10MB** `maxBuffer` (raised from 256KB). Full-suite commands such as `flutter test` with thousands of tests can exceed smaller limits and fail with exit 255 and truncated output. Prefer **scoped** commands — e.g. `flutter test test/widget_test.dart` or `npm test -- tests/feature.test.mjs` — instead of unscoped full-suite runs. If output still exceeds 10MB, the verifier fails with an explicit `maxBuffer` message naming the command; narrow `testCommand` scope rather than disabling contract checks.

**testCommand retry (issue #136, SP-485):** When `testCommand` fails, the verifier retries up to `contract.testRetries` times (default **1**) with a 5-second delay between attempts. This absorbs transient failures from resource contention (concurrent lane test suites) or pre-existing flakes without masking persistent problems. Failed attempt output is captured to `{taskFolder}/.reviews/contract-fail-{timestamp}.log` for post-mortem diagnosis. The journal records `contract.test_retry` events with attempt number and exit code; the final `contract.verified` event reflects the last attempt's result.

**testCommand execution model — shell, distinct from gate evidence (issue [#268](https://github.com/beettlle/pi-spine/issues/268), SP-723):** PROMPT `testCommand` runs through a **full shell** (`spawnSync($SHELL, ["-c", …])` in `src/batch/contract-exec.mjs`) in the lane worktree. This is a different execution model from gate evidence `testing.*` commands, which run through a hardened no-shell argv allowlist ([#254](https://github.com/beettlle/pi-spine/issues/254) — see [Template vs evidence commands](#template-vs-evidence-commands-160-phase-a--phase-b)). Today the contract path accepts `&&` chains, pipes, and env-var prefixes (`SPINE_WORKER_STUB=1 npm test`) only because it uses a shell. **Once SP-723 lands**, `$`, backticks, `;`, `|`, `&&`, `||` are rejected **before spawn**, fail-closed, with error copy distinct from the #254 gate-evidence path. Author testCommands without those metacharacters now to stay forward-compatible: prefer a single scoped command, chain multi-step verification through a `scripts/…` wrapper, and never interpolate `$VAR` / `$(…)` — pass secrets via the environment exactly as a CI script would.

| Config key | Type | Default | Description |
|------------|------|---------|-------------|
| `contract.testRetries` | integer ≥ 0 | `1` | Max retries after first `testCommand` failure (total attempts = retries + 1) |
| `contract.testRetryDelayMs` | integer ≥ 0 | `5000` | Delay in milliseconds between retry attempts |
| `contract.testTimeoutMs` | integer 1000–14400000 | `600000` (10 min) | Wall-clock limit per `testCommand` attempt; the command is terminated when it expires ([#369](https://github.com/beettlle/pi-spine/issues/369)) |
| `contract.testCommandMaxLength` | integer 100–4000 | `500` | Per-command character cap applied at parse time to Contract `testCommand`, `runCommand`, and `reviewCommand` alike ([#472](https://github.com/beettlle/pi-spine/issues/472), SP-999); raise it for long `&&` chains |
| `contract.reviewTimeoutMs` | integer 1000–14400000 | `1200000` (20 min) | Wall-clock limit for the contract `reviewCommand` step (SP-845); independent of `contract.testTimeoutMs` and never retried |
| `contract.reviewPolicy` | `blocking` \| `advisory` | `blocking` | What a failing `reviewCommand` does: `blocking` fails the contract; `advisory` passes but journals `contract.review_advisory` and appends a STATUS Discoveries row (SP-845) |
| `contract.enforceFileScope` | `warn` \| `fail` | unset (off) | File Scope enforcement for **added** lane paths (git status A — brand-new files) that fall outside the task's declared `## File Scope`: `warn` records the extras in the check list without failing; `fail` fails the contract (SP-953/#360, partial). Unset keeps the pre-SP-953 behavior — no added-path inspection at all |

Set `contract.testRetries: 0` to disable retry (pre-SP-485 behavior). For flaky environments, `2` gives three total attempts.

File Scope enforcement is opt-in and off by default: `spine settings set contract.enforceFileScope warn` records added out-of-scope paths as a review signal, `… fail` makes them fail contract verification. Only brand-new files count — modifications of pre-existing files stay covered by `fileScopeMustNotChange`. Inspection is fail-closed (SP-951/#361): when the added-path change list or the declared File Scope cannot be collected (failed/timed-out git probe, unreadable PROMPT), the check fails in both modes — "could not inspect" never passes as "inspected, nothing to record".

Retries do not help a command that is slow every time: each attempt hits the same `contract.testTimeoutMs`. Raise the limit instead, for example `spine settings set contract.testTimeoutMs 1200000` (20 min). When a contract fails on a timeout, `spine status --diagnose` names the timeout and this key rather than suggesting a PROMPT.md scope fix. A `reviewCommand` timeout is diagnosed separately: the headline names `reviewCommand` and the suggested command raises `contract.reviewTimeoutMs` (default `spine settings set contract.reviewTimeoutMs 2400000`).

Command length is capped too: `contract.testCommandMaxLength` bounds each Contract command at parse time, and the same limit applies to `testCommand`, `runCommand`, and `reviewCommand`. The default `500` matches the historical hard limit; raise it for long `&&` chains with `spine settings set contract.testCommandMaxLength <n>` (integer 100–4000, validated fail-closed at config load — out-of-range values fail with `CONFIG_CONTRACT_TEST_COMMAND_MAX_LENGTH_INVALID`).

| `contract.mode` | Behavior |
|-----------------|----------|
| `required` | Missing or empty Contract fails `spine tasks validate` for non-legacy task IDs |
| `optional` | Missing Contract warns only; present Contract must be syntactically valid |
| `legacy` | Contract section ignored for validation and final-review verifier |

**Migration tip:** Dogfood repos with 100+ legacy packets can start with `contract.mode: "optional"`, add Contract to new `SP-*` tasks, then flip to `"required"` when backlog is updated. Taskplane migrants keep `TP-*` on legacy behavior regardless of global mode.

**Pre-landed implementation warning (issue #56):** When implementation for a pending task was already merged to `main` before the batch runs, `fileScopeMustChange` paths may not diff in a new lane — final contract verification can fail repeatedly. Before batch start:

- `spine preflight` and `spine plan` emit a **⚠️ Pre-landed contract risk** warning when pending tasks have `fileScopeMustChange` paths that changed on `main` since the task PROMPT was first added.
- **Declared dependencies are not false pre-lands (SP-1013 / #465):** when a landed dependency created a scoped path for its dependent task, that dependency-authored change is ignored and does not trigger the warning. Unrelated changes and changes authored by the pending task itself still warn.
- `spine tasks validate pending --warnings-only` lists the same advisory per task.

**Recovery:** Amend `PROMPT.md` **## Contract** before batch start — e.g. point `fileScopeMustChange` at delivery artifacts (`STATUS.md`, `.DONE`) when source code is already on `main`, and document the pre-land in **## Amendments** (see SP-358/SP-359). Do not start the batch until the contract matches how the task will actually land.

Authoring guidance: [create-spine-tasks skill](../../skills/create-spine-tasks/SKILL.md) and [upstream-execution-workflow.md](./upstream-execution-workflow.md).

#### Fail-closed contract checks (issue [#309](https://github.com/beettlle/pi-spine/issues/309), SP-867)

Contract evidence checks are **fail-closed**: when evidence cannot be gathered, the check fails — it never passes on missing data. Two behaviors matter when authoring and diagnosing contracts.

**`artifactsMustExist` traversal and glob rules:**

| Rule | Behavior |
|------|----------|
| `..` patterns rejected | Artifact patterns containing `..` — or that resolve outside the lane worktree — are rejected, both at `spine tasks validate` time and again at final contract verify. Artifact paths must stay inside the worktree; probe targets cannot escape the lane. |
| `**` globs match subtrees | A pattern containing `**` matches files **under** the intended tree — e.g. `tests/batch/**` matches `tests/batch/contract-exec.test.mjs`. The pattern is never read as a literal `**` directory segment. |
| Plain paths | Non-glob patterns check existence of the path relative to the worktree root, as before. |

On failure the journal records `Contract artifactsMustExist: missing <pattern>`. Author patterns relative to the repo root and never escape the worktree with `..` — list an in-scope deliverable path (or a `dir/**` glob for "everything under `dir`") instead.

**`fileScopeMustNotChange` fails closed when git fails (#361 — SP-867 / SP-951):**

Changed-file evidence comes from `git diff --name-only HEAD` (plus the committed lane diff). Since SP-951 (#361) the probe returns the shared tri-state `CheckResult`: a failed or timed-out git probe is **`unknown`** — neither a pass nor a fail — and only an explicit `pass` (git answered; the list is trusted) counts as evidence. The probe never yields a silent empty list: a `fail` or `unknown` outcome fails the File Scope checks closed. Before SP-867, a failed diff silently produced an empty list, so must-not-change passed on no evidence (fail-open); [#309](https://github.com/beettlle/pi-spine/issues/309) closes that hole. `fileScopeMustChange` stays fail-closed the same way — an unknown diff can never satisfy a must-change pattern either.

**Journal + diagnosis:** each uninspectable probe site appends a `check.unknown` event to the batch journal with payload `{ check: "contract.change_list", site, error }` — `site` is `uncommitted` (working-tree diff) or `committed` (must-not-change range diff; only armed when must-not-change patterns are declared) and `error` cites the git failure, e.g. `git diff --name-only HEAD timed out after 30s`. `check.unknown` means **"could not verify"**, not "no changes": treat it as a git-health problem, not a scope violation or a pass. Fix git state in the lane worktree (`.worktrees/spine-<batchId>/lane-N/`) — index lock, detached/broken HEAD, git binary availability — then `spine batch retry <taskId>`. A `fileScopeMustNotChange` failure whose messages cite the git diff failure (rather than `forbidden change <file>`) is the same git-health problem surfaced at verify time. Gate auto-approval blocks on unknown evidence the same way — see [Unknown required evidence (#361 — SP-930)](#unknown-required-evidence-361--sp-930).

### 2.4 Matrix tasks (parametric sub-lanes)

A matrix task fans out one `PROMPT.md` into **parallel sub-lanes**, one per row of a `## Matrix` table. Each row supplies its own parameter values, and `{matrix.<column>}` placeholders in the contract and steps are substituted per row. Matrix tasks are useful for running the same procedure against multiple targets (environments, files, test targets) without copying the PROMPT.

#### Matrix syntax

Add a `## Matrix` section after the front matter. It is a markdown table whose columns are parameter names and whose rows are parameter sets. If the first column is named `run_id`, its value is used as the row identifier; otherwise the row values are joined with underscores.

```markdown
## Matrix

| run_id | target_region | image_tag |
|--------|---------------|-----------|
| us_east | us-east-1 | v1.2.3 |
| eu_west | eu-west-1 | v1.2.3 |

## Contract

| Field | Value |
|-------|-------|
| testCommand | `scripts/deploy-{matrix.target_region}.sh {matrix.image_tag}` |
| runCommand | `scripts/deploy-{matrix.target_region}.sh {matrix.image_tag}` |
| fileScopeMustChange | `spine-tasks/{taskId}/STATUS.md` |

## Steps

### Step 1: Deploy to {matrix.target_region}

- [ ] Run `scripts/deploy-{matrix.target_region}.sh {matrix.image_tag}`
- [ ] Verify the deployment in {matrix.target_region}
```

#### Substitution rules

- Placeholder syntax: `{matrix.<column>}` only. `<column>` matches letters, digits, underscores, and hyphens (e.g. `{matrix.run_id}`, `{matrix.target_region}`).
- Placeholders are substituted in string contract fields and step bodies (`testCommand`, `runCommand`, `fileScopeMustChange`, `fileScopeMustNotChange`, `artifactsMustExist`).
- **LLM rows receive a fully substituted PROMPT** (#232, SP-742): before the row worker starts, the engine substitutes `{matrix.*}` across the entire `PROMPT.md` served in the row worktree — steps, contract table, File Scope paths, and mission text — using the same fail-loud engine as the contract fields. An unknown `{matrix.X}` reference fails the row before the worker spawns.
- Substitution is **fail-loud**: a `{matrix.X}` reference whose column is absent from the row throws a parse error before the sub-lane runs. A placeholder that reaches substitution with no row at all also fails.
- Non-matrix tasks are unchanged — if no row is supplied, `applyMatrixRowToContract` returns the contract verbatim.

#### Matrix row environment variables

Every row process — execute shells and LLM row workers alike — also receives Slurm/K8s-style matrix index environment variables (#229, SP-751), so existing HPC/CI scripts can be ported without string substitution:

| Variable | Value |
|----------|-------|
| `SPINE_MATRIX_JOB_ID` | Parent matrix task id (e.g. `SP-100`) |
| `SPINE_MATRIX_TASK_ID` | Row id (`run_id` value or derived) |
| `SPINE_MATRIX_TASK_INDEX` | 0-based index of the row in the matrix |
| `SPINE_MATRIX_TASK_COUNT` | Total number of rows |
| `JOB_COMPLETION_INDEX` | Alias of `SPINE_MATRIX_TASK_INDEX` for Kubernetes indexed-job scripts |

Contract `runCommand` / `testCommand` values refuse `$` (#268), so consume the variables from a helper script rather than inline expansion:

```markdown
| Field | Value |
|-------|-------|
| runCommand | `sh scripts/run-row.sh` |
```

```sh
# scripts/run-row.sh — reads the matrix row identity from its environment
case "$SPINE_MATRIX_TASK_INDEX" in
  0) target=us-east-1 ;;
  1) target=eu-west-1 ;;
esac
"./deploy.sh" "$target" > "out/${SPINE_MATRIX_TASK_ID}.txt"
```

#### Row value guard and timeouts (#297, SP-783)

Row values flow into the row command through `/bin/sh -c`, so the engine re-checks the **substituted** command right before spawn — a clean template can still become unsafe through substitution:

- A row value that introduces `$`, backticks, `;`, `|`, `||`, or a lone `&` **fails the row before spawn** — the shell never sees it. `&&` chains remain allowed. The row fails with `matrix row command refused before spawn: row '<rowId>' substitutes to a command containing …` (journalled as `matrix.sub_lane.failed`). Fix the row value in the `## Matrix` table, then `spine batch retry 'SP-X[rowId]'`.
- Every row command is bounded in time: it times out after **10 minutes** by default (600 000 ms) and resolves with exit code **124** and a `matrix row command timed out after <N>ms` output line; the row's whole process tree is terminated (SIGTERM, then SIGKILL). Set `SPINE_MATRIX_ROW_TIMEOUT_MS` (positive integer milliseconds) to override; an invalid or absent value falls back to the default.
- Row output kept in memory is capped: only a bounded tail of at most 256 KiB is retained. When bytes were dropped, the output is prefixed with a `[… N bytes truncated …]` marker.

#### Plan output and sub-lane naming

The planner treats a matrix task as a **single task** — `spine plan` shows the parent task on one lane, not per-row sub-lanes:

```text
Wave 0
  lane-1: SP-100  deploy to multiple regions (matrix: us_east, eu_west)
```

Row fan-out happens only in the engine at run time (see [Concurrency](#concurrency-and-failure-behavior) below). Plan output still shows one parent line; first-class row scheduling (#228, SP-697/SP-698) makes each row a real lane-pool occupant at run time without changing the `spine plan` shape.

#### Concurrency and failure behavior

- `spine status` (and `--diagnose`) lists each row under the parent as `Matrix rows (SP-X):` with `rowId: status` (#230, SP-752). JSON status includes `signals.tasks[].matrixRows` when present. Journal events remain `matrix.sub_lane.started/completed/failed`.
- The parent task succeeds only if **all non-canceled rows** succeed. If any row fails, the parent task fails with `matrix_sub_lane_failed:<rowIds>` and the failing row IDs are surfaced in the diagnosis.
- **Per-row retry / cancel** (#230, SP-752): `spine batch retry 'SP-X[rowId]'` resets one `failed` row without re-running succeeded siblings; `spine batch skip 'SP-X[rowId]'` cancels one row (`canceled`). Plain `spine batch retry SP-X` / `skip SP-X` still operate on the whole matrix. Pause the batch first when phase is `running`.
- Rows are scheduled as **first-class lane occupants** (#228, SP-697/SP-698; supersedes the SP-690 nested throttle). The parent matrix task holds **no** lane slot while its rows run: each active row acquires a slot from the global pool sized `lanes.maxParallel`, competing with sibling lane tasks, so global in-flight workers never exceed `lanes.maxParallel`. The acquired slot number is the row's lane identity — each row gets its own git worktree (`lane-{n}-{parentTaskSlug}-{rowSlug}`), so row output is isolated and then merged back into the lane branch.
- **Per-matrix throttle** (#229, SP-751): an optional Contract field `matrixMaxParallel` (positive integer) caps how many rows of this matrix run at once — the Slurm `--array=0-15%4` analog. The effective row concurrency is `min(matrixMaxParallel, lanes.maxParallel)`: a matrix can narrow its share of the global pool but never widen it, and global `lanes.maxParallel` semantics are unchanged. The parsed throttle and effective limit are journaled on `matrix.task_started` as `matrixMaxParallel` / `rowConcurrency`.
- A failing row's worktree is cleaned up; the remaining rows finish (or are aborted) before the parent is marked failed.

> **Superseded: SP-690 nested throttle.** The interim `max(1, maxParallel - 1)` row cap (SP-690 / #227) reserved the parent lane's slot and under-utilized the pool at higher parallelism. First-class row scheduling (#228) replaces it: the parent releases its slot and rows compete for the global pool alongside sibling lanes, so the pool is fully utilized and the in-flight invariant holds at any `lanes.maxParallel`.

#### Caveats

- **Execute-type rows are fully substituted and tested.** For `Type: execute` matrix tasks, the engine substitutes `runCommand` (or `testCommand`) and runs the shell command in each row worktree.
- **LLM-type rows are fully substituted** (#232, SP-742): each row's worker receives a row-substituted `PROMPT.md`, and the row journals `matrix.sub_lane.prompt_served` with the served document's sha256, so per-row substitution is verifiable instead of assumed. Substitution scaffolding is never committed — the row branch carries only worker output, and the authored packet keeps its placeholders.
- **Rows must write row-distinct outputs.** Row branches merge back into the lane (SP-697), so outputs shared across rows are safe only when their content is identical (e.g. stub `STATUS.md` delivery). Two rows concurrently writing *different* content to the same path will conflict at the row→lane merge; scope `fileScopeMustChange` / outputs per row (`out/{matrix.run_id}.txt`).
- **Planner packing:** the planner treats a matrix task as a single task. `buildPlan` does **not** expand `## Matrix` rows into virtual `SP-X[rowId]` sub-lanes — SP-690 (#227) reverted the SP-689 plan-time expansion that exposed virtual row IDs to the batch engine before it could schedule them (causing `task_not_found`). **#226 is closed as superseded by #228:** first-class row scheduling is run-time lane-pool fan-out under the parent task ID (SP-697/SP-698). Re-propagating matrix fields through `buildPlan` without engine virtual-ID consumption still fails matrix E2E with `task_not_found` (verified SP-696 / batch `20260806T184913`). Plan output shows one parent line; row parallelism is an engine concern.
- **Deferred follow-ups:** `maxFailedIndexes` partial-failure tolerance (#231) remains deferred. Per-row status / retry / cancel (#230) shipped in SP-752 (see Concurrency and failure behavior above). Matrix environment variables and the `matrixMaxParallel` throttle (#229) shipped in SP-751 (see the row environment and throttle sections above). Full PROMPT-body substitution for LLM rows (#232) shipped in SP-742 (see the substitution rules above). The default parent success policy is that all non-canceled rows succeed.
- Matrix tasks are best for **deterministic, scoped** automation. Avoid large matrix tables that exceed your machine's parallel capacity or produce overlapping file-scope changes across rows.

### 2.5 Execution-only tasks (Type: execute)

An execution-only task bypasses the LLM worker and runs a shell command directly in the lane worktree. Use it for deterministic steps that do not need reasoning, planning, or code review: CI checks, generated-file refreshes, deployment scripts, or mechanical validation.

#### Frontmatter syntax

Set `Type: execute` in the task frontmatter. The default type is `llm`.

```markdown
# Task: SP-101 — Regenerate API client stubs
**Created:** 2026-07-19
**Size:** S
**Type:** execute

## Contract

| Field | Value |
|-------|-------|
| runCommand | `npm run generate-api-client && git diff --stat` |
| testCommand | `npm run typecheck` |
| fileScopeMustChange | `src/api-client/**` |

## Steps

### Step 1: Generate and verify

- [ ] Run the generation command
- [ ] Confirm changed files are in `src/api-client/`
```

#### Execution behavior

- The engine reads `runCommand` from the Contract. If `runCommand` is missing, it falls back to `testCommand`.
- The command is executed via `/bin/sh -c` inside the lane worktree, with the same environment as an LLM worker subprocess.
- **Exit 0:** the engine touches `.DONE` for the task and marks it succeeded (subject to contract verification).
- **Non-zero exit, hang, or crash:** the task fails normally and is reported as `needs_retry`.
- The command's stdout/stderr are captured in the worker output log for the lane.

#### When to use execution-only vs. LLM tasks

| Use execution-only | Use LLM |
|--------------------|---------|
| Deterministic scripts (`npm run generate`, `scripts/lint.sh`) | Design, refactoring, or reasoning about code |
| Deployment / provisioning against known targets | Tasks requiring planning or cross-file judgment |
| Mechanical validation that already has a CLI | Tasks that need step-by-step STATUS checkpointing |
| Matrix rows with simple shell commands | Matrix rows requiring agent adaptation per row |

#### Lane isolation and contract verification still apply

- The task still runs in its own lane worktree, still respects `lanes.maxParallel`, and still participates in dependency waves.
- `fileScopeMustChange`, `fileScopeMustNotChange`, and `testCommand` Contract verification still run at the end of the task.
- The execution-only path does **not** run plan, code, or final review phases. It is a direct command runner with the same delivery and merge semantics as an LLM task.
- If the command needs secrets, load them from the environment exactly as you would for a CI script; pi-spine does not inject extra credentials beyond the shell environment.

#### Execution-only with matrix tasks

Combine `Type: execute` with `## Matrix` to run the same shell command across many parameter sets in parallel. The engine substitutes `{matrix.<column>}` into `runCommand` per row and runs each row in its own worktree. This is the most tested and deterministic matrix path.

```markdown
## Matrix

| run_id | target |
|--------|--------|
| prod_a | production-a |
| prod_b | production-b |

## Contract

| Field | Value |
|-------|-------|
| runCommand | `scripts/promote.sh {matrix.target}` |
| fileScopeMustChange | `spine-tasks/SP-102/STATUS.md` |
```

**Environment overrides** (optional, FR-CFG-04):

```bash
SPINE_TASKS_ROOT=alt-tasks spine plan pending
SPINE_MAX_LANES=2 spine batch start pending
spine settings show lanes.maxParallel   # shows env vs file source
```

---

## 3. Start and monitor

### Start a batch

Detached by default — the CLI returns while the engine runs in the background.

```bash
spine preflight

# Single task (recommended for implementation work)
spine batch start TP-012

# Pending backlog (tasks without .DONE or .SUPERSEDED) — prefer IDs from plan output
spine plan pending
spine batch start pending

# Board selection — tracker label/milestone → pending task IDs (SP-889 / #386, from a checkout; provider defaults to GitHub)
node bin/spine-plan.mjs --issue-label wave-a --print-ids
spine batch start $(node bin/spine-plan.mjs --issue-label wave-a --print-ids)

# Multi-task (one wave, disjoint file scopes)
spine batch start TP-043 TP-045 TP-046

# Preview only
spine batch start TP-012 --dry-run

# Foreground engine (blocks until batch ends)
spine batch start TP-012 --attached

# Do not paste stale plan IDs for superseded parent tasks (.SUPERSEDED marker).
# Batch start rejects them; use child replacement IDs from the marker or `spine plan pending`.
# Deliberate rerun only: spine batch start SP-257 --force-superseded
```

**Stub workers** (CI, no real `pi`):

```bash
SPINE_WORKER_STUB=1 spine batch start <task-id>
```

**Production test-hook policy (#318):** production code under `src/` and `bin/` does not honor `SPINE_TEST_*` environment hooks. Tests exercise failure paths through injected, test-only seams instead; `tests/arch/no-test-hooks.test.mjs` prevents those hooks from returning to production. The supported `SPINE_WORKER_STUB` and `SPINE_REVIEW_STUB` switches are separate from this policy.

#### Board selection: tracker label/milestone → pending task IDs (SP-889 / #386)

Map open issue-tracker issues (GitHub provider by default) to pending spine task IDs through each task's Mission `Closes #N` / `Partial #N` links (the shared SP-887 parser — the same links [issue sync on land](#44-issue-sync-on-land-opt-in-383) close on integrate):

```bash
# From a checkout (PATH global `spine plan` router does not forward board flags yet — see note)
node bin/spine-plan.mjs --issue-label wave-a --print-ids        # → SP-901,SP-906
node bin/spine-plan.mjs --issue-label wave-a --milestone v2.35  # union of both filters + hints
node bin/spine-plan.mjs --milestone "v2.35" --json               # structured selection

# Pipe straight into plan / batch start
spine plan "$(node bin/spine-plan.mjs --issue-label wave-a --print-ids)"
spine batch start $(node bin/spine-plan.mjs --issue-label wave-a --print-ids)
```

Semantics:

| Rule | Behavior |
|------|----------|
| Issue pool | **Open** tracker issues only (`gh issue list --state open` for the default GitHub provider, one call per selection, no poller) |
| Multiple `--issue-label` values | Any-match (union of label boards) |
| Label + milestone together | Union: issue matches the label **or** the milestone (title case-insensitive, or number) |
| Task match | Task is selected when its PROMPT Mission links a board issue via `Closes`/`Partial` |
| Pending filter | Tasks with `.DONE` or `.SUPERSEDED` are never selected |
| Output | Comma-separated ID list (`--print-ids` for raw, default adds usage hints), both accepted by `spine plan` / `spine batch start` scope parsing |

Requires the tracker provider CLI authenticated for the target repo (`gh auth status` for the default GitHub provider); failures print a `Suggested:` remediation line.

**Non-goals (by design):** board selection never starts a batch, never mutates issue state, and never polls — it resolves once, prints, and exits. Re-run it when the board changes.

**Router note:** the flags live in `bin/spine-plan.mjs`. The global `spine plan` router (`bin/spine-cli/plan.mjs`) drops unknown flags today, so run board selection from a checkout via `node bin/spine-plan.mjs` (see [PATH / `npm link` / checkout CLI](#path--npm-link--checkout-cli)). Forwarding the flags from the router shim is a one-line follow-up.

#### Stub batch delivery (issue #67, SP-408)

Stub mode (`SPINE_WORKER_STUB=1`) runs `bin/spine-worker-runner.mjs --stub`, which writes `.DONE` but does **not** implement application code. Lane commit still enforces `fileScopeMustChange` via `verifyStubFileScopeMustChange` ([SP-349](https://github.com/beettlle/pi-spine/issues/33) / [#40](https://github.com/beettlle/pi-spine/issues/40)) — stub workers must produce a diff on every contracted path or lane commit fails with `Stub worker completed without required file-scope changes`.

**Auto STATUS delivery (SP-408):** When `## Contract` `fileScopeMustChange` is **delivery-only** (only `spine-tasks/<id>/STATUS.md`, `.DONE`, or task-folder delivery globs such as `spine-tasks/<id>/**`), the stub runner calls `writeStubDeliveryStatusIfNeeded` **before** writing `.DONE`. It updates `**Current Step:**` and `**Status:**` in `STATUS.md` (or appends a minimal completion block). Contracts that list only `.DONE` rely on the existing `.DONE` write — no STATUS touch.

| `fileScopeMustChange` scope | Stub runner behavior |
|-----------------------------|----------------------|
| Delivery-only (`STATUS.md`, `.DONE`, `spine-tasks/<id>/**`) | Auto-writes STATUS when required; writes `.DONE` |
| Implementation paths (`src/**`, `bin/**`, `tests/**`, …) | **No auto-touch** — lane commit fails unless the stub or operator changes those files |
| Mixed delivery + implementation | Treated as implementation — manual lane work or real `pi` worker required |

**Pre-landed implementation (issue #56, SP-373):** When implementation was already merged to `main` before the batch runs, amend `PROMPT.md` **## Contract** to point `fileScopeMustChange` at delivery artifacts (`STATUS.md`, `.DONE`) and document the pre-land in **## Amendments** (see [§2.3 Pre-landed implementation warning](#pre-landed-implementation-warning-issue-56)). SP-373 satisfies pre-landed **implementation** paths at verify time when `testCommand` and artifacts pass — it does not replace stub STATUS delivery for amended delivery-only contracts. Preflight warns on stale implementation scope ([SP-374](https://github.com/beettlle/pi-spine/pull/374)).

**Idempotent tasks on consumer base (issue #105, SP-462):** When a task's `fileScopeMustChange` path already exists on the batch base branch and the lane has zero diff for that path (no-op after a prior integration on the consumer base), contract verification treats the scope as satisfied — the worker only needs delivery artifacts and a passing `testCommand`. This complements SP-373 pre-landed detection (paths changed on base *after* the task PROMPT was introduced). Regression: `tests/batch/contract-base-satisfied.test.mjs`.

**Operator recovery when stub delivery is insufficient:**

1. Confirm contract scope in `PROMPT.md` — delivery-only vs implementation.
2. For implementation tasks in stub batches, either run a real `pi` worker (`unset SPINE_WORKER_STUB`) or manually edit scoped files + `STATUS.md` in the lane worktree before retry.
3. `spine batch retry <taskId>` then `spine batch resume` after lane worktree fixes.

Regression coverage: `tests/batch/stub-runner-delivery.test.mjs`, `tests/batch/contract-stub-delivery.test.mjs`.

**Real pi workers:**

```bash
unset SPINE_WORKER_STUB   # or SPINE_WORKER_STUB=0
spine batch start <task-id>
```

**Worker pi JSON streaming (issue #422):** `bin/spine-worker-runner.mjs` consumes `pi --mode json` stdout/stderr asynchronously instead of buffering the whole session with `spawnSync`. It retains only bounded trailing diagnostics (`lanes.workerOutputMaxBytes`) and parses provider usage incrementally into `spine-tasks/<task-id>/worker-usage.json`. Long sessions therefore do not die solely because total NDJSON output crossed a fixed buffer. There is no `WORKER_PI_JSON_MAX_BUFFER` session cap or environment knob. `workerOutputMaxBytes` limits diagnostic output only; it does not limit how much pi may emit or discard trailing usage records. If the OS still reports `ENOBUFS`, retry with noisy pi extensions disabled and report the worker output log if it persists. `ENOSPC` / `EDQUOT` failures report an explicit free-disk-space / filesystem-quota recovery hint. This worker stream is separate from the Contract verify `maxBuffer` (#86).

**pi-web-access extension conflicts (issue #104):** When both `npm:pi-web-access` and a local dev checkout appear in `~/.pi/agent/settings.json`, pi may fail worker spawn with `Tool "web_search" conflicts with …`. Batch workers pass **`pi -ne`** only when `spine doctor` detects duplicate pi-web-access sources (so Cursor provider extensions still load when there is no conflict). `spine doctor` warns when duplicate pi-web-access sources are detected. Fix: `pi remove npm:pi-web-access -l` or remove the local path entry — keep only one source. Worker output logs append an actionable hint when spawn fails with extension tool conflicts.

**Contract verify vs reviewer failure (issue #85):** When final `contract.verified` fails (`ok: false`), the engine records **`contract_failed`** (not `review_exhausted`) and does **not** re-run the worker or consume `maxFinalAttempts`. Journal includes `contract.failed`; run-metrics uses `failureKind: contract`. Edit `PROMPT.md` `testCommand` / scope, then `spine batch retry <id>`.

**Packet refresh on retry (issue #378):** `spine batch retry <taskId>` copies `PROMPT.md` from the project tasks root into the lane task folder before the task re-runs, so a contract / `testCommand` / File Scope fix authored on base reaches the next worker run (the worker, contract verify, and final review all read the lane-worktree copy, which previously kept what the failed run saw). The refresh is committed in the lane worktree with a pathspec limited to the packet file, so uncommitted lane product work from the failed run stays untouched; the journal records `task.packet_refreshed` (or `task.packet_refresh_failed` if the copy errored — the retry itself still succeeds). `STATUS.md`, `.DONE`, and `.reviews/` are never overwritten, and retry skips the refresh silently when the base and lane copies already match. Manual `cp` of the fixed packet from the project tasks root into the lane worktree remains a valid interim fix on versions without this behavior.

### Worker backend default (FR-SHIP-09)

**Default:** `lanes.workerBackend: subprocess` — lane workers spawn `pi -p` via `bin/spine-worker-runner.mjs`. This is the validated production path ([stub-free dogfood](../compatibility/stub-free-dogfood-report.md)).

| Backend | Config | When to use |
|---------|--------|-------------|
| **subprocess** (default) | `lanes.workerBackend: subprocess` or omit key | All routine batches; real-pi and attached-first workflows |
| **agentSession** (opt-in) | `spine settings set lanes.workerBackend agentSession` | Single- or multi-lane in-process `createAgentSession` runs with per-session lane-bound tools; matrix packets still require subprocess; requires `@earendil-works/pi-coding-agent` peer |

**Rules:**

- `agentSession` worker tools (`spine_report_progress`, `spine_review_step`, and gate requests) resolve lane/task identity from per-lane session context, not shared `process.env`. Multi-lane batches are allowed only with that isolation in place; matrix packets remain fail-closed because matrix `extraEnv` still uses shared process state.
- `SPINE_WORKER_STUB=1` **always** forces the subprocess stub — never agentSession (CI / tests).
- Reviewers remain subprocess (`review.mjs`) regardless of worker backend until a future reviewer backend ships (spike blocker B1).
- Before first agentSession batch: `npm install @earendil-works/pi-coding-agent`, `spine doctor`, then `./scripts/stub-free-dogfood.sh --agent-session`.
- Promotion to default requires land-loop dogfood sign-off — see [agent-session dogfood report](../compatibility/agent-session-dogfood-report.md) (SP-219 decision: **subprocess remains default**).

`spine doctor` reports the effective worker backend (subprocess default or opt-in agentSession with peer check). `spine preflight` includes doctor — confirm the worker backend line before starting a batch.

### Agent model pins (pi inheritance vs spine-config)

Spine passes `pi --model` and `pi --thinking` from `.spine/spine-config.json` when `agents.worker.model` / `agents.reviewer.model` are set and **not** `inherit` (SP-232). Reviewers already honored pins; workers now do too.

**Reviewer extension isolation (v2.27.1 / #334):** reviewers spawn with `pi -ne` (`--no-extensions`) by default, so installed pi packages cannot rewrite the context a reviewer model sees. Workers are unchanged — they already spawn isolated. To opt out and load user extensions in reviewers, set `agents.reviewer.loadUserExtensions` to `true` (also valid per profile as `agents.profiles.<name>.reviewer.loadUserExtensions`):

```bash
spine settings show agents.reviewer.loadUserExtensions   # unset or false → isolated (pi -ne)
spine settings set agents.reviewer.loadUserExtensions true
spine doctor   # warns when loaded packages register context-rewriting hooks
```

| `agents.*.model` | Worker/reviewer behavior |
|------------------|--------------------------|
| `cursor/auto` (greenfield default after `spine init`) | Explicit pin — batch agents use Cursor auto, not pi's global default |
| `inherit` | Opt-in — pi uses global `defaultProvider` / `defaultModel` from `~/.pi/agent/settings.json` (project `.pi/settings.json` overrides) |
| Other provider/id | Passed verbatim to `pi --model` |

**Use canonical pi model ids, not TUI display labels.** Pi's model picker shows labels like `gemini-3.1-pro-preview [google]`; spine-config and `pi --model` require the canonical id `google/gemini-3.1-pro-preview` from `pi --list-models`. `spine settings set` normalizes display labels when they match a listed model; `spine doctor` fails when pins use display labels or unknown ids.

```bash
pi --list-models | rg gemini
spine settings set agents.reviewer.model google/gemini-3.1-pro-preview
spine doctor   # agent model ids (canonical) must pass before real-pi batches
```

**Why pin by default:** Real-pi stress batches (2026-06-12) used `inherit` while pi's global default was **lmstudio** (`pi-lmstudio` → `http://127.0.0.1:1234`). `spine doctor` "model provider configured" showed the first listed model (`cursor/auto`), but lane workers inherited LM Studio and failed with unloaded models or missing MLX backends.

**Operator checklist before real-pi batches:**

```bash
spine settings show agents.worker.model
spine settings show agents.reviewer.model
spine doctor   # warns when inherit + pi defaultProvider lmstudio
spine doctor   # fails when inherit + non-cursor provider lacks valid credentials (SP-460 / #97)
```

When `agents.*.model` is `inherit` and pi's `defaultProvider` is a cloud API provider (not `cursor` or `lmstudio`), `spine doctor` probes that provider's credentials with `pi --list-models` and a lightweight `pi -p` auth check. Missing or rejected credentials (401 / `authentication_error`) fail doctor before batch start — the same failure mode that otherwise appears only in worker logs. Remediation: `pi login` or refresh provider API keys, or pin explicit models:

```bash
spine settings set agents.worker.model cursor/auto
spine settings set agents.reviewer.model cursor/auto
```

**Opt into inheritance** (interactive pi session parity):

```bash
spine settings set agents.worker.model inherit
spine settings set agents.reviewer.model inherit
```

Only use `inherit` when you intentionally want batch workers to follow your pi TUI model selection.

#### Release cycles: scope approval, one pin, push after land loop

For **curated release cycles** (see [spine-release-operator](../../skills/spine-release-operator/SKILL.md)), the policy is stricter than per-batch pinning:

- **Scope approval is a hard gate before execution (Phase 4).** Do not start release execution without a recorded `Operator approved scope: yes` in the release manifest. v2.12.1 started Phase 4 without it (F1).
- **Pin one worker for the release.** Do not mid-release-edit `.spine/spine-config.json` agent pins while a batch is running or integrated work is unpublished. Quota/403 aborts and launch storms are not reasons to swap models mid-release — escalation into quota-starved providers made v2.12.1 worse (F7). Escalate only on content/contract failure; record any override in the manifest first ([#248](https://github.com/beettlle/pi-spine/issues/248)).
- **Push/sync `main` after each land loop** when remote publish is the goal — v2.12.1 drifted 24 commits ahead of `origin` (F8). Post-integrate `release:check` green is the precondition ([#249](https://github.com/beettlle/pi-spine/issues/249)).

**Quota-risk advisory (shipped):** the `spine doctor`/preflight quota-risk escalate warning ([#251](https://github.com/beettlle/pi-spine/issues/251), shipped by SP-700) is live: `spine doctor` surfaces `ok: true, warning: true` when escalate/hard worker pins target quota-constrained pools without headroom evidence, or when recent run-metrics show launch-storm/quota-abort patterns. The warning is advisory only — it never fails preflight and is not a reason to change pins mid-release; the one-pin rule above ([#248](https://github.com/beettlle/pi-spine/issues/248)) remains the governing policy.

Full release-phase procedure: [spine-release-operator/SKILL.md](../../skills/spine-release-operator/SKILL.md). Post-mortem: [`docs/release/post-mortem-v2.12.1.md`](../release/post-mortem-v2.12.1.md) §§F1/F7/F8. Publish-gate notes (git-ai `refs/notes/*` mutating-help snapshots, `pi-coding-agent` 1.5.2 peer bump): [`docs/release/npm-publish.md`](../release/npm-publish.md).

**Shipping a consumer repo with colocated spine?** Control-plane paths (`.spine/`, `spine-tasks/`, `.worktrees/`, `.review/`) ship in source archives and npm packages unless stripped — see [bootstrap checklist § Release hygiene for colocated installs](bootstrap-checklist.md#release-hygiene-for-colocated-installs).

### Cross-model PROMPT authoring (issue #84)

When worker and reviewer use **different models** (e.g. worker `cursor/auto`, reviewer `google/gemini-3.1-pro-preview`), PROMPT and Contract shape directly affect review outcomes. The most common cross-model failure pattern is `review_exhausted` / `contract_failed` caused by broad `testCommand` or missing reviewer context — not code quality rejection.

**Scoped `testCommand`:** Lane worktrees are not identical to the developer checkout. Pre-existing full-suite failures, missing assets, and Flutter/monorepo pollution cause unscoped `testCommand` to fail at final contract verify even when targeted tests pass. Prefer scoped commands that match the PROMPT Testing step:

| Avoid | Prefer |
|-------|--------|
| `` `flutter test` `` or `` `npm test` `` (full suite) | `` `flutter test test/unit/services/foo_test.dart` `` |
| `` `npm test` `` without verifying lane compatibility | `` `npm test -- tests/feature.test.mjs` `` |
| Docs-only tasks with implementation test command | `` `true` `` |

See [contract-template.md § Cross-model authoring](../../skills/create-spine-tasks/references/contract-template.md#cross-model-authoring-worker--reviewer) for the full `testCommand` decision table.

**Self-contained PROMPT:** Cross-model reviewers spawn as **fresh sessions** (FR-REV-04) with no memory of the worker session. They receive a bounded rule subset via `profile.reviewer.*` (FR-REV-08) — not `referenceDocs`, not worker execution rules, and limited to a 16 KiB rule cap. Place acceptance criteria, spec references, and "done means" in PROMPT `## Mission`, `## Contract`, and step checkboxes. Do not assume the reviewer read domain plans or `referenceDocs` unless quoted in PROMPT.

**Reviewer context preview:**

```bash
spine rules select --role reviewer --review-type plan --task SP-042
spine rules select --role reviewer --review-type code --task SP-042
```

**Related engine issues:** [#78](https://github.com/beettlle/pi-spine/issues/78), [#80](https://github.com/beettlle/pi-spine/issues/80) (lane worktree setup hook and analyzer hygiene). **Flutter repos:** see [Flutter lane worktree guide](./flutter-worktree-guide.md) for gitignored pubspec assets, `worktreeSetupHook` symlinks, scoped `flutter analyze`, and the hook template copied by `spine init` to `scripts/spine-worktree-setup-flutter.sh` ([#80](https://github.com/beettlle/pi-spine/issues/80) / SP-459).

### Retry on another profile (`--profile`) and escalation policy

Closes [#340](https://github.com/beettlle/pi-spine/issues/340) (SP-836). A task that failed on content can be retried on a stronger `agents.profiles` entry:

```bash
spine batch retry SP-123 --profile hard      # manual: run the retry on profile "hard"
spine batch retry SP-123 --no-escalate       # skip agents.escalatePolicy for this retry only
```

**Eligible failure classes** (`ESCALATION_ELIGIBLE_CLASSES`): only `contract_failed` and `review_exhausted` — content/contract failures a stronger model can plausibly fix. Every other class (`provider_quota_exhausted`, `provider_overloaded`, `launch_failed`, stall/orphan classes, `review_blocked`, reviewer spawn/timeout/provider errors) is ineligible.

- `--profile <name>` on an ineligible class exits 1: `--profile is for content/contract failures; <class> is a provider/infra failure — use agents.quotaFallbackProfile or retry without --profile`. An unknown profile exits 1 and lists the defined profiles. `--profile` applies to whole-task retry, not `SP-X[rowId]`.
- **Automatic escalation:** when `agents.escalatePolicy.enabled` is `true`, `agents.escalatePolicy.toProfile` names a defined profile, and the previous class is eligible, a plain `spine batch retry <taskId>` sets the override to `toProfile`. It is a no-op when that profile is already set, and `--no-escalate` skips it. Escalation happens only when you run retry — the engine never retries on its own.
- The override is stored as `task.profileOverride`, survives later retries, and takes precedence over the PROMPT `**Profile:**` header and `agents.activeProfile` for the worker (and the per-task reviewer pairing). The journal's `task.retry_requested` payload carries `profileOverride` and `escalation` (`"manual"`, `"auto"`, or `null`).

```bash
spine settings set agents.escalatePolicy.enabled true
spine settings set agents.escalatePolicy.toProfile hard
```

**Quota and 403 failures never escalate.** Provider quota exhaustion, 403s, overload, and launch storms are provider/infra failures (#248, #329): a more expensive model does not fix them and spends more of the scarce pool. They use quota fallback (`agents.quotaFallbackProfile`) or a plain retry without `--profile`.

### Reviewer profiles

Engine plan, code, and final reviews use a reviewer chosen **per task** (#355), not the batch-wide `agents.reviewer` block. The worker is unaffected.

**Precedence** (first candidate whose model is in a different family than the worker wins, per review type):

1. PROMPT header `**Reviewer Profile:** <name>`
2. `agents.profiles.<worker profile>.reviewerProfile`
3. `agents.reviewerProfile`
4. The merged `agents.reviewer` block

The worker profile is, in order: the active quota-fallback hop (when its exhausted pool is the pool of the task's worker model), the PROMPT `**Profile:**` header, then `agents.activeProfile`. After a quota hop to a Gemini worker, for example, the reviewer follows the fallback profile's `reviewerProfile`.

Each named profile supplies its pins in `agents.profiles.<name>.reviewer` (`model`, `thinking`, and optional `plan` / `code` / `final` overrides).

```bash
spine settings set agents.reviewerProfile claude-rev
# Per-profile `reviewerProfile` is edited in .spine/spine-config.json:
#   "agents": { "profiles": { "hard": { "reviewerProfile": "gemini-rev" } } }
spine doctor   # "reviewer model pins (per-type)" shows each worker → reviewer pairing
```

**Family rule.** Families are coarser than providers (`google/gemini-*` and `cursor/gemini-*` are both `gemini`; also `claude`, `glm`, `kimi`, `gpt`, `qwen`). A reviewer in the worker's family is skipped. Unknown families and `inherit` never conflict.

**Journal.** The engine writes `review.reviewer_resolved` once per task (`plan`, `code`, `final` pins, `warnings`). `review.started` carries `reviewerModel` and `reviewerThinking` (`null` means inherit).

**Recovery from `review.blocked`.** When no cross-family reviewer exists for a review type that will run, the engine journals `review.blocked` (`taskId`, `reviewType`, `reason`, `workerModel`, `reviewerModel`), spawns no reviewer, sets `exitReason` to `<type>_review_blocked`, and fails the task with classification `review_blocked`. Reasons: `same_model_family`, `unknown_reviewer_profile`. To recover:

1. Set `agents.profiles.<workerProfile>.reviewerProfile` or `agents.reviewerProfile` to a profile from another model family (or fix the profile name for `unknown_reviewer_profile`).
2. Run `spine doctor` and confirm the pairing no longer fails.
3. Retry the task: `spine batch retry <task-id>`.

### Hybrid model recipes (worker ≠ reviewer)

Closes [#210](https://github.com/beettlle/pi-spine/issues/210). Hybrid setups run the worker and reviewer on **different models** so you trade cost vs. quality deliberately instead of paying one model everywhere. Every recipe below reuses the same two knobs already covered in [Agent model pins](#agent-model-pins-pi-inheritance-vs-spine-config) — `agents.worker.model` and `agents.reviewer.model` — plus optional per-review-type overrides. Set them once, then start batches normally; the worker subprocess and reviewer subprocess each receive their own `pi --model` (and `pi --thinking`).

**Recipe selection:**

| Goal | Worker | Reviewer | When to use |
|------|--------|----------|-------------|
| **Cost saver** | cheaper / faster | stronger | Routine backlog and large waves — the reviewer is your quality backstop |
| **Quality first** | stronger | cheaper / faster | High-stakes refactors or novel code where review is mostly mechanical contract + convention checking |
| **Strong final only** | cheaper / faster | cheap for plan/code, strong for final | Maximize review throughput while keeping the final gate rigorous |

Use canonical pi model ids from `pi --list-models` (e.g. `cursor/auto`, `google/gemini-3.1-pro-preview`, `anthropic/claude-sonnet-4`). `spine doctor` fails on TUI display labels or unknown ids — see [Agent model pins](#agent-model-pins-pi-inheritance-vs-spine-config).

#### Recipe 1 — Cheap worker, strong reviewer (cost saver)

The worker does the bulk implementation on a fast, inexpensive model; a stronger model reviews every plan, code change, and the final contract. This is the most cost-effective hybrid — the reviewer catches what the cheaper worker misses.

```bash
# Worker: fast / cheap model for implementation
spine settings set agents.worker.model cursor/auto
# Reviewer: stronger model + high reasoning on every review pass (plan, code, final)
spine settings set agents.reviewer.model google/gemini-3.1-pro-preview
spine settings set agents.reviewer.thinking high

spine doctor   # both pins must resolve to canonical ids before a real-pi batch
```

#### Recipe 2 — Strong worker, cheap reviewer (quality first)

The strong model authors and self-checks the implementation; a cheaper model runs reviews as a mechanical contract + convention check. Use when implementation correctness is the priority and review rarely rejects on logic.

```bash
spine settings set agents.worker.model google/gemini-3.1-pro-preview
spine settings set agents.worker.thinking high
spine settings set agents.reviewer.model cursor/auto
spine settings set agents.reviewer.thinking low

spine doctor
```

#### Recipe 3 — Cheap plan/code review, strong final review

Per-review-type overrides win over the top-level pin: `agents.reviewer.{plan,code,final}.model` is checked first, then `agents.reviewer.model` (`agent-model-resolve.mjs`). Keep plan and code review cheap and fast, but spend the strong model only on the **final** review — the last gate before integrate. This maximizes review throughput without weakening the final decision.

```bash
spine settings set agents.worker.model cursor/auto

# Cheap, fast plan + code review
spine settings set agents.reviewer.plan.model cursor/auto
spine settings set agents.reviewer.code.model cursor/auto

# Strong model + high reasoning only on the final gate
spine settings set agents.reviewer.final.model google/gemini-3.1-pro-preview
spine settings set agents.reviewer.final.thinking high

spine doctor
```

Any unset `agents.reviewer.{plan|code|final}.model` falls back to `agents.reviewer.model`. Recipe 1 and Recipe 3 use the same engine path — Recipe 3 just narrows the strong model to the final review.

#### Before every hybrid batch

1. **Use canonical ids** — `pi --list-models` prints them; `spine doctor` fails on display labels. See [Agent model pins](#agent-model-pins-pi-inheritance-vs-spine-config).
2. **Confirm the pins resolved** — run `spine doctor`; it probes `inherit` providers and warns on mismatched ids.
3. **Scope `testCommand`** — cross-model reviewers spawn as fresh sessions, and an unscoped full-suite command is the most common `contract_failed` cause. See [Cross-model PROMPT authoring](#cross-model-prompt-authoring-issue-84) and [contract-template.md § Cross-model authoring](../../skills/create-spine-tasks/references/contract-template.md#cross-model-authoring-worker--reviewer) for the decision table.
4. **Self-contained PROMPT** — quote acceptance criteria and "done means" in `## Mission`, `## Contract`, and step checkboxes. The reviewer does not inherit the worker's `referenceDocs` or execution rules.

#### Inspecting what each role will run

```bash
spine settings show agents.worker.model
spine settings show agents.reviewer.model
spine settings show agents.reviewer.final.model   # empty → falls back to agents.reviewer.model

# Preview the bounded rule subset a cross-model reviewer receives
spine rules select --role reviewer --review-type final --task SP-042
```

### Orchestrator process model ([#98](https://github.com/beettlle/pi-spine/issues/98))

pi-spine is a **transparent orchestrator**: most CPU belongs to LLM workers (pi/Cursor), reviewers, and project harnesses (`testCommand`, `buildCommand`). Spine poll paths (reconcile, journal reads, dashboard SSE, attached milestone loops) should stay **idle-light** when lanes are not actively working.

| Layer | Should be heavy | Should be light |
|-------|-----------------|-----------------|
| pi / Cursor worker | ✅ | |
| Reviewer LLM session | ✅ | |
| `testCommand` / `buildCommand` | ✅ | |
| Batch engine reconcile | | ✅ |
| Dashboard status polling | | ✅ |
| Journal reads for milestones | | ✅ |
| Attached / sequence wait loops | | ✅ |

#### Expected node processes (normal vs leak)

| `ps` command pattern | Owner | Busy CPU expected? | Normal count |
|--------------------|-------|------------------|--------------|
| `pi`, `cursor`, agent harness | LLM worker / reviewer | Yes, while session runs | **≤ `lanes.maxParallel`** workers during an active wave, plus **0–1** reviewer subprocess per active review |
| `flutter test`, `npm test`, `go test`, … | Contract verify / PROMPT `testCommand` | Yes, during verify | Bursts per lane at contract verify — not spine orchestration |
| `spine.mjs batch`, `attached-runner`, detached engine | Spine batch engine | Low when lanes idle | **1** engine per active batch |
| `spine dashboard` | Dashboard SSE server | Low–moderate (one shared reconcile + journal tail per tick) | **1** per repo (busy default/config ports auto-fall back to ephemeral — no distinct-port setup needed) |
| `spine watch`, `spine wait`, `spine run sequence` | CLI monitor / sequence waiter | Low–moderate during poll | **0–1** while you monitor; sequence waiter only during `spine run sequence` |
| Second `spine.mjs batch … --attached` for same batch | **Leak** ([#89](https://github.com/beettlle/pi-spine/issues/89)) | High duplicate reconcile | **0** — use `resume --attached --force` handoff instead |

**Rough process budget:** `1` batch engine + up to **`lanes.maxParallel`** pi workers + optional `1` dashboard + short-lived reviewers and `testCommand` children. Seven or more sustained busy `node` processes usually means overlapping harness work **or** duplicate orchestrator monitors — not a single healthy batch.

**Idle slot ≠ hang.** Runtime scheduling dispatches virtual lanes (VLs) to free physical slots (`lanes.maxParallel` pool) with no tick barriers — planner ticks are plan-preview only ([PRD §7.3](../PRD.md#73-scheduling-and-planning-fr-sched)). When a slot sits idle while work remains queued, the engine journals `lane.slot_conflict_wait` and the dashboard lane shows the **conflict wait** activity phase (#327): the queued VL's file scopes overlap currently running work and must wait for it to settle. Expected slot-pool behavior — investigate the conflicting lane's own row, not the idle one.

Run `spine doctor` for an advisory **`lanes.maxParallel`** line (`configured` vs `suggested = clamp(1, 4, floor(cpu/2))`). The hint never fails doctor; it warns when configured parallelism looks high for your machine. See [§1 Install — `spine doctor`](#1-install) and [QUICK-REFERENCE — doctor](../QUICK-REFERENCE.md#validate-installation).

```bash
spine doctor
spine settings show lanes.maxParallel
SPINE_MAX_LANES=2 spine batch start pending   # env override (FR-CFG-04)
```

#### Distinguish spine vs harness CPU

```bash
ps -p <pid> -o command=
```

If the command is an LLM agent or test harness, high CPU is expected. If it is `spine.mjs`, `spine dashboard`, or attached milestone polling with **idle lanes**, investigate poll duplication (extra dashboard, concurrent attached engines, aggressive `spine watch` in many terminals).

#### Poll budget (NFR-PERF-03)

PRD defines NFR-PERF-01 (planner) and NFR-PERF-02 (journal append). **NFR-PERF-03** (orchestrator poll budget) is documented below — poll intervals are configurable via `orchestrator.*PollMs` keys ([#98](https://github.com/beettlle/pi-spine/issues/98)).

| Path | Default | Notes |
|------|---------|-------|
| Attached milestone poll (`attached-runner.mjs`) | **2000ms** | Human-scale events; override with `orchestrator.attachedMilestonePollMs` |
| Sequence `waitForSequenceBatchTerminal` | **5000ms**; first poll full reconcile, later polls **`reconcileBatch({ light: true })`** when phase stable | Aligns with `spine watch`; override with `orchestrator.sequencePollMs` |
| Dashboard SSE (`DEFAULT_DASHBOARD_POLL_MS`) | **2000ms** shared reconcile per server tick | One `reconcileBatch` + journal tail per poll interval; fan-out to all SSE clients. One dashboard per machine; override with `orchestrator.dashboardPollMs` |
| Heartbeat stall monitor (`worker-host.mjs`) | **30s** poll (loop sleeps ≤5s) | Shared journal cache across lanes when mtime unchanged |
| `spine watch` / `spine wait` | **5s** | Reference interval — use `--interval 10` for lighter monitoring |

**Journal read cache (shipped):** hot paths share `readJournalEventsCached` — see [Monitoring cookbook — journal cache](#monitoring-cookbook) below.

**Light reconcile (shipped, SP-456):** poll loops may call `reconcileBatch({ light: true })` when batch **phase** is unchanged since the last full reconcile. Light mode skips expensive git branch scans but still classifies tasks and reads the journal. Phase changes or diagnosis transitions automatically fall back to a full reconcile — correctness first, performance when safe ([#98](https://github.com/beettlle/pi-spine/issues/98)).

**Config surface** (`.spine/spine-config.json`):

```json
{
  "orchestrator": {
    "attachedMilestonePollMs": 2000,
    "sequencePollMs": 5000,
    "dashboardPollMs": 2000
  }
}
```

#### Operator mitigations

1. **One `spine dashboard` per repo** — no distinct-port setup: the default/config preferred port auto-falls back to an OS-assigned ephemeral port when busy (#388). Use `--port N` only when a fixed port is required (strict — fails if busy).
2. **Avoid concurrent attached engines** ([#89](https://github.com/beettlle/pi-spine/issues/89)) — only one `--attached` engine per batch; use `resume --attached --force` for handoff.
3. **Slower CLI monitors:** `spine watch --interval 10`, `spine wait --interval 10`.
4. **Scoped `testCommand`** in PROMPTs ([#84](https://github.com/beettlle/pi-spine/issues/84)) — full-suite tests look like spine CPU but are contract verify children.
5. **Right-size lanes:** follow `spine doctor` `lanes.maxParallel` suggestion (`floor(cpu/2)`, cap 4).

### Monitor

```bash
spine status                    # headline + suggested next command
spine status --diagnose         # verbose signals (use this daily)
spine status --json
spine watch                     # compact one-line reconcile poll (default 5s)
spine watch --json --once       # single NDJSON snapshot for scripts/monitors
spine watch --interval 10       # slower poll interval in seconds
spine wait --until completed,needs_integrate,failed,aborted --timeout 2h  # CI: block until terminal diagnosis
spine wait --until gate_open,post_merge_limbo --timeout 30m  # land loop: block until integrate gate opens
spine wait --until completed,failed --json --timeout 30m  # emit final reconcile snapshot on match or timeout
spine next                      # print suggestedCommand only
```

### Monitoring cookbook

Part of the [Operator monitoring toolkit epic (#43)](https://github.com/beettlle/pi-spine/issues/43). First-class CLI surfaces: [#30](https://github.com/beettlle/pi-spine/issues/30) (`status --json` progress), [#44](https://github.com/beettlle/pi-spine/issues/44) (`watch`), [#45](https://github.com/beettlle/pi-spine/issues/45) (`journal follow`), [#46](https://github.com/beettlle/pi-spine/issues/46) (`wait`). All call the same `reconcileBatch` / journal helpers as the dashboard (NFR-OBS-04) — do not fork parallel monitor scripts.

| Question | Command |
|----------|---------|
| What is the headline diagnosis and suggested next step? | `spine status --diagnose` |
| What is the one-line suggested command only? | `spine next` |
| Live compact reconcile poll in the terminal (default 5s)? | `spine watch` |
| Single reconcile snapshot for scripts or CI? | `spine watch --json --once` or `spine status --json` |
| Block until diagnosis reaches a target set (CI/automation)? | `spine wait --until completed,needs_integrate,failed,aborted --timeout 2h` |
| Wake on anything actionable (catch-all, group alias)? | `spine wait --until @any --timeout 4h` — `@any` = every diagnosis except steady states (`running`, `engine_still_running`); groups: `@done`, `@recovery`, `@gate`, `@paused`, `@any` (see QUICK-REFERENCE group table) |
| Multi-lane wave: block without waking under live siblings? | Same quiet-wave set first; add `needs_retry` only after `spine status --diagnose` shows no live workers (#375) |
| Block until integrate gate opens during land loop? | `spine wait --until gate_open,needs_approval --timeout 30m` |
| Block until post-merge limbo clears (gate not yet open)? | `spine wait --until post_merge_limbo --timeout 15m` |
| Live control-plane journal events as they append? | `spine journal follow` |
| Journal follow scoped to one lane? | `spine journal follow --lane lane-1` |
| Raw jsonl journal lines for parsers? | `spine journal follow --json` |
| Visual multi-panel view (lanes, gate, journal)? | `spine dashboard` (§7) |
| Detached engine stderr or crash mid-run? | `.spine/runtime/detached-engine.log` |
| Post-mortem timeline table or jsonl export? | `spine journal export --batch <batchId> --format markdown` |
| Ordered replay of a completed batch (not live)? | `spine journal replay --batch <batchId>` |

**Typical combinations:**

- **Daily `--attached` (human interactive terminal only):** `spine batch start … --attached` — engine blocks; use a second terminal for `spine journal follow` or `spine dashboard` if you want live context. Not for Cursor Agent or other short-lived agent shells — use detached + monitor.
- **Detached batch:** after start/resume returns, run `spine watch` or `spine status --diagnose` until diagnosis changes; add `spine journal follow` when you need event-level detail (stall, orphan, review).
- **CI pipeline:** `spine batch start pending --json` then `spine wait --until completed,failed --json --timeout 30m`; parse the final snapshot stdout.

Tier 2 surfaces (`lane.progress_snapshot`, `spine lane logs --follow`, dashboard lane detail) are tracked under epic #43 ([#48](https://github.com/beettlle/pi-spine/issues/48)–[#51](https://github.com/beettlle/pi-spine/issues/51)). Tier 3 agent event streaming remains deferred ([#52](https://github.com/beettlle/pi-spine/issues/52)).

**Journal read cache ([#98](https://github.com/beettlle/pi-spine/issues/98)):** orchestrator hot paths (`collectProgressSignals`, attached milestone reporter, dashboard snapshot) share an mtime-keyed journal read cache. When the journal file has not changed since the last read, the cached parsed events are reused — reducing CPU during idle monitoring loops. The cache invalidates automatically when the file mtime changes (e.g. after `appendJournalEvent`). Test code should call `clearJournalCache()` for isolation.

**Git porcelain debounce ([#98](https://github.com/beettlle/pi-spine/issues/98)):** `collectProgressSignals` skips `git status --porcelain` when file-scope mtimes are unchanged since the last check for that lane worktree. When a scoped file is touched, porcelain is refreshed and cached dirty paths update. Test code should call `clearGitPorcelainDebounceCache()` for isolation.

**`spine status --json` progress fields (issue #30):** when a batch is active, JSON output includes task and wave progress at the top level:

| Field | Meaning |
|-------|---------|
| `succeededTasks` | Tasks in terminal success state |
| `pendingTasks` | Tasks still resumable (`pending` / `running` or matching segment status) |
| `totalTasks` | Tasks in the batch plan |
| `currentWaveIndex` | Zero-based wave index from batch state |
| `waveCount` | Total waves (`totalWaves` or `wavePlan.length`) |

Idle repos omit these fields. `spine watch --json` wraps the same reconcile fields and may nest them under `progress` when present.

`spine watch` wraps the same `reconcileBatch` path as `spine status` without `--diagnose` verbosity. Human mode refreshes one line (diagnosis, batchId, macro phase, headline). `--json` emits newline-delimited snapshots with `observedAt`, reconcile fields, and a `progress` block when SP-339 / issue #30 fields are present on the reconcile result.

`spine wait` reuses the same reconcile poll interval as `spine watch` (default 5s, overridable with `--interval`). It blocks until `diagnosis` is in the `--until` set, exits **0** on match and **1** on `--timeout`. With `--json`, stdout receives one final reconcile snapshot (match or timeout) for CI parsers — no continuous NDJSON stream.

Land-loop pseudo-diagnoses for `--until` (SP-479, issue #105): `gate_open` and `needs_approval` match when reconcile suggests `spine gate approve` (integrate gate opened, awaiting operator approval); `post_merge_limbo` matches when merges finished but the gate is not yet open (`spine batch resume --force` suggestion). These complement taxonomy diagnoses such as `needs_integrate`.

**Multi-lane wait wake rule (#375, SP-860):** in a multi-lane wave, `needs_retry` must not wake the waiter while sibling lanes are still `running` — one lane failing early would release the waiter mid-wave, and a retry fired then collides with live sibling workers. `spine wait` therefore does not match `needs_retry` while any sibling lane is `running`. Operational pattern: wait on the quiet-wave set (`--until completed,needs_integrate,failed,aborted`) until the wave is quiet, confirm with `spine status --diagnose` (or a `--json` snapshot) that no workers are live, and only then add `needs_retry` to catch lanes that need a retry.

For `state_drift`, `spine status --diagnose` suggests **`suggestedCommand`**: `spine batch retry <taskId>` when the drift task is not `running`, or `spine batch resume --force` when still `running` (SP-512 — not `pause && retry`, which deadlocks). **`spine batch retry --force` is invalid** — retry always requires a task id.

Detached engine logs: `.spine/runtime/detached-engine.log`

**Detached start/resume return contract:** default detached `spine batch start` and `spine batch resume` return as soon as batch-state shows the engine has started (`status: engine_started`, `phase: running`). That means the background engine is running — not that the resumed task or batch finished. After a default detached return, run `spine status --diagnose` to confirm workers, PIDs, and journal progress.

Optional `--wait-terminal` on start or resume blocks until the batch reaches a terminal phase (`completed` / `failed` / `aborted`), pauses, or (on resume) the resumed task reaches a terminal task status — then returns `status: start_completed` or `resume_completed`.

Live journal follow and replay:

```bash
spine journal follow [--batch <batchId>] [--lane lane-N]
spine journal replay --batch <batchId>
```

**Journal export (FR-SHIP-08):** attach a human-readable timeline or raw jsonl to incident reports and consumer pilot evidence.

```bash
# Markdown timeline table (default for post-mortems)
spine journal export --batch <batchId> --format markdown

# Raw jsonl (machine-readable audit trail)
spine journal export --batch <batchId> --format jsonl

# Write to file instead of stdout
spine journal export --batch <batchId> --format markdown --output ./journal-timeline.md
```

Both formats read `.spine/runtime/<batchId>/journal/events.jsonl` and exit non-zero when the journal is missing.

**Journal structural rebuild vs Babysitter replay (FR-SHIP-10):** pi-spine rebuilds **orchestration control-plane state** from the append-only journal — not agent work. `spine status --diagnose` compares cached `.spine/batch-state.json` against a journal rebuild and surfaces `state_drift` when they disagree.

| Capability | pi-spine (v2.2) | Babysitter |
|------------|-----------------|------------|
| Timeline audit | `spine journal replay` / `export` | Full event log |
| Task status / batch phase | Rebuilt from lifecycle events (`task.started`, `task.completed`, …) | Full state reconstruction |
| Lanes, wave plan, branches | Derived from structural events (`batch.started`, `lane.provisioned`, `task.started`, …) when present | Process-definition driven |
| Agent / worker re-execution | **Not supported** — journal records boundaries only | `run:iterate` deterministic replay |
| Runtime-only fields | `resilience.*`, PIDs, `taskFolder`, segments may require cache seed or filesystem | N/A (harness-owned) |

**Operator implications:**

- **`state_drift`** usually means the journal has a terminal lifecycle event the cache missed (common after retry success, crash, or a **stale detached engine** still writing `.spine/batch-state.json` after pause/resume). Inspect `spine journal follow` (or `spine journal replay --batch <batchId>`) for `engine.orphan_terminated`. If batch already landed on `main`, kill orphan `spine.mjs batch` PIDs and run `spine batch complete` to clear cache; otherwise use the **`suggestedCommand`** from diagnose — prefer detached `spine batch resume --force` for dead-engine / `phase=running` / terminal-success drift ([#196](https://github.com/beettlle/pi-spine/issues/196), SP-613); `spine batch retry <id>` when the drift task is not `running` (SP-512). **Never** background `--attached` from agent shells — see **[Agent-safe state_drift recovery (#196)](#agent-safe-state_drift-recovery-196)**.
- **Incident tails** often start mid-batch (resume wedge, orphan stall). Structural rebuild without cache seed still derives lanes/tasks from `task.started`, but `wavePlan` and `taskFolder` may need the existing batch-state cache — regression coverage lives in `tests/batch/journal-rebuild-incidents.test.mjs`.
- **Do not expect** pi-spine to replay pi worker sessions or re-run agent code from the journal alone; use lane worktrees, `.DONE`, and evidence bundles for that audit trail.
- **Batch-history corruption (SP-717 / #261):** appends to `.spine/batch-history.json` are atomic (temp file + rename). If the file is corrupt (unparseable JSON or non-array root), pi-spine **quarantines** it to `.spine/runtime/batch-history.json.corrupt.<timestamp>` and logs an operator-visible error instead of silently resetting history to `[]`. Recovery: inspect the quarantined file, salvage entries manually if needed, then delete it — a fresh `batch-history.json` is created on the next append.

**Diagnosis quick map** (full taxonomy: PRD §18.3):

| `diagnosis` | Meaning | Typical next step |
|-------------|---------|-------------------|
| `running` | Workers active | Wait; use dashboard or `--diagnose` |
| `paused` | Operator or engine paused | `spine batch resume` |
| `needs_retry` | Failed or dead worker task | `spine batch retry <id>` or skip |
| `needs_retry` + `DirtyWorktree` | Lane worktree dirty after worker completion | Follow the diagnose `suggestedCommand` — it is built from the **actual dirty paths** ([#288](https://github.com/beettlle/pi-spine/issues/288)): `git checkout -- <dirty paths (cap 5)> && spine batch retry <id>`; when no dirty paths are known it falls back to `git -C <laneWorktree> status --porcelain && spine batch retry <id>`. If a dirty path is tracked **and** ignore-matched, untrack it instead ([#289](https://github.com/beettlle/pi-spine/issues/289)) — see the `DirtyWorktree` recurring row in the [lane merge conflicts recovery table](#lane-merge-conflicts-before-integrate) |
| `needs_retry` + `review_exhausted` | Final review REVISE cap reached | Fix implementation or packet scope, then `spine batch retry <id>` |
| `needs_retry` + `contract_failed` | Final `contract.verified` failed | Edit `PROMPT.md` scope, then `spine batch retry <id>` |
| `pending_lane_land` | Lane work complete on disk (`.DONE`, lane commits) but not on base. Post-DONE review-infrastructure failures (`plan|code|final_review_spawn_failed` / `_timeout` / `_provider_error`) no longer map here — SP-821 diagnoses them `needs_retry` for re-review (#334) | Re-review: `spine batch retry <id>` → `spine batch resume` — see [Post-DONE review failure recovery](#post-done-review-failure-recovery-re-review-first-salvage-last-291-292-331). Salvage is a last resort for abandoned batches only |
| `worker_orphaned` | Lane worker PID dead while task still `running` | `spine batch retry <id>` or `spine batch abort` |
| `worker_done_missing` | Worker exited without `.DONE` (early pi exit) | `spine batch retry <id>` — inspect worker output log in headline |
| `engine_orphaned` | Batch engine died mid-run | `spine batch retry <id>` when task still `running`; detached `spine batch resume --force` when tasks are terminal-success ([#196](https://github.com/beettlle/pi-spine/issues/196)); `--attached` only in a persistent human TTY |
| `state_drift` | Cache vs journal disagree | Detached `spine batch resume --force` / `retry <id>` per `suggestedCommand` — never background `--attached` ([#196](https://github.com/beettlle/pi-spine/issues/196)) |
| `nested_batch_spawn_blocked` | Worker or extension tried to start a nested batch inside a lane worktree | No action needed — guard prevented the rogue engine. Check worker/extension config if unexpected |
| `needs_merge` | Wave done, merge blocked | Fix failures or `force-merge` |
| `needs_integrate` | Orch ahead of `main` | Land loop (§4) |
| `completed` | Batch terminal, merged | `spine batch complete` if not archived |
| `limbo_stale` / `completed_manual` | Tasks green, batch record stale | `dismiss` or `complete --detect-manual-merge` |
| `failed` / `aborted` | Terminal error | `retry`, `resume --force`, or `dismiss` |
| `merge_blocked` phase | Lane→orch merge failed; batch halted | Resolve conflicts on `orch/spine-<batchId>`, then `spine batch resume --force` |

**Git probes that could not run: `git_unavailable`, not a confident "no" (#310 / #361 — SP-952):** reconcile git probes return the same tri-state `CheckResult` as contract checks: git exit 1/128 is a definitive "no" (a trusted negative), while a fatal probe failure — timeout, missing git binary, killed process — is `unknown` and is neither a pass nor a fail. Each fatally failed probe appends `check.unknown` to the batch journal with payload `{ check: "reconcile.git_probe", site, error }` (`site` names the probe: `inside_work_tree`, `ref_exists`, `diff_content`, `merge_base`, `changed_paths`, …). When any probe is unknown, the reconcile diagnosis headline is **`git_unavailable`**, and the #310 fail-closed ordering guarantees it is never reported as a confident `needs_integrate` or `limbo_stale`. `git_unavailable` means "could not verify" — not "nothing to do": fix git health in the repo and lane worktrees, then re-run `spine status --diagnose`.

**Phase vs diagnosis vs macro phase** — three distinct operator labels:

| Field | Source | Role | Example |
|-------|--------|------|---------|
| `phase` | Batch-state cache (`batch-state.json`) | Raw engine phase string | `running`, `merging`, `completed` |
| `diagnosis` | Reconciliation (`deriveDiagnosis`) | Actionable next step | `needs_retry`, `needs_integrate`, `limbo_stale` |
| `macroPhase` / `macroPhaseLabel` | Lifecycle rollup (`deriveMacroPhase`) | Stable high-level batch lifecycle | `Executing`, `Gating`, `Integrating`, `Completed` |

`spine status` prints all three when a batch is active (macro phase always, including `Idle` when no batch). `spine status --diagnose` adds `macroPhase` inside verbose signals. Diagnosis headline and `suggestedCommand` remain driven by `diagnosis` only — macro phase does not replace them.

In pi: `/spine-status` mirrors reconciliation.

### Supervisor opt-in (FR-SHIP-11 MVP)

pi-spine ships an **opt-in supervisor monitor** behind `agents.supervisor.enabled` (default `false`). When enabled, detached `spine batch start` spawns a lightweight monitor process that polls `reconcileBatch` on an interval and journals structured events:

| Event | When |
|-------|------|
| `supervisor.started` | Monitor spawned (batchId, model, pid) |
| `supervisor.observation` | On diagnosis/phase/task-count change, plus a heartbeat every `agents.supervisor.heartbeatTicks` polls (default 20) — unchanged idle polls append nothing; it is not written on every poll |
| `supervisor.nudge` | Actionable diagnosis transition (e.g. `needs_retry`, `engine_orphaned`) |
| `supervisor.stopped` | Batch terminal, dismiss/complete, or explicit kill |

**Incremental journal ticks (SP-1017/SP-1018):** each supervisor tick uses the incremental journal reader and passes the preloaded events to `reconcileBatch`, so one read serves the reconcile and unchanged journal bytes are not reparsed. The reader performs a full re-read after truncation or inode rotation; reconcile diagnosis remains identical to a full read. Other reconcile callers keep the full-read default unless they supply preloaded events and a reader.

**Enable in `.spine/spine-config.json`:**

```json
"agents": {
  "supervisor": {
    "enabled": true,
    "model": "inherit",
    "pollIntervalMs": 30000
  }
}
```

The supervisor **does not** auto-approve gates, integrate, or retry tasks. Operators still use CLI diagnosis and dashboard as primary surfaces; the monitor augments the journal audit trail.

Configure via `spine settings set agents.supervisor.enabled true` (and related fields). Run `spine doctor` to verify the agent template exists and the model pin is valid when enabled.

Agent template: `.spine/agents/supervisor.md` (poll-loop standing orders).

### Supervisor deferred (legacy v2.2 note)

Prior to the FR-SHIP-11 MVP, pi-spine v2.2 **did not** ship Taskplane-style **supervisor mail** or an autonomous monitor agent. That defer is superseded by the opt-in monitor above when `agents.supervisor.enabled: true`.

### Agent observability stream deferred (#52)

pi-spine v2.2 and Phase 46 deliver **orchestration-tier** monitoring (`spine watch`, `spine journal follow`, `lane.progress_snapshot`, live lane worker logs). They do **not** stream structured pi agent events (tool calls, assistant messages, step boundaries) in real time.

That **Tier 3** capability is deferred per [GitHub #52](https://github.com/beettlle/pi-spine/issues/52) and PRD §4.2 (deterministic LLM/tool replay remains a non-goal). Explore findings — journal vs per-lane SSE options, redaction, and phasing after SP-360–367 — live in [`spine-tasks/_explore/operator-observability-stream/findings.md`](../../spine-tasks/_explore/operator-observability-stream/findings.md).

**Operator workaround today:** `spine journal follow` for control-plane events; `spine lane logs --follow` (when enabled) for redacted worker output; attach to the pi TUI session in the lane worktree for full transcript visibility.

---

## 4. Land loop

> **Agent/automation callers:** The attached-first guidance in [§Detached-first policy](#detached-first-policy-default) applies to **persistent interactive human terminals only** — not Cursor Agent shells, pi worker sessions, or CI. For multi-wave agent orchestration, see **[agent-orchestrated-waves.md](./agent-orchestrated-waves.md)** (detached default + orphan recovery recipe).

After a successful wave (all tasks succeeded or skipped, lane merges into `orch/spine-<batchId>`), merge orch → `main` and archive the batch record.

```mermaid
flowchart LR
  A[preflight] --> B[batch start]
  B --> C[monitor status --diagnose]
  C --> D{diagnosis?}
  D -->|running / paused| C
  D -->|needs_integrate| E[gate status]
  E --> F[gate approve]
  F --> G[integrate]
  G --> H[batch complete]
  H --> I[git push main]
```

**Copy-paste sequence** (run from project root when `spine status --diagnose` shows `needs_integrate`):

```bash
spine status --diagnose
spine gate status
# Review evidence under .spine/runtime/<batchId>/evidence/
spine gate approve
spine integrate
spine batch complete
git push origin main
```

**First complete after integrate (#463, v2.44.x; supersedes the #379 v2.33.x pending window):** `spine batch complete` now closes the land loop itself when the land work is provably done — `gate.opened` + `integrate.completed` are journaled, orch is still an ancestor of `main`, all tasks succeeded, and the engine has already cleared its recorded PID (it is only finishing gate evidence collection, typically the full test suite). In that state the first complete archives immediately — no intervening `spine wait` is needed, and the engine's redundant finalize writes stay guard-rejected (#293) instead of resurrecting the batch.

The **pending wait** remains for the narrower cases: a recorded **live** engine PID (#371), a gate approved but integrate not yet run (#379), or ancestry the git probe cannot confirm:

```text
Batch lifecycle pending
Engine is finishing the land loop — wait for it to complete
  → spine wait --until completed --timeout 10m
```

This is normal, not corruption: nothing was archived and no state was lost. Run the suggested `spine wait --until completed --timeout 10m` (or re-run `spine batch complete` once the engine exits) — the retry succeeds and archives the batch. After a successful integrate, `spine status --diagnose` names what the engine is doing (`engine collecting gate evidence (full test suite) after integrate`) with a bounded `spine wait --until completed --timeout 5m` suggestion — a plain `running` there is a diagnosis bug. A hard `batch_state_changed_during_terminal_write` after integrate still means a real mid-write change (e.g. a dead engine left `phase=running` on disk); follow **[Agent-safe state_drift recovery (#196)](#agent-safe-state_drift-recovery-196)** for that case.

Dry-run integrate:

```bash
spine integrate --dry-run
```

When `gates.requireBeforeIntegrate` is true (default after `spine init`), `spine integrate` **refuses** until the gate is approved.

**Reading integrate output after approval (#359 / SP-871, v2.32.0):** the Gate line in integrate output describes the *gate-check outcome*, not gate configuration — `gateRequired` means "gates are configured", not "still needs approval". A **successful approved integrate** must not print `Gate: approval required before integrate`: expect `Gate: approved` (gate was required and satisfied) or no Gate line at all, with `→ spine batch complete` still the correct next step. The approval-required / `Gate: integrate blocked until approved` lines appear only when integrate actually stops on a pending gate. Dry-run may still note that approval *will* be required while the gate is pending — it must not claim approval is still needed after a completed merge. (Before SP-871, every integrate with gates configured printed the approval-required line above its own merge-success lines, making operators mistrust a successful land.)

**Synthesis readback (`--synthesis`, #280 / SP-747):** `spine gate approve` and `spine gate reject` accept an optional `--synthesis "…"` note — the receiver's readback of what was reviewed, I-PASS-lite style. The text is persisted on the gate record and surfaced by `spine gate status` (human output and `--json`) when present:

```bash
spine gate approve --synthesis "Evidence reviewed: 41 tests green, scope matches PROMPT"
spine gate reject --reason "scope drift" --synthesis "Readback: batch landed wrong lane"
```

Rules: the flag is optional — approving without it leaves `synthesis` absent, so existing automation is unaffected; empty/whitespace values are treated as absent; posture auto-approve never writes a synthesis (the record's `decidedBy: auto` already marks automation); approvals with a recorded synthesis also carry it on the `gate.approved` / `gate.rejected` journal events for audit.

**Rules-manifest drift on `main` before integrate:** Lane workers may refresh `.spine/rules-manifest.json` on the base worktree (e.g. after `spine rules sync` or new `.cursor/rules/` entries). If the gate is approved and the **only** dirty path is the manifest:

| Drift kind | Integrate behavior |
|------------|-------------------|
| `generatedAt` only (rules[] fingerprint matches `main` HEAD) | Auto-restores HEAD; merge applies orch manifest |
| Worker entries on `main` matching orch fingerprint | Auto-restores HEAD; merge lands orch manifest (no manual commit — [#22](https://github.com/beettlle/pi-spine/issues/22)) |
| Manifest differs from both `main` HEAD and orch | Refused — commit or stash, then re-run |
| Any other dirty file on `main` (legacy) | Previously refused; **interim (SP-475):** allowed — integrate uses isolated plumbing merge and leaves your working tree untouched |

**Concurrent development (FR-WT-08, SP-475/476/477):** `spine integrate` no longer checks out `main` in your project root. When you stay on `main` with uncommitted edits, integrate uses an isolated plumbing merge so lane land can proceed; your working tree is left as-is. The same applies when you are on a **non-base branch** with a dirty tree — isolated integrate does not require a clean checkout. After integrate, run `git status` — uncommitted files remain until you commit or stash them.

Config defaults (`.spine/spine-config.json`): `integrate.isolatedWorktree` (default `true`) and `integrate.allowHumanOnBaseBranch` (`warn` | `block` | `allow`, default `warn`). With an active batch, `spine doctor` warns when you are on `baseBranch` with uncommitted edits (`warn`) or fails the check (`block`).

**Sync human checkout after isolated land:**

```bash
spine sync-base              # fast-forward or path-sync checkout with landed base
spine sync-base --dry-run    # preview sync plan
spine status --diagnose      # integrate_isolated_ok or human_base_diverged
```

| Diagnosis | Meaning | Suggested command |
|-----------|---------|-------------------|
| `integrate_isolated_ok` | Orch landed on base via isolated integrate; human checkout behind | `spine sync-base` |
| `human_base_diverged` | Human commits on base overlap orch land paths | `spine sync-base` (may refuse) + runbook §4.1 orch-first |

When `human_base_diverged` reports overlapping paths, prefer **orch-first recovery** (§4.1) before forcing a merge on `main`.

Multi-wave batches: repeat monitor → land loop **between waves** if the plan has multiple dependency waves. pi-spine does not auto-integrate mid-batch. For the full multi-wave procedure driven by an external agent (pi, OpenCode, Cursor), see **[agent-orchestrated-waves.md](./agent-orchestrated-waves.md)**.

#### Planner wave sequences (`spine run sequence`)

For multi-wave **planner sequences** (chained `batch start` → land loop per wave), use the commands below. Non-release sequences apply the automation profile's planner `waves.mode: split` / `maxTasks: 4`, so oversized pending ready-sets produce one land-loop block per chunk. Release scopes keep the fail-closed four-task wave cap instead of being chunked by automation.

```bash
# Dry-run the operator command script per wave
spine run sequence pending --dry-run

# Unattended land loop between waves (stub/CI only)
SPINE_WORKER_STUB=1 spine run sequence pending --auto-approve-gate

# Real pi workers: manual gate approval between waves (default)
spine run sequence pending
```

`--auto-approve-gate` calls `spine gate approve` automatically in the inter-wave land loop. Safety gates (SP-390) **block** the flag for real pi workers unless you also pass `--force` after reviewing the risk. Stub mode (`SPINE_WORKER_STUB=1`) is the supported path for CI and unattended test sequences.

**Detached sequence monitoring (SP-435):** When running detached sequences (default, not `--attached`), the sequence orchestrator keeps polling while the detached engine PID is alive and the batch phase is active — it does not exit with failure on a poll timeout. The engine log tail shown on errors is scoped to the **current** batch session (stale entries from previous batch starts are filtered out). If the engine process dies while the batch is `running`, the sequence exits with an actionable diagnosis.

**Partial wave / merge_blocked continuation (SP-437, [#82](https://github.com/beettlle/pi-spine/issues/82)):** When a sequence wave hits `merge_blocked` or mixed-outcome `§17.4` policy (some tasks succeeded, others failed), the sequence runner **does not silently stop** after that wave. It evaluates later waves against `dependencies.json` / planner task deps:

| Outcome | Behavior |
|---------|----------|
| Later wave tasks have all dependencies satisfied by succeeded/skipped tasks from prior waves (or `.DONE` on `main`) | Sequence starts the next wave batch with only runnable task IDs |
| Later wave tasks depend on failed or unsatisfied tasks | Sequence prints a structured skip message naming the wave, failed task IDs, and blocked dependencies — then continues evaluating remaining waves |
| Entire sequence | Exits non-zero when any wave was merge_blocked, even if independent later waves completed |

Example skip output:

```text
Sequence wave 2 skipped (§17.4 mixed-outcome policy — wave 0 merge blocked).
Prior wave succeeded task(s): SP-001.
Prior wave failed task(s): SP-002.
  SP-007: blocked by unsatisfied dependencies SP-002.
Retry or skip failed tasks on the blocked wave, or land succeeded lanes before dependencies unblock.
```

Recover the blocked wave with `spine batch retry <taskId>` / `spine batch resume --force` per §6, then `spine run sequence pending --resume` or start the next planner wave manually.

#### Planner controls (v2.44.0)

Four planner control surfaces shipped in v2.44.0 (#453, #471, #470, #469). All keys live in `.spine/spine-config.json`; everything except `lanes.maxConcurrentByProfile` is editable with `spine settings set` (run `spine settings show` to list them). All default off unless noted.

**Policy caps (#453 — SP-980, SP-993).** Opt-in per-wave composition rules. When a ready-set violates a cap, the planner splits it into policy-conformant runs **in every `waves.mode`** — `warn` and `fail` split too, because the caps are explicit policy rather than oversize handling. The wave summary line in `spine plan` names the cap that closed each chunk (`split: policy:*`).

| Key | Validation | Split reason | Effect |
|-----|------------|--------------|--------|
| `waves.maxReviewLevel2` | positive integer, default off | `policy:reviewLevel2` | At most N tasks with Review Level ≥ 2 per emitted wave |
| `waves.reviewLevel2MaxPartners` | non-negative integer, default off | `policy:reviewLevel2Partners` | A wave holding any Review Level ≥ 2 task holds at most N other tasks |
| `lanes.maxConcurrentByProfile` | object mapping profile names (`A-Z a-z 0-9 . _ -`) to positive integers, default off | `policy:profile:<name>` | At most N tasks of one `**Profile:**` name per wave |

`lanes.maxConcurrentByProfile` is a config-file map: `spine settings set` rejects the path, so edit `.spine/spine-config.json` directly. Malformed values for any cap fail config load with a field-specific repair hint.

**Heavy verify weight (#471 — SP-979).** Full-suite verification commands earn +1 packing weight — on top of size (S=1 M=2 L=3 XL=4) and Review Level ≥ 2 (+1) — so heavy tasks spread across waves instead of packing together. The default matcher recognizes, case-insensitively: `coverage:check`, `release:check`, `npm`/`pnpm`/`yarn test`, `playwright`, `e2e`, `xcodebuild … test` (except `-only-testing:`), `swift test`, `gradle test`, `connectedCheck`, `go test … ./...`, `cargo test`, `pytest`, `flutter test`, `dotnet test`, and `mvn test`. Targeted runs stay light by construction. Add project-specific patterns with `waves.heavyVerifyPatterns`: an array of regex **sources** joined as case-insensitive alternatives with the defaults, so each entry keeps its own anchors (`spine settings set waves.heavyVerifyPatterns "\\bmy-heavy-target\\b"` accepts a comma-separated list).

**Soft edges (#470 — SP-981–SP-983, SP-994).** A top-level `prefer` section in `dependencies.json` records ordering preferences that never break planning: `prefer.TASK` lists the tasks `TASK` prefers to land **after**. Impossible preferences are dropped with a reason (`not_selected`, `self`, `hard_edge_conflict`, `cycle`). `waves.honorSoftEdges` picks the honoring mode:

| Mode | Behavior |
|------|----------|
| `tiebreak` (default) | Preference ranks as tie-breaks plus free-wave deferral; the wave count never grows |
| `strict` | A same-wave `after` always lands behind its preferred predecessor; the wave count may grow |
| `off` | `prefer` is ignored entirely — the plan equals the no-`prefer` plan |

`spine plan` reports preferences the executed layout could not honor under **Unhonored soft edges** (one line per edge with the reason — `cycle`, `earlier_wave`, `lane_order`, `would_add_wave`, …); the section is omitted when everything was honored.

**External gates and holds (#469 — SP-984–SP-987, SP-995, SP-996).** Tasks are held out of dispatch by tracker state or operator decision:

- `**Blocked Until Closed:** #453, gitlab:7` in a task PROMPT holds the task while the tracker issue is open. `#N` resolves against `integrations.issues.provider` (default `github`); `<provider>:N` names the tracker explicitly. Malformed refs fail `spine tasks validate`.
- `spine tasks hold SP-356 --reason "device run"` records an operator hold in `.spine/task-holds.json` (operator-local, gitignored); `spine tasks release SP-356` removes it (releasing a task that is not held also exits 0); `spine tasks holds [--json]` lists holds. Exit codes: `0` applied/listed, `1` invalid ID, empty `--reason`, unknown task folder, or unreadable/malformed holds store, `2` config or usage error.
- Held state propagates: a task whose transitive hard dependency is held is held too.

Gates are evaluated at `batch start` time only — an active batch blocks a new start entirely, and resume never rebuilds the plan, so running tasks are never re-evaluated. `spine plan` lists held tasks under **Held (external gate)** with the resolved code and every blocker; `batch start` prints the same list and skips those tasks (mixed plan) or fails closed with `all_tasks_held` when every selected task is held.

| Code | Meaning | Blocker examples |
|------|---------|------------------|
| `manual_hold` | Operator hold — or an unreadable holds file, with the error shown | `device run`, `holds file unreadable (…: EACCES)` |
| `external_gate_open` | A `Blocked Until Closed` ref is `open` — or `unknown` | `#453 open`, `gitlab:7 unknown (provider_unsupported:gitlab)` |
| `held_by_dependency` | A transitive hard dependency is held | `SP-910` |

Everything fails closed: `gh` spawn errors, timeouts, non-zero exits, or bad JSON report `unknown` plus the error text and keep the task held; a ref releases its task only on an explicit `closed`. Only GitHub lookups are built (`gh issue view <N> --json state`, memoized once per issue per plan); GitLab and other providers stay held with `provider_unsupported:<name>` until [#468](https://github.com/beettlle/pi-spine/issues/468).

**Example.** Soft edges in `dependencies.json` (`SP-503` prefers to land after `SP-501`):

```json
{
  "version": 1,
  "tasks": {
    "SP-501": [],
    "SP-502": [],
    "SP-503": ["SP-501"]
  },
  "prefer": {
    "SP-503": ["SP-501"]
  }
}
```

Planner config for the same repo:

```json
{
  "waves": {
    "mode": "split",
    "maxTasks": 4,
    "maxReviewLevel2": 1,
    "reviewLevel2MaxPartners": 1,
    "honorSoftEdges": "tiebreak",
    "heavyVerifyPatterns": ["\\bmy-heavy-target\\b"]
  },
  "lanes": {
    "maxConcurrentByProfile": { "budget": 2 }
  }
}
```

`spine plan` shows the policy split in the wave summary line and both report sections (omitted when empty):

```text
Wave 2 · 4 tasks · 3 lanes in parallel
  weight 7 · L2 1 · profiles budget=2,default=2 · split: policy:reviewLevel2
  Lane 1: SP-502 (w3) — Wire budget alerts
  Lane 2 (serial):
    · SP-504 (w2) — Provision dashboard
    · SP-505 (w1) — Document alerts

Unhonored soft edges:
  SP-503 prefers to land after SP-501 (earlier_wave)
Held (external gate):
  SP-506  external_gate_open  #453 open
  SP-507  manual_hold  device run
  SP-508  held_by_dependency  SP-506
```

### 4.1 Integrate merge conflicts (FR-SHIP-12)

When `spine integrate` merges `orch/spine-<batchId>` into `main` and git reports a conflict, pi-spine **aborts the merge** and restores your previous checkout. `main` is left unchanged. The CLI prints a `MergeConflict` headline and journals `integrate.failed` with `conflict: true`.

**Automatic resolution (only one case):** `.spine/rules-manifest.json` when both sides have identical `rules[]` and only `generatedAt` differs (lane merge and integrate). If `rules[]` differ, merge fails loud — run `spine rules sync` on one branch, commit, and retry.

**Not shipped in v2.2:** Taskplane-style **merger LLM agent** for conflict resolution ([PRD §4.2](../PRD.md#42-non-goals-v1)). Operators resolve conflicts with git, then re-run the land loop. Spike rationale: [integrate-conflict-recovery.md](../design/integrate-conflict-recovery.md).

#### Recognize

| Signal | Meaning |
|--------|---------|
| `spine integrate` exit code 1 | Integrate refused or merge failed |
| Headline contains `Merge conflict integrating` | Orch → `main` conflict after gate approval |
| Journal `integrate.failed` with `conflict: true` | Auditable failure — export with `spine journal export` |
| `git status` on `main` without `MERGING` | Fail-closed abort succeeded (expected after failed integrate) |

```bash
spine status --diagnose
spine journal export --batch <batchId> --format markdown
git status
git branch --show-current   # expect main (or branch you were on before integrate)
```

#### Manual recovery (orch-first — preferred)

Use when batch lane work on the orch branch is correct but `main` moved during the batch (another operator merged, hotfix, etc.).

1. Note the orch branch from `--diagnose` (e.g. `orch/spine-20260614T004041`).
2. Check out the orch branch and bring in `main`:

   ```bash
   git checkout orch/spine-<batchId>
   git merge main    # or: git rebase main
   ```

3. Resolve conflict markers in your editor; run tests if the touched paths are critical.
4. Commit on the orch branch.
5. Return to the land loop on `main`:

   ```bash
   git checkout main
   spine integrate
   spine batch complete
   git push origin main
   ```

Gate approval remains valid only while the orch tip still matches the gate’s pinned `targetRevision` ([§5.2](#52-gate-maturity-v250--121122123)). If orch advanced after approve, integrate fails closed with `stale_revision` — re-open and re-approve before retrying (`spine gate reopen`; see [§5.2](#52-gate-maturity-v250--121122123)). If unsure, run `spine gate status` before re-integrating.

#### Manual recovery (merge on main)

Use when you prefer a single merge commit on `main` or orch history is messy.

1. Confirm no merge in progress: `git status` (no `MERGING` state).
2. Check out `main` and merge orch manually:

   ```bash
   git checkout main
   git merge --no-ff orch/spine-<batchId>
   ```

3. Resolve conflicts, commit, then complete the batch without re-running integrate:

   ```bash
   spine batch complete
   git push origin main
   ```

Only use this path when the resulting `main` tip matches what integrate would have produced. If `spine batch complete` refuses (orch still ahead), run `spine integrate` after your manual merge or use `--detect-manual-merge` per §6.

#### Lane merge conflicts (before integrate)

Conflicts during **lane → orch** wave merge surface as `needs_merge` or failed wave merge — not during `spine integrate`. Typical causes: overlapping File Scope across parallel lanes, or editing the same file on `main` and in a lane.

| Diagnosis | Action |
|-----------|--------|
| `merge_blocked` phase | Resolve conflicts on `orch/spine-<batchId>` in git; `spine batch resume --force`. Resume skips waves that already have `mergeResults.status=succeeded`. |
| `needs_merge` | Fix failed lane(s); `spine batch retry <taskId>` or `spine batch resume --force` after resolving git state in lane worktrees |
| `needs_merge` + gitignored paths in `lastError` | On the lane task branch: `git rm -r --cached -- <gitignored-paths>` (e.g. committed `coverage/` or `__pycache__`), commit, then `spine batch resume --force`. Diagnosis headline mentions gitignored merge failure. |
| `GitignoredDirtyWorktree` (index-tracked) | Gitignored paths are in the git index — error message suggests `git rm --cached` on the task branch. Common with force-added `coverage/` or `__pycache__`. |
| `GitignoredDirtyWorktree` (worktree-only) | Gitignored paths exist only in the worktree (never in the index) — pi-spine auto-cleans known artifact dirs (`coverage/`, `node_modules/`, `__pycache__/`, `graphify-out/`, `.review/`, `.pi-smart-router/`, `.spine/runtime/`) with `git clean -fdX` before the lane dirty gate ([SP-471](https://github.com/beettlle/pi-spine/issues/95), [SP-463](https://github.com/beettlle/pi-spine/issues/113), [#189](https://github.com/beettlle/pi-spine/issues/189), [#205](https://github.com/beettlle/pi-spine/issues/205) / SP-656). Marked roots are **re-cleaned** after commit hooks that regenerate them ([#206](https://github.com/beettlle/pi-spine/issues/206) / SP-659 — see [v2.8.0 dogfood land](#v280-dogfood-land-recovery-205206207)). Keep paths (v2.29.0+, SP-844 / [#349](https://github.com/beettlle/pi-spine/issues/349)): `.review/` is preserved by default via `lanes.laneCommitKeepPaths` (stet session state survives lane commits); kept paths are also excluded from the dirty gate, so a worktree whose only dirt is kept state commits cleanly without staging. Set `lanes.laneCommitKeepPaths: []` to restore the pre-v2.29.0 clean-everything behavior. Set `lanes.autoCleanGitignoredArtifacts: false` to disable auto-clean entirely. Common after `npm test` generates ephemeral coverage artifacts, graphify post-commit hook rebuilds `graphify-out/`, Pi WAL under `.pi-smart-router/`, or stet review writes `.review/lock` and session files. |
| `DirtyWorktree` after PASS with only `**/coverage/**` dirty | Regenerated coverage reports from `npm test` are ephemeral when not in task File Scope — pi-spine restores or excludes them at lane commit ([SP-427](https://github.com/beettlle/pi-spine/issues/73)). Prefer `.gitignore` for generated coverage; if reports stay committed, expect engine hygiene rather than task failure. |
| `DirtyWorktree` after PASS with only `worktreeSetupHook` symlink deletions (e.g. ` D assets/bundled_skins`) | Hook-managed symlinks can drift when workers or tooling remove them — pi-spine re-runs `worktreeSetupHook` before the dirty gate, then ignores remaining deletion-only drift when a hook is configured ([SP-429](https://github.com/beettlle/pi-spine/issues/87)). List hook paths in `worktreeSetupIgnorePaths` only when you need basename ignores without re-running the hook. |
| `DirtyWorktree` after PASS with only `graphify-out/**` dirty | [Graphify post-commit hook](#graphify-post-commit-hook-vs-spine-batches) rebuilds `graphify-out/` in the background after lane commits — pi-spine auto-cleans gitignored hook output ([SP-463](https://github.com/beettlle/pi-spine/issues/113)). Ensure `graphify-out/` is in `.gitignore`; if it was previously tracked, run `git rm -r --cached graphify-out/` once on the repo |
| `DirtyWorktree` recurring on the same path even after `git checkout -- <path>` | Tracked+gitignored landmine ([#289](https://github.com/beettlle/pi-spine/issues/289)): the file is tracked **and** ignore-matched (committed before being ignored), so it mutates outside version control and re-dirties every lane. Preflight and `spine doctor` warn on this. Untrack while keeping the working copy: `git rm -r --cached -- <paths>`, commit, then `spine batch retry <id>` |
| rules-manifest only | Usually auto-resolved; if not, `spine rules sync` + commit on one side |
| `docs/adoption/*` (e.g. operator-runbook) | Engine auto-merges disjoint additive hunks (table rows, cross-links) via 3-way merge; overlapping edits fail with recovery commands in `lastError` |
| `docs/PRD.md` (release-recovery / merge-origin-main) | Engine auto-merges disjoint additive PRD edits (e.g. lane merged `origin/main` while orch advanced earlier waves); overlapping hunks fail with `lastError` recovery commands |
| Other files | Resolve in the lane worktree under `.worktrees/spine-<batchId>/lane-N`, commit on lane branch, then resume batch |

Lane worktrees: [Worktree layout](#worktree-layout) (§9).

### 4.2 Integrate sync timeout (issue #114)

When `spine integrate` lands the merge commit on the base ref but the post-merge worktree sync (`syncPlumbingMergePathsToWorktree`) exceeds the timeout, pi-spine journals `integrate.failed` with `timeout: true` and `mergeCommitLanded: true`, then returns `failureClass: "IntegrateTimeout"`. The merge ref is safe — the orch branch is already merged into `main` — but the working tree may not reflect the new HEAD.

**Default timeout:** 60 seconds per git subprocess. Override with `SPINE_SYNC_TIMEOUT_MS` (milliseconds).

#### Recognize

| Signal | Meaning |
|--------|---------|
| `spine integrate` exit code 1 with `IntegrateTimeout` | Sync timed out after merge landed |
| Headline contains `timed out after merge landed` | Worktree sync failed; ref is safe |
| Journal `integrate.failed` with `timeout: true, mergeCommitLanded: true` | Merge commit is on the ref; only worktree is stale |

#### Recovery

1. Confirm the merge landed: `git log --oneline -3 main` — the merge commit should appear.
2. Sync the working tree manually:

   ```bash
   git checkout main
   git reset --hard main
   ```

3. Re-run the land loop:

   ```bash
   spine integrate
   spine batch complete
   git push origin main
   ```

4. If the timeout recurs, raise the limit: `SPINE_SYNC_TIMEOUT_MS=120000 spine integrate`.

**Root cause:** git subprocess hangs on lock contention, credential prompts, or large file counts during per-file `git show` / `git add` in `syncPlumbingMergePathsToWorktree`.

#### Reject and rework

When conflicts indicate bad batch scope or unacceptable merge risk:

```bash
spine gate reject --reason "integrate conflict — rework scope"
# Edit tasks, new batch, or manual git recovery per PRD §18.6
```

Emergency bypass (journaled, not for routine conflict resolution):

```bash
SPINE_ALLOW_FORCE=1 spine integrate --force-integrate
```

### 4.3 Integrate base moved / dirty overlap (#298)

`spine integrate` captures the base tip before the merge and verifies it afterwards, so a commit landing on the base branch mid-integrate fails loudly instead of being clobbered.

#### `BaseMoved` — base changed mid-integrate

The base ref update is compare-and-swap (`git update-ref` with the expected old SHA), and the worktree merge path additionally verifies the merge commit's first parent. On mismatch integrate exits 1 with `failureClass: "BaseMoved"`:

```text
<main> moved during integrate (expected <old-sha>, found <new-sha>) — re-run spine integrate
```

Nothing is orphaned: the merge commit stays on the orch branch and the base ref keeps the newer tip. **Recovery: re-run `spine integrate`.** If unsure, `spine status --diagnose` first; the journal carries `integrate.failed` with the error.

#### `DirtyOverlap` — local edits kept during post-merge sync

When the base branch is checked out in the main worktree and some merged paths carry **uncommitted operator edits**, integrate skips exactly those paths (your local edits are kept) and still succeeds — with a warning:

```text
DirtyOverlap: <paths> kept local edits — run git diff / git restore --source <baseBranch> -- <paths> after review
```

The skipped paths are journaled as `integrate.dirty_overlap` (`skippedDirtyPaths`). Reconcile per path after review:

```bash
git diff -- <path>                            # want your local edit? nothing to do
git restore --source <baseBranch> -- <path>   # want the merged version? restore it
```

#### Sync is checkout-gated

Integrate never syncs files into a checkout that is **not on base**: when the base branch is not checked out in the main worktree, the post-merge sync is skipped entirely — no sync, no `DirtyOverlap`. The merge commit is on the base ref and your checkout stays untouched; checking out the base branch later materializes the merged files.

### 4.4 Issue sync on land (opt-in, #383)

After a successful integrate, spine can comment on and close issue-tracker issues (default provider: GitHub) referenced by task Mission links — the format from [#147](https://github.com/beettlle/pi-spine/issues/147): `Closes #N` / `Closes: #N` (close) and `Partial #N` / `Partial: #N` (comment only, issue left open). **Off by default**; enable per repo by adding the section to `.spine/spine-config.json` (not a `spine settings set` field):

```json
{
  "integrations": { "issues": { "provider": "github", "syncOnLand": true } }
}
```

| Mission link | Action after integrate success |
|--------------|-------------------------------|
| `Closes #N` | Comment (task, batch, merge commit) + `gh issue close --reason completed` |
| `Partial #N` | Comment only — never closed |
| No links | Nothing (no journal events) |

Behavior guarantees:

- **Only after a real integrate success.** The sync runs on the fresh-success path of `spine integrate` (after the `integrate.completed` journal event). `spine integrate --dry-run` never syncs, and re-running integrate against an already-merged orch does not re-comment or re-close.
- **Only `.DONE` tasks.** Sync considers `completed`/`succeeded` tasks from the batch state; skipped or failed tasks never trigger closes.
- **Soft failure.** Missing `gh` binary or `gh auth status` failure skips the sync with an actionable hint (install gh / `gh auth login` / manual §4.3c sweep) and journals `issues.sync_failed` — the integrate exit code never changes. Per-issue `gh` failures are journaled and the remaining issues still sync.
- **Journal.** Every synced issue emits `issues.synced` with `issue`, `action` (`close`/`comment`), `taskId`, `closed`, `mergeCommit`.
- **Escape hatches.** `spine integrate --no-issue-sync` skips the sync for that run; keep the config off (default) to disable entirely. The manual close sweep in the release-operator skill §4.3c remains the fallback when the sync is disabled or soft-failed.

Setup requirements when enabled: the tracker provider CLI (`gh` for the default GitHub provider) on PATH and authenticated (`gh auth status`) from the project root, with the repo resolvable from `git remote`. Config validation rejects non-boolean `integrations.issues.syncOnLand` and the legacy `integrations.github` key (fail-closed, no silent alias) with `CONFIG_INTEGRATIONS_INVALID` — rename the section to `integrations.issues`; `provider` defaults to `"github"`.

---

## 5. Gate races

The integrate gate opens **after** the batch engine finishes the wave and writes terminal batch state. Approving or integrating too early is the most common operator timing mistake.

### Symptoms

| Symptom | Cause |
|---------|--------|
| `No integrate gate found for this batch` | Batch still `running` or merge not finished |
| `Integrate blocked — no gate record` | Same — gate not opened yet |
| `Integrate gate already approved` | Harmless — proceed to `spine integrate` |
| Gate pending but orch not ahead of `main` | Manual git state; run `--diagnose` |

### Recovery

1. Wait for detached engine to finish (or use `--attached` on start).
2. Confirm batch phase:

   ```bash
   spine status --diagnose
   # expect diagnosis: needs_integrate (or completed with orch commits)
   ```

3. If gate missing but diagnosis is `needs_integrate`, check evidence dir exists, then:

   ```bash
   spine gate status
   spine gate approve    # retry — idempotent if already approved
   spine integrate
   ```

4. Never approve while `diagnosis: running`. Dashboard integrate panel stays pending until the engine opens the gate.

**Evidence summary reflects live state (SP-1002 / #465):** after the gate record is saved, `evidence/summary.md` refreshes its **Gate** and **Integrate** lines from live gate and reconciliation status. A newly opened gate therefore reads as pending (or its equivalent live state), not `not opened`; when orch is already merged to base, the Integrate line no longer claims `integrate pending`. Review these refreshed lines together with `spine gate status` and `spine status --diagnose`.

**Required test evidence fails closed (SP-1003 / #465):** when test-evidence collection is enabled and a `testing.test` command resolves, `evidence/test-output.txt` is required. If collection cannot write that file, the integrate gate is **system-rejected**, not left pending; gate status/reopen output names the reason and the journal records `gate.test_evidence_missing`. An empty `testing.test` does not require the artifact. A test command that runs and fails normally still has its captured output as evidence for operator review.

Reject path:

```bash
spine gate reject --reason "tests red on evidence review"
# fix work, then new batch or manual recovery per PRD §18.6
```

Emergency bypass (journaled, not for routine use):

```bash
SPINE_ALLOW_FORCE=1 spine integrate --force-integrate
```

### 5.1 Worker `spine_request_gate` (FR-SHIP-13 — v2.2)

Lane workers register `spine_request_gate`, but **cannot open or refresh any human gate** in v2.2. All gate kinds return structured `not_supported` (`integrate`, `manual`, `conflict`). Workers must not approve integrate gates or create gate records — that stays operator/host CLI.

| Worker need | Operator workaround |
|-------------|-------------------|
| Batch ready to land on `main` | From **host shell** (not inside a worker session): `spine gate status` → review `.spine/runtime/<batchId>/evidence/` → `spine gate approve` → `spine integrate` |
| Worker blocked mid-step | Update task `STATUS.md`, commit step work, call `spine_report_progress`; monitor with `spine status --diagnose` or dashboard stall signals |
| Worker called `spine_request_gate` | Expect `notSupported: true` and `suggestedCommand: spine gate approve` — do not retry in a loop; operator acts from host |

In pi (operator session): `/spine-gate approve` delegates to `spine gate approve`.

Design reference: [worker-gate-inventory.md](../design/worker-gate-inventory.md).

### 5.2 Gate maturity (v2.5.0 — #121/#122/#123)

v2.5.0 tightens the integrate gate for operators and automation: revision pinning so stale approvals cannot land after orch drift ([#121](https://github.com/beettlle/pi-spine/issues/121)), structured `{ code, message }` blockers ([#122](https://github.com/beettlle/pi-spine/issues/122)), and category postures with **locked defaults** so existing integrate gates stay manual until you opt in ([#123](https://github.com/beettlle/pi-spine/issues/123)).

Cross-links: sequence `--auto-approve-gate` safety remains fail-closed for real pi (see [Planner wave sequences](#planner-wave-sequences-spine-run-sequence) / `validateSequenceAutoApproveGate`); prefer [detached-first](#detached-first-policy-default) batches ([#163](https://github.com/beettlle/pi-spine/issues/163), [#185](https://github.com/beettlle/pi-spine/issues/185)) so land-loop gate opens survive parent shell exit.

#### Revision pin + re-approve on drift (#121)

On gate open, pi-spine pins `targetRevision` to the **orch tip SHA** (`batchState.orchBranch` via `git rev-parse`, with HEAD fallback). The pin is stored on `.spine/runtime/<batchId>/gate.json`.

On `spine integrate` / `checkIntegrateGate`, an **approved** gate is re-validated against the current orch tip:

| Outcome | Behavior |
|---------|----------|
| Pin matches current orch tip | Integrate may proceed (gate still required) |
| Pin missing, unreadable, or orch tip advanced | Fail closed — `stale_revision` blocker; headline *gate targetRevision stale* |

**Operator recovery when integrate reports stale revision (SP-740 / #275):**

1. Confirm drift: `spine gate status` and compare orch tip (`git rev-parse orch/spine-<batchId>`) to `targetRevision` in the gate record.
2. Re-open a fresh pin: `spine gate reopen` — removes the stale (or rejected, or missing) gate record and re-opens the gate with a new `targetRevision` pinned to the current orch tip plus freshly collected evidence. `spine batch resume --force` on a completed batch routes through the same re-open (no worker re-run).
3. Review evidence again → `spine gate approve` → `spine integrate`.

`spine gate reopen` never invalidates a gate that is approved or pending and still pinned to the current orch tip (`gate_current` / `gate_pending`) — approve or integrate instead. Do not hand-edit `targetRevision` on an approved gate to “force” a match — that defeats the safety boundary. (Before SP-740 / #275 this step recommended hand-deleting `gate.json` and re-running `spine batch resume --force`; resume refuses `phase=completed`, which wedged completed batches at exactly this recovery step.)

#### Structured blocker codes (#122)

Gate check / approve fail paths return `blockers: [{ code, message }]` alongside the human `error` / headline. Automation and dashboards should switch on `code`; humans still read `message`.

| Code | When |
|------|------|
| `missing_gate` | No gate record — batch not ready or gate not opened (completed batches: `spine gate reopen`) |
| `gate_pending` | Gate open, awaiting approve/reject |
| `gate_rejected` | Gate was rejected |
| `stale_revision` | Approved gate pin missing or orch tip drifted (#121) |
| `force_integrate_blocked` | `--force-integrate` without `SPINE_ALLOW_FORCE=1` |

Additional readiness-oriented codes exist for automation parity (`missing_task`, `task_not_terminal`, `open_gate`, `missing_completion_report`, `missing_test_result`, `missing_commit`, `missing_push`, `missing_ready_for_pr_gate`). Unknown codes fail closed in the helper — do not invent strings outside the allow-list.

#### Category postures + locked defaults (#123)

Gates carry a `category` (`read` \| `write` \| `execute` \| `destroy` \| `network` \| `auth`). Integrate gates default to **`execute`** (`gates.integrateCategory` may override). Documented default postures:

| Category | Default posture | `autoApproveAfterN` |
|----------|-----------------|---------------------|
| `read` | permissive | `0` (immediate when opted in) |
| `write` | cautious | `3` |
| `execute` | guarded | `5` |
| `destroy` | **locked** | never (`null`) |
| `network` | cautious | `3` |
| `auth` | **locked** | never (`null`) |

**Hard safety:** Without an explicit `gates.postures.<category>` overlay in `.spine/spine-config.json`, integrate auto-approve stays **locked** — bare defaults never unlock land-loop approve. `destroy` / `auth` remain locked even if config tries to relax them. Evaluation cascade (highest precedence first): posture locked → never-auto → `alwaysBreakOn` tag match → immediate auto (`autoApproveAfterN: 0`) → streak threshold. Journal events record `decidedBy: "auto"` vs `"human"`.

**Opt in safely** (example — only after you accept consecutive-approve risk for that category):

```json
{
  "gates": {
    "requireBeforeIntegrate": true,
    "integrateCategory": "execute",
    "alwaysBreakOn": ["release", "destroy-path"],
    "postures": {
      "execute": { "posture": "guarded", "autoApproveAfterN": 5 }
    }
  }
}
```

| Control | Guidance |
|---------|----------|
| Explicit `gates.postures.<category>` | Required for auto-approve; omit → locked |
| `alwaysBreakOn` | Tags that always require manual approve regardless of posture |
| Reject | Resets consecutive-approval streak for that category |
| Sequence `--auto-approve-gate` | Separate blunt CLI path — still blocked for real pi unless stub/`--force`; posture opt-in does **not** bypass release gate-only loops |

Keep real-pi and release sequences on manual `spine gate approve` between waves unless you have reviewed stub/`--force` risk. Prefer detached land loops so gate open + approve are not orphaned by a short-lived parent shell.

#### Consecutive-approval streak: fail-closed reset + locked RMW (#314 — SP-824 / SP-868, v2.32.0)

The "Reject resets the streak" control above is only safe if reset failures cannot leave a stale high count. Two packets close that hole:

- **SP-824 (Partial #314) — reset fails closed; streak I/O failures are journaled.** After a reject, a failed streak reset attempts to remove the streak state and appends `gate.streak_io_failed` (`op: "reset"`, `recovered: true|false`) to the batch journal. While **any** batch journal under `.spine/runtime/<batchId>/journal/events.jsonl` records an unrecovered reset (`recovered: false`), posture auto-approve is blocked **project-wide**: the next gate evaluation returns `streak_unreliable` (decision `require-manual`) before even reading the streak — the streak state is untrustworthy, so auto-approve stays locked until recovered. Increment failures are also journaled (`op: "increment"`) but never reverse a persisted approval — that is the safe direction (worst case delays auto-approve).
- **SP-868 (closes #314) — streak read-modify-write is lock-protected.** Increment, reset, and the streak read that decides allow-auto run under the same project-local lock file as batch-state writers (`withGatePostureStreakLock`, re-entrant with `withBatchStateLock`), so concurrent gate approve/reject decisions cannot race the counter into an early auto-approve. Lock-acquisition failure propagates fail-closed (no auto-approve happened), and corrupt streak JSON reads as a zero streak — never as an unlock.

**Recovery from `streak_unreliable`:** fix the streak-file I/O problem first (permissions, disk, filesystem locking). The offending `gate.streak_io_failed` event stays in that batch's journal — runtime journals survive archiving — so the auto-approve lock is sticky until the stale runtime journal no longer records an unrecovered reset; clearing it is deliberate operator cleanup after the root cause is fixed, not an automatic reset. Manual `spine gate approve` is never blocked by `streak_unreliable`: the lock only disables posture *auto*-approve, so the land loop keeps working with one extra explicit approval.

#### Unknown required evidence (#361 — SP-930)

Posture auto-approve also fails closed when the required evidence completion marker is missing or unreadable. Missing evidence returns a failed check; an I/O error or malformed check outcome is `unknown` and appends `gate.check_unknown` with the underlying error to the batch journal. Inspect that event and the evidence bundle, fix the collection or filesystem problem, then run `spine gate approve`. This guard applies only to auto-approval, so explicit human approval remains available while the unknown is being investigated.

---

## 6. Resume, dismiss, complete

### Resume (paused or failed)

```bash
spine batch resume                  # detached; returns engine_started
spine batch resume --wait-terminal  # block until task/batch terminal
spine batch resume --attached       # foreground
spine batch resume --force          # after stale segment state; skips already-succeeded tasks
```

`--force` on resume resets failed tasks to pending and continues the batch. Tasks that already reached terminal success in journal and batch-state (`task.completed`, `lane.committed`, `.DONE` on the lane branch) are **not** re-run through contract verification or review — only pending, retried, or still-failed segments are scheduled. This prevents a single-task retry from regressing unrelated succeeded lanes in the same wave.

Default detached resume success means **engine started**, not resume finished. Use `--wait-terminal` when you need the CLI to block until the resumed task or batch reaches a terminal state; otherwise monitor with `spine status --diagnose`.

Multi-task paused batches resume **all** pending lanes in one command. Tasks assigned to the same physical lane run **sequentially** (one worker at a time on that worktree); tasks on different lanes still run in parallel. The journal records `lane.tasks_serialized` when a lane queue has more than one pending task in a wave.

### Retry and skip

```bash
spine batch retry TP-012
spine batch skip TP-012
spine batch force-merge --wave 0    # mixed-outcome override, then resume --force
```

In pi: `/spine-retry-task TP-012`, `/spine-skip-task TP-012`.

When `spine batch skip` clears the last failed task, batch phase moves to **`paused`** (not `failed`) so `spine batch resume --force` can merge. Reconcile no longer reports `needs_retry` when all tasks are terminal-success/skipped but merge has not run. Segment status is set to `skipped` and `failedTasks` is recomputed to zero.

When `spine batch retry` clears the last failed task, the batch transitions from `failed` to **`paused`**, journals `batch.retry_unblocked`, and clears batch-level failure markers (`lastError`, `endedAt`, `resilience.lastFailureClass`). Run `spine batch resume` (or `--force` if batch-state still shows `phase: failed` with only pending tasks). Do not dismiss and cold-start unless you intend to abandon the batch.

### Replan (v1.3 — FR-UXB-04)

When final review returns `REPLAN` (wrong scope in `PROMPT.md`), `spine status --diagnose` reports `diagnosis: needs_replan`. REPLAN blocks wave merge until the packet is fixed.

```bash
spine status --diagnose    # expect diagnosis: needs_replan
spine journal follow       # look for task.verdict_recorded verdict: REPLAN
```

**Retry flow:**

1. Read reviewer feedback in `{taskFolder}/.reviews/final-*.md`.
2. Edit `PROMPT.md` (scope, steps, dependencies, or Contract).
3. `spine tasks validate <taskId>` — confirm packet is valid before retry.
4. `spine batch retry <taskId>` then `spine batch resume`.

Alternatives: `spine batch skip <taskId>` to unblock the wave, or abandon via dismiss per §18.6.

| Diagnosis | Meaning | Blocks merge? |
|-----------|---------|---------------|
| `needs_replan` | Final review REPLAN — edit PROMPT | Yes |
| `needs_retry` | Worker/review failure — fix code | No (retry in place) |

### Operator handoff (v1.3 — FR-UXB-05)

Before closing your IDE, switching machines, or pausing overnight — write batch state for the next operator session. Complements upstream session handoff in [upstream-execution-workflow.md](./upstream-execution-workflow.md) (pi-spine handoff is batch-scoped; zero-pi `/zero-resume` is pi-session-scoped).

```bash
spine handoff              # writes .spine/handoff.md
spine next                 # suggested next command
spine status --diagnose    # confirm diagnosis before handoff
```

In pi: `/spine-handoff`. Handoff summarizes batch diagnosis, pending tasks, and suggested next command — not full pi conversation history.

#### Operator handoff packet (#282)

A handoff — `spine handoff` output, a written note, or a message to the next operator or agent — is **complete** only when it carries all four roles, in spine vocabulary:

| Role | Answers | Filled from |
|------|---------|-------------|
| **Situation** | What is the batch state right now? | `spine status --diagnose` headline, phase, lane/task counts |
| **Background** | How did the batch get here? | Commands run, journal events, last review verdict |
| **Assessment** | What does that mean? | Root-cause read of the diagnosis |
| **Recommendation** | What should happen next? | The diagnose `suggestedCommand`, or an explicit alternative with reasoning |

**Incomplete handoff = missing any of the four.** Do not act on an incomplete handoff without re-running `spine status --diagnose`, and do not write one: finish the packet before ending the session. Agents follow the diagnose `suggestedCommand` instead of inventing recovery — deviation is allowed only after the suggested command fails, and then goes through the upstream triage tree at the top of this runbook.

**Structured fields (planned):** diagnose `background[]` / `assessmentReason` ([#278](https://github.com/beettlle/pi-spine/issues/278)) and the issue-draft / handoff SBAR-shaped render ([#279](https://github.com/beettlle/pi-spine/issues/279)) will populate these roles mechanically when they land. Until then, write the four roles by hand and keep spine vocabulary — the four roles are a quality bar, not a rename of engine fields to SBAR.

### Pause and abort

```bash
spine batch pause
spine batch abort --dry-run         # read-only preview — does not archive or clear (SP-615 / #196)
spine batch abort                   # graceful — worker may finish step
spine batch abort --hard            # SIGKILL + worktree cleanup
```

**`abort --dry-run` is read-only** (SP-615, [#196](https://github.com/beettlle/pi-spine/issues/196)): it must not archive the live batch, journal `batch.aborted`, or clear batch-state. Do **not** treat dry-run as a mutation probe — if you need to abandon the batch, run `spine batch abort` without `--dry-run`.

When a **live attached engine** (foreground `spine batch start --attached` / `resume --attached`) is running, `spine batch pause` writes `phase: paused` to batch-state (bypassing the engine write guard) and waits for that phase to **persist without regression** through the grace window. Only after confirmation does the CLI record `batch.paused` in the journal. If the engine keeps overwriting batch-state back to `running`, the CLI **fails loud** with `pause_not_confirmed`, journals `batch.pause_failed` only (no orphan `batch.paused`), and reverts phase to `running`. Do not assume pause succeeded from journal alone — check `grep phase .spine/batch-state.json` or `spine status --diagnose`.

**Recovery when pause fails:** stop the attached engine (Ctrl+C or kill the engine PID), confirm `phase: paused` or run `spine batch pause` again, then `spine batch retry <taskId>` when you need to reset a failed task. `spine batch retry` is allowed when phase is **`paused`** or **`failed`**, not while phase is **`running`**.

**Pause → retry → resume without `stale_engine_pid` dead-ends (#376, SP-861):** after `spine batch pause` + `spine batch retry <taskId>`, resume **detached** — `spine batch resume`, or `spine batch resume --force` when segment state is stale. A stale engine record from the pause must not surface a false "Attached batch engine already running" refusal on detached resume: SP-861 clears the `stale_engine_pid` ownership instead of blocking, so no `dismiss --force` / cold-start workaround is needed for this class. If `spine status --diagnose` still reports `stale_engine_pid`, follow its `suggestedCommand` — do not kill engine PIDs blindly. `resume --attached` remains a persistent-human-TTY-only option and is never required here.

### Batch abort recovery (salvage)

After **`spine batch abort`** or **`spine batch dismiss --force`**, succeeded lane commits may remain on lane task branches without reaching `main`. Use salvage to list and land that work without manual cherry-pick (**Closes** [#158](https://github.com/beettlle/pi-spine/issues/158)).

```bash
# 1. List salvageable lanes (read-only)
spine batch salvage --batch <batchId> --dry-run

# 2. Integrate one lane (interactive confirm on TTY)
spine batch salvage --batch <batchId> --lane <n> --integrate

# 3. Non-interactive / CI
spine batch salvage --batch <batchId> --lane <n> --integrate --yes
```

| Step | What it does |
|------|----------------|
| `--dry-run` | Lists lanes with journal success + lane commit ahead of `main`; shows per-lane diff stat and excluded failed tasks |
| `--integrate` | Merges the lane task branch into `main` using isolated integrate plumbing |
| `--yes` | Skip confirmation (required when stdin is not a TTY) |

**Rules:**

- Only tasks with terminal success (`succeeded` / `skipped`) and a `lane.committed` journal event are salvageable. Tasks that failed contract or review are **listed as excluded** and must not be integrated alone.
- Salvage integrate respects **integrate gates** (`gates.requireBeforeIntegrate`). When a gate record exists, run `spine gate approve` before `--integrate`, or salvage exits **2** with `GateBlocked`.
- **No gate record (#274):** if the batch failed before the merge phase, the gate was never opened and the old path dead-ended on "no gate record". `salvage --integrate` now opens a fresh gate from salvage inspection evidence (`evidence/salvage-inspect.json`: lane, commits ahead, diff stat, base/lane tips) plus the current orch tip pin. Default posture keeps it **pending** — run `spine gate approve`, then re-run `salvage --lane <n> --integrate --yes`. With an explicit `gates.postures.<category>` auto-approve opt-in, the run proceeds end-to-end. Non-salvageable lanes never get a gate opened.
- Merge conflicts fail loud with `MergeConflict` — `main` is not silently updated. Resolve on the lane branch or `main`, then re-run salvage integrate.
- Journal events: `batch.salvage_gate_opened` (when salvage opens a missing gate), `batch.salvage_integrate_started`, `batch.salvage_integrated`, or `batch.salvage_integrate_failed`.

**Typical workflow:** abort → `salvage --dry-run` → `salvage --lane N --integrate` (opens gate if missing) → `spine gate approve` if the gate is pending → re-run `salvage --lane N --integrate --yes` per salvageable lane → `spine batch complete` to finalize when every remaining failure was salvageable ([#292](https://github.com/beettlle/pi-spine/issues/292); see [Post-DONE review failure recovery](#post-done-review-failure-recovery-re-review-first-salvage-last-291-292-331)).

**Finalize without `--force` (#374, SP-862):** after the last `salvage --lane N --integrate` lands (gate approved), `spine batch complete` — and `spine batch dismiss`, if you are abandoning the shell — succeed **without `--force`** when the only unresolved failures are the salvaged ones; the salvage heal reconciles them so no `--force` dismiss is needed. If complete/dismiss still refuses, re-check `spine status --diagnose` for non-salvageable failures (contract/review verdicts, evidence-less worker deaths) and resolve those first — do not add `--force` to paper over them.

After abort, salvage lists lanes whose task branches have commits ahead of base when the task reached terminal-success / lane `.DONE` — even if journal status cache disagrees (SP-614 / [#196](https://github.com/beettlle/pi-spine/issues/196)). Do not assume "no salvageable commits" means the lane branch is empty; re-check with `salvage --dry-run` and `git log main..<lane-task-branch>`.

### Post-DONE review failure recovery: re-review first, salvage last (#291, #292, #331)

A task can fail **after** the worker finished: the worker wrote `.DONE` and committed lane work, but a review then failed without producing a verdict — spawn failure, timeout, or provider error (`plan_review_spawn_failed`, `plan_review_timeout`, `plan_review_provider_error`, plus the `code_review_*` / `final_review_*` variants). The engine records the task as failed, but the implementation itself never failed. Since SP-821 (#334), all nine review-infrastructure exit reasons diagnose as **`needs_retry`** — not `pending_lane_land` — and the recovery is to **re-run the review**.

**Re-review first.** `spine batch retry` re-runs only the review: the worker short-circuits on the existing lane `.DONE` (no re-execution), the journal records `review.resumed`, and the engine re-spawns the reviewer.

```bash
spine status --diagnose                                    # expect needs_retry; suggestedCommand cites spine batch retry <taskId>
spine batch retry <taskId>                                 # resumes at the review — .DONE skips the worker
spine batch resume                                         # continue the batch
```

**Salvage is a last resort.** `spine batch salvage --integrate` lands lane work **no reviewer saw**; use it only for abandoned batches (dead engine, terminal failure) where re-review is impossible or the operator explicitly signs off on landing unreviewed work. The #292 heal still applies when you do: once `salvage --integrate` lands the lane, each salvaged task is promoted with a reconciled `task.completed` journal event (`reconcileReason: salvage_integrated`), and `spine batch complete` finalizes normally — **`spine batch dismiss --force` is not part of this path**.

**Caveat (#331):** a retried post-hoc plan review can still **reject** finished work. That is the review working as intended — fix the findings or renegotiate packet scope; do not bypass the verdict with salvage.

**Limits:** the salvage heal touches only the salvage set. Non-salvageable failures (contract/review verdicts, evidence-less worker deaths) stay failed and keep blocking `batch complete` — fix or skip those tasks first. Journal `batch.salvage_heal_failed` means the merge landed but the heal did not; inspect with `spine status --diagnose` and re-run the integrate if needed.

### Force-resume from batch-meta after abort limbo (#126)

When **`batch-state.json` is missing or corrupt** after abort, crash, or cleanup limbo — but the batch may still be recoverable — prefer reconstructing from survival **`batch-meta.json`** rather than hand-editing state or cold-starting (**Closes** path for [#126](https://github.com/beettlle/pi-spine/issues/126); SP-619 persist / SP-620 reconstruct).

**Artifact:** `.spine/runtime/{batchId}/batch-meta.json` (written at batch start). It holds wave topology (`baseBranch`, `orchBranch`, `totalWaves`, `mode`, `tasksRoot`, wave→task mapping) so force-resume can rebuild usable live state.

**Ordered path:**

1. **Locate meta** — confirm survival artifact exists:
   ```bash
   ls .spine/runtime/*/batch-meta.json
   # or, for a known batch:
   cat .spine/runtime/<batchId>/batch-meta.json
   ```
2. **Detached force-resume** — rebuild state from meta + surviving journal/archive, then continue:
   ```bash
   spine batch resume --force          # detached — never background --attached from agents
   ```
   Prefer detached (see [Detached-first policy](#detached-first-policy-default); [#163](https://github.com/beettlle/pi-spine/issues/163), [#185](https://github.com/beettlle/pi-spine/issues/185)). Do **not** pass `--attached` from Cursor Agent, pi workers, or CI shells.
3. **Diagnose** — `spine status --diagnose`. Expect reconstructed progress toward `needs_integrate` / gate open, clearer retry, or a terminal phase. Follow `suggestedCommand`.
4. **Integrate or salvage** — when lanes already succeeded: open/approve integrate gate and `spine integrate`, or after a deliberate abort use [Batch abort recovery (salvage)](#batch-abort-recovery-salvage). For dead-engine / `phase=running` drift with intact live state, use [Agent-safe state_drift recovery (#196)](#agent-safe-state_drift-recovery-196) first — batch-meta reconstruct is for **missing/corrupt** live state.

```bash
ls .spine/runtime/*/batch-meta.json
spine batch resume --force          # detached reconstruct + resume
spine status --diagnose             # confirm next step (integrate / retry / salvage)
```

**Fail-closed:** If `batch-meta.json` is **missing**, **corrupt**, **ambiguous** (multiple runtime metas with no batch id), or **wavePlan conflicts** with archive/journal topology, `resume --force` exits with a clear error and does **not** guess a wave. Inspect `.spine/runtime/`, remove stale runtime dirs or identify the correct `batchId`, then retry — or abandon via dismiss / salvage only the lanes you can prove succeeded. Prefer a loud failure over silently resuming the wrong wave.

**Related:** journal `batch.state_reconstructed` after a successful reconstruct; never hand-edit `.spine/batch-state.json` (orphan recovery tree step 4).

### Agent-safe state_drift recovery (#196)

When an agent/non-TTY shell hits **`state_drift`** after engine SIGTERM (dead `enginePid`, cache still `phase=running`, lane `.DONE` / terminal-success evidence), recover **detached-first**. Do **not** background `spine batch resume --attached` — agent harnesses refuse or orphan attached engines ([#163](https://github.com/beettlle/pi-spine/issues/163), [#185](https://github.com/beettlle/pi-spine/issues/185); see [Detached-first policy](#detached-first-policy-default)).

**Ordered path:**

1. **Diagnose** — `spine status --diagnose`. Read `headline` and `suggestedCommand`. Confirm engine PID is dead and lane evidence (`.DONE`, terminal task status) before mutating.
2. **Detached recover** — run the suggested detached command (typically `spine batch resume --force`). SP-613 reconciles dead-engine + `phase=running` + `doneInLane` toward `needs_integrate` / an open gate — it must not dead-end on `Cannot resume batch in phase running`. Monitor with `spine status --diagnose` (or `spine wait --until needs_integrate,completed,failed,aborted`).
3. **Abort only if reconcile cannot progress** — `spine batch abort` (mutating). Preview with `spine batch abort --dry-run` first if you need a read-only check; dry-run must not archive (SP-615).
4. **Salvage lane commits** — after abort, `spine batch salvage --batch <batchId> --dry-run`, then `salvage --lane N --integrate` for lanes with commits ahead of base (SP-614). See [Batch abort recovery (salvage)](#batch-abort-recovery-salvage).
5. **Manual fast-forward last resort** — only if salvage cannot land work: inspect lane task branches under `.worktrees/spine-<batchId>/`, then operator-controlled `git merge --ff-only` onto `main` / orch. Prefer salvage over hand merges.

```bash
spine status --diagnose
spine batch resume --force          # detached — never background --attached from agents
spine status --diagnose             # expect needs_integrate / gate, or clearer next step

# If still stuck after abort:
spine batch abort --dry-run         # read-only (SP-615)
spine batch abort
spine batch salvage --batch <batchId> --dry-run
spine batch salvage --batch <batchId> --lane <n> --integrate --yes
```

**Related:** review-crash drift after `review.started` is a different path — see [Review crash state drift](#review-crash-state-drift-state_drift-after-reviewstarted).

### v2.6.0 consumer reliability + resume (#197–#204)

Use the **checkout CLI** for dogfood on this repo: `node bin/spine.mjs …` (or `npm link`). PATH global `spine` may lag `package.json` — `spine version` / `spine doctor` warn on skew ([#204](https://github.com/beettlle/pi-spine/issues/204)). Unset `PI_SPINE_ROOT` defaults to cwd for CLI doctor/preflight (SP-643).

| Issue | Symptom | Recovery / behavior |
|-------|---------|---------------------|
| [#197](https://github.com/beettlle/pi-spine/issues/197) | `state_drift` suggests `resume --force` but detached resume rejects `phase=running` | Eligibility uses terminal-success / `doneInLane` — **no manual `pause` first** (SP-635) |
| [#198](https://github.com/beettlle/pi-spine/issues/198) | Resume engine hangs after host integrate; `batch complete` blocked by live PID | Engine finalizes / exits; diagnose shows `engine_still_running` limbo — not “running reviews” (SP-636/SP-637) |
| [#199](https://github.com/beettlle/pi-spine/issues/199) | Gate evidence rejects `python` | Allow project-local `.venv/bin/python` / `venv/bin/python3` relative paths; bare `python` still rejected (SP-638) |
| [#254](https://github.com/beettlle/pi-spine/issues/254) | Gate evidence rejects `cargo` / `task` and `PATH="$HOME/.cargo/bin:…"` prefix | `cargo` / `task` added to the allowlist; documented `PATH="…"` prefix with bounded entries (`$PATH`, `$HOME/<relative>`, project-relative) allowed — arbitrary `$` still rejected; doctor/preflight warn (non-blocking) when `testing.*` would be rejected (SP-710) |
| [#160](https://github.com/beettlle/pi-spine/issues/160) Phase A | Need stet/external CLI at gate | Point `testing.*` at `scripts/…` wrappers — validated sandbox, no shell metachar widen (SP-639). **Phase B** allowlisted `&&` — see [v2.7.0 operator UX](#v270-operator-ux--evidence-phase-b-202-160) (SP-653) |
| [#200](https://github.com/beettlle/pi-spine/issues/200) | Lane commit stages hook `.venv` symlink | Default ignore includes `.venv`; lane commit skips hook noise (SP-640) |
| [#255](https://github.com/beettlle/pi-spine/issues/255) | Lane commit stages pi session trees (`.pi/`, `.pi-smart-router/`) | Default lane-commit ignores now include `.pi` and `.pi-smart-router` (SP-711). Opt in to committing those paths via explicit task `fileScope`; do not clear `worktreeSetupIgnorePaths` |
| [#201](https://github.com/beettlle/pi-spine/issues/201) | `batch complete` archives while lane commits never landed | Complete **refuses** when `doneInLane && !doneOnMain`; diagnose suggests `spine batch salvage --batch <id> --lane <n> --integrate` (SP-644/SP-645) |
| [#203](https://github.com/beettlle/pi-spine/issues/203) | Multi-lane `worker_orphaned` with **dead** engine PID | Classify `engine_orphaned` + single `spine batch retry <taskId>` (or abort); no `.spine/runtime` surgery (SP-646/SP-647) |

```bash
# Checkout dogfood
node bin/spine.mjs version          # warn if PATH/global skews package.json
node bin/spine.mjs status --diagnose

# #197 / #196 family
node bin/spine.mjs batch resume --force

# #201 pending land — do NOT batch complete first
node bin/spine.mjs batch salvage --batch <batchId> --lane <n> --integrate --yes

# #203 dead-engine multi-lane orphan
node bin/spine.mjs batch retry <taskId>
```

Gate evidence examples (consumer Python):

```json
"testing": {
  "test": ".venv/bin/python -m unittest discover -s tests",
  "testWithCoverage": "scripts/run-coverage.sh"
}
```

### v2.7.0 operator UX + evidence Phase B (#202, #160)

Hygiene for wrong-cwd messaging, template/evidence parity, doctor `.gitignore`, and allowlisted `&&` gate evidence. Batches stay **detached-first** ([#163](https://github.com/beettlle/pi-spine/issues/163), [#185](https://github.com/beettlle/pi-spine/issues/185)) — see [Detached-first policy](#detached-first-policy-default).

#### Wrong cwd / missing config (#202)

When `.spine/spine-config.json` is missing under the resolved project root, CLI and load paths print the **resolved root** (cwd/`$PWD`) and suggest changing to the project root **or** running `spine init` here — not bare `spine init` alone (`missingConfigHint`; SP-649/SP-650).

**Symptom:** `spine plan`, `spine tasks`, `spine preflight`, or config load fails with “not found under …” while you thought you were at repo root.

**Remediation:**

```bash
pwd   # confirm you are in the consumer (or pi-spine) repo root that has .spine/
cd /absolute/path/to/your-project
spine doctor
# Only if this directory should become a spine project:
spine init
```

`suggestedCommand` from diagnose/load looks like `cd <resolvedRoot>  # if wrong directory — or run: spine init`. Do **not** run `spine init` in a random subdirectory to “fix” a wrong cwd.

#### Template vs evidence commands (#160 Phase A + Phase B)

Gate evidence runs config `testing.build` / `testing.test` / `testing.testWithCoverage` through a **no-shell** argv executor (`src/batch/evidence-command.mjs`). Shape must match the validator:

| Shape | Example | Notes |
|-------|---------|-------|
| Phase A — `scripts/` wrapper | `"testWithCoverage": "scripts/run-coverage.sh"` | Relative path under `scripts/`; no shell metacharacters (SP-639) |
| Phase A — single allowlisted argv | `"build": "npm run typecheck"`, `"test": "npm test"` | First token must be `npm` / `node` / `npx` / `pnpm` / `yarn` / `cargo` / `task`, bare `python3` (PATH lookup, [#290](https://github.com/beettlle/pi-spine/issues/290) / SP-760), or a project-local `.venv/bin/python` |
| Documented `PATH="…"` prefix | `"test": "PATH=\"$HOME/.cargo/bin:$PATH\" cargo test"` | Entries bounded to `$PATH`, `$HOME/<relative>` toolchain dirs, and project-relative paths; other `$` expansions stay rejected (SP-710, [#254](https://github.com/beettlle/pi-spine/issues/254)) |
| Phase B — allowlisted `&&` only | `"build": "npm run typecheck && npm test"` | Each segment allowlisted; join with `&&` only (SP-653; **partial** [#160](https://github.com/beettlle/pi-spine/issues/160)) |

**Reject (fail-closed):** `;`, `|`, redirects (`>`, `<`), backticks, `$VAR` / `$(…)` / `${…}` outside the documented `PATH="…"` prefix, lone `&`. Phase C (`testing.review` slot) remains deferred.

Greenfield `spine init` templates use Phase B chains (`npm run typecheck && npm test`) once SP-653 is on the installed CLI. If an older template or hand-edited config still uses rejected metacharacters, either switch to Phase-A-safe single commands / `scripts/…` wrappers or upgrade to a CLI with Phase B.

```json
"testing": {
  "build": "npm run typecheck && npm test",
  "test": "npm run typecheck && npm test",
  "testWithCoverage": "npm run coverage:check"
}
```

#### Doctor `.pi/` gitignore hygiene

`spine doctor` checks that required spine runtime entries appear in `.gitignore` (matching `SPINE_GITIGNORE_ENTRIES`). Ensure **`.pi/`** is listed (alongside `.spine/runtime/`, `.spine/batch-state.json`, …) so the “spine runtime entries” / missing-entry warning stays green (SP-652). Fresh `spine init` appends the full set; older repos may need a one-line add:

```bash
# from project root — only if doctor reports .pi/ missing
echo '.pi/' >> .gitignore
git add .gitignore && git commit -m "chore: ignore .pi/ for spine doctor parity"
spine doctor
```

#### PATH / `npm link` / checkout CLI

Developing or dogfooding pi-spine: prefer **`node bin/spine.mjs …` from the checkout** so PATH cannot serve a stale global binary. Consumer pilots: re-`npm link` (or reinstall) after `git pull` / version bumps. `spine version` and `spine doctor` warn on PATH/global skew ([#204](https://github.com/beettlle/pi-spine/issues/204)); see also [`node bin/spine.mjs` vs global `spine`](#node-binspinemjs-vs-global-spine).

```bash
# Checkout dogfood (this repo)
node bin/spine.mjs version
node bin/spine.mjs doctor

# After checkout updates — refresh global link if you use PATH `spine`
cd /absolute/path/to/pi-spine && npm link
which spine && spine version
```

### v2.8.0 dogfood land recovery (#205/#206/#207)

Operator-facing recovery from the v2.7.0 batch that needed heavy manual heal (`20260713T171709`). Product fixes landed in SP-656–660; this section is the procedural summary. Deep timeline and failure taxonomy: [`docs/release/post-mortem-v2.7.0-batch-20260713T171709.md`](../release/post-mortem-v2.7.0-batch-20260713T171709.md).

**Recovery order (when land fails after Steps look done):**

1. **`GitignoredDirtyWorktree` (F1)** — worktree-only regenerating artifacts → trust auto-clean / re-clean; if still stuck, `git clean -fdX` in the **lane** worktree → `spine batch retry <taskId>` → **detached** `spine batch resume --force`.
2. **Post-DONE orphan (F2/F3)** — lane has `.DONE` but task stayed `running` / `merge_blocked` with dead PIDs → engine should auto-heal (`skippedDoneOnDisk`); if not, `spine status --diagnose` (trust the **current** headline) → `spine batch retry <taskId>` then detached `resume --force`.
3. **Never** start a second resume engine while one is alive (F4) — single owner; see below.

#### F1 — `.pi-smart-router` auto-clean (#205 partial / SP-656)

**Symptom:** Lane fails land with `GitignoredDirtyWorktree` on `.pi-smart-router/state.db-shm` / `.pi-smart-router/state.db-wal` (or other files under `.pi-smart-router/`) after the worker finished Steps.

**Behavior (v2.8.0+):** `.pi-smart-router/` is in `GITIGNORED_ARTIFACT_MARKERS` / auto-clean roots (same class as `.review/` / #189). Lane sanitize runs `git clean -fdX` on marked roots before the dirty gate — operator should not need `git rm --cached` for worktree-only Pi WAL files.

**If land still fails on this class:** clean the lane worktree and retry (do not deep-dive diagnose for gitignore index remediation when porcelain is worktree-only ignored paths):

```bash
# From repo root — replace <batchId> / lane-N with diagnose paths
git -C .worktrees/spine-<batchId>/lane-N clean -fdX
spine batch retry <taskId>
spine batch resume --force   # detached — see Detached-first below
spine status --diagnose
```

#### F1 — `graphify-out` regenerate / re-clean race (#206 / SP-659)

**Symptom:** Docs-only (or any) task completes Steps / `.DONE`, then fails land with `GitignoredDirtyWorktree` on `graphify-out/**` even though `graphify-out/` was already a marked auto-clean root (#113 / SP-463). Cause: graphify **post-commit** hook regenerates files **after** the first sanitize.

**Behavior (v2.8.0+):** Lane commit **re-cleans** marked gitignored artifacts after the pre-commit dirty check and again after `git commit` (hook churn). Operator should rarely need manual `git clean -fdX` for this race.

**If it still fails** (hook timing / exotic regenerator): same lane `git clean -fdX` → `retry` → detached `resume --force` sequence as above. Ensure `graphify-out/` is gitignored; see [Graphify post-commit hook vs spine batches](#graphify-post-commit-hook-vs-spine-batches).

#### F2/F3 — Post-DONE orphan auto-heal + diagnose headline honesty (#205 / SP-657, SP-658)

**Symptom (v2.7.0 dogfood):** Worker finished Steps and left `.DONE` on disk; engine/worker died; reconcile labeled `worker_orphaned`; wave hit `merge_blocked` for hours. Meanwhile `spine status --diagnose` headlined **stale** gitignored / pending-lane-land remediation even when the primary problem was orphan or the batch was already gating.

**Behavior (v2.8.0+):**

| Concern | Product behavior | Operator action |
|---------|------------------|-----------------|
| Post-DONE + dead worker/engine | Reconcile **auto-heals** via `skippedDoneOnDisk` **before** `merge_blocked` when lane `.DONE` / terminal-success evidence is complete (SP-657) | Prefer waiting for heal / following `suggestedCommand`; avoid inventing a gitignored fix when `.DONE` exists |
| Diagnose headline | Headline = **latest primary failure** (orphan, gate-ready, …); historical gitignored signals stay in diagnose **signals**, not the headline (SP-658; #195 follow-up) | Trust headline + `suggestedCommand`; do not run stale `git rm --cached … .pi-smart-router…` when headline says orphan/gating |

```bash
spine status --diagnose    # headline should match current primary failure
spine journal follow       # look for skippedDoneOnDisk / task.completed after heal
# Only if heal did not run and diagnose still names a task:
spine batch retry <taskId>
spine batch resume --force
```

#### F4 — Single resume owner (#207 / SP-660) + detached-first (#163)

**Symptom (v2.7.0 dogfood):** Recovery logged **paired** `batch.resume_handoff_started` events (detached + attached) for the same retry; leftover resume PIDs needed `kill -9` after `batch complete`.

**Behavior (v2.8.0+):** One live engine owns the batch. A second `resume --force` (attached or detached) while the handoff lock / recorded `enginePid` is alive **fails fast** (`attached_engine_already_running` / concurrent-resume class) — no dual engines, no silent second handoff pair (SP-660; strengthens #167).

**Operator rules (restated):**

1. Prefer **true detached** start/resume + `spine wait` / `spine status --diagnose` — see [Detached-first policy](#detached-first-policy-default) ([#163](https://github.com/beettlle/pi-spine/issues/163), [#185](https://github.com/beettlle/pi-spine/issues/185)).
2. **Never** background `spine batch start|resume --attached` from Cursor Agent shells, pi workers, or CI — parent exit orphans the engine.
3. Do **not** run a second resume while the first engine PID is still alive; wait for diagnose or `spine wait`, then retry once if needed.
4. Human TTY `--attached` only when the shell stays foreground for the full batch; otherwise detached.

```bash
# Recover / continue — one owner, detached
spine batch retry <taskId>          # when diagnose / failed task requires it
spine batch resume --force          # detached default
spine wait --until completed,needs_integrate,failed,aborted --timeout 4h
spine status --diagnose
```

### Orphan running (zombie batch)

When `spine status --diagnose` shows `engine_orphaned` or `needs_retry` with a **worker died** headline while batch-state still says `phase: running`, the detached engine or lane worker exited without writing a terminal journal event (common after kill -9, OOM, or host crash mid-resume). Attached engines journal **`engine.parent_died`** when the parent shell/session is lost, reconcile orphan `running` → `failed`, clear `enginePid`, and set **`phase: paused`** (SP-539, **Closes** [#163](https://github.com/beettlle/pi-spine/issues/163)).

1. Confirm diagnosis: `spine status --diagnose` (never trust plain `running` when PIDs are dead).
2. Inspect journal: `spine journal follow` — expect `task.started` / `lane.heartbeat` then silence.
3. Check detached engine log: `.spine/runtime/detached-engine.log`.
4. Recover (follow **`suggestedCommand`** from step 1):
   - **`engine_orphaned` / `worker_orphaned`:** `spine batch retry <taskId>` — reconciles orphan `running` → `failed` automatically; **no `batch pause` first** (SP-315).
   - **`engine_orphaned` (no named task):** `spine batch resume --attached` (SP-284/SP-297).
   - `spine batch abort` when no task is active or work should be discarded.
   - `spine batch resume --force` after retry when phase is `failed`, or when diagnose suggests resume with dead engine PID.

Batch-state records `resilience.enginePid` and lane `workerPid` for liveness checks during reconciliation.

Incident narratives: [`20260603-orphan-running-resume.md`](../incidents/20260603-orphan-running-resume.md) (single-task resume silence), [`20260604-resume-parallel-lane-orphan.md`](../incidents/20260604-resume-parallel-lane-orphan.md) (forced multi-task resume, parallel lane-1, batch `20260603T224829`).

### Resume engine crash (fail-closed)

When the detached resume engine throws (for example a broken lane worktree during `commitLaneWorktree`), pi-spine should leave **`phase: failed`**, append **`batch.failed`** to the journal, mark ghost **`running`** tasks as **`failed`**, and clear **`resilience.enginePid`**. This is the fail-closed path — not the orphan/zombie case above where the process exits without writing terminal state.

1. Confirm: `spine status --diagnose` — expect **`failed`**, not **`running`**.
2. Inspect journal: `spine journal follow` — look for **`batch.failed`** with `reason: engine_error` and the git/worktree message.
3. Check detached engine log: `.spine/runtime/detached-engine.log`.
4. Recover:
   - `spine batch retry <taskId>` when a failed task is named in the headline.
   - `spine batch resume --force` after retry clears stale segment state.
   - `spine batch abort` when work should be discarded.

If diagnosis is still **`engine_orphaned`** with **`phase: running`**, the engine died without hitting the fail-closed handler — use the orphan steps above.

### v2.25.0 recovery-evidence hardening (#296–#303)

v2.25.0 changes what you see when recovery evidence is damaged: torn journal lines are reported instead of crashing status, corrupt batch-state is quarantined and `spine batch start` refuses, and matrix rows are bounded before they can wedge a lane. Damaged evidence is preserved for inspection, never silently repaired or deleted.

#### Torn journal lines (#296, SP-780)

A crash or disk-full mid-append can leave a torn (partial) line in `.spine/runtime/<batchId>/journal/events.jsonl`. Journal reads are fail-closed **per line**: a line that fails to parse, or whose checksum no longer matches its contents, is skipped and every valid event still loads — one bad line no longer costs you the whole journal.

**What you see:** `spine status --diagnose` reports the corruption in its Signals block:

```json
"journalCorruptLines": {
  "count": 1,
  "lines": [{ "lineNumber": 42, "byteOffset": 18730 }]
}
```

- `lineNumber` is 1-based; `byteOffset` is the line's byte offset in the file. The first 20 bad lines are listed.
- Skip reasons: `json_parse_error` (torn write) or `checksum_mismatch` (line contents changed). Legacy lines without a checksum load as-is.

**What spine does:** nothing in the journal is rewritten. New appends detect a torn tail and start on a **fresh line**, so the damaged fragment stays in place as evidence.

**What to inspect:** the reported lines in `.spine/runtime/<batchId>/journal/events.jsonl` (e.g. `sed -n '42p' .spine/runtime/<batchId>/journal/events.jsonl`), then `spine status --diagnose` for the state reconciled from the surviving events. No repair command is needed — the engine works from the valid events.

#### Corrupt batch-state quarantine (#303, SP-786)

When spine-owned `.spine/batch-state.json` cannot be parsed, spine **quarantines** it — renames it to `batch-state.corrupt-<UTC-timestamp>.json` in the same directory (a numeric suffix is added if that name is taken) — and never deletes it. `spine batch start` then refuses, **even with `--skip-preflight`** (the gate runs unconditionally on every start path):

```text
Batch state was corrupt and has been quarantined to <path>/batch-state.corrupt-2026-09-27T12-00-00-000Z.json. Inspect it and the journal (spine status --diagnose), then run spine batch dismiss --force before starting a new batch.
```

A corrupt **Taskplane-owned `.pi/batch-state.json`** is reported, and spine leaves it **unmodified** — `.pi/` belongs to the owning tool:

```text
Batch state at .pi/batch-state.json is corrupt and was left unmodified by spine (<parse error>). Inspect it (spine status --diagnose), then repair or remove it with the owning tool before starting a new batch.
```

**Recovery (spine-owned state):**

1. Inspect the quarantined file — it is the evidence for what was corrupted — and the journal: `.spine/runtime/<batchId>/journal/events.jsonl`.
2. `spine status --diagnose` — review the state reconciled from surviving journal events.
3. `spine batch dismiss --force` — clear the quarantined state so a new batch can start.

For `.pi/batch-state.json`, repair or remove it with the owning tool; spine will not touch it.

### v2.26.0 state and lock hardening (#293, #299, #301, #302, #304, #305, #307)

v2.26.0 closes a class of state and lock races between the engine and operator commands, and makes several failure modes that used to be silent now visible in the journal and stderr.

#### Late finalize and rejected state writes (#293 / #301, SP-790, SP-791, SP-792, SP-793)

A late engine finalize racing `spine batch complete` no longer recreates `.spine/batch-state.json` after the batch was archived. When a guarded write is rejected, the journal records **`batch.late_finalize_skipped`** (finalize path) or **`batch.state_write_rejected`** (general guarded writes, with `reason` and `incomingPhase`) and one `[spine]` stderr line is printed, so the swallowed write is diagnosable. State writes are now atomic read-modify-write under the batch-state lock, so an operator pause and an engine progress save can no longer overwrite each other, and abort/complete/dismiss re-read the state under the lock and archive that freshest snapshot — failing closed with `batch_state_changed_during_terminal_write` if the batch became active again mid-write. Related: preflight's `no-active-batch` check now reports a completed, un-archived batch as "completed batch <id> awaiting archive" with `suggestedCommand: "spine batch complete"`.

#### Race-free stale locks and async lock waits (#302, SP-794, SP-797, SP-796)

Stale-lock breaking is race-free: a breaker only steals the lock if the on-disk ownership token (or full payload, for token-less corrupt locks) still matches the one it judged stale — two concurrent breakers can no longer delete a live lock. `.spine/batch-state.json` writes are fsync'd (file contents before rename, best-effort directory fsync) so a crash cannot leave a torn state file. Engine lock waits now yield asynchronously instead of blocking the event loop, so a CLI-held lock no longer freezes engine heartbeats and stall timers; waits longer than 1 s log one stderr line: `[spine] batch-state lock wait took <ms>ms (<path>) — another spine process held it`. When post-archive cleanup after abort/complete/dismiss fails, the terminal command reports **`cleanupWarnings`** (one `"<step>: <error>"` per failed step) and the journal records **`batch.cleanup_failed`** — cleanup failures are reported, never thrown after the state was archived.

#### Out-of-File-Scope merge conflicts fail closed (#304, SP-798)

A lane merge conflict on a path outside the task's File Scope now fails closed instead of being silently discarded — unless the path matches **`lanes.outOfScopeMergeAllowList`** in `.spine/spine-config.json`. Default allow-list: `.spine/rules-manifest.json`, `package-lock.json`, `**/package-lock.json`. Allow-listed discards are journaled as **`batch.merge_out_of_scope_discarded`**. Merge failures that are not conflicts (hook, lock, untracked-overwrite) are classified **`MergeFailed`** with the git stderr attached. Recovery: add the conflicting path to the task's File Scope, or to `lanes.outOfScopeMergeAllowList`, then retry — the error message says exactly this (`add it to File Scope or lanes.outOfScopeMergeAllowList`).

#### Contract verification no longer blocks lanes; timeouts kill the tree (#305, SP-799, SP-800)

Contract `testCommand` verification runs through an async primitive, so one lane's verification no longer blocks the other lanes' heartbeats and scheduling. A timed-out contract command is **killed with its whole process tree** — SIGTERM, then SIGKILL after a 2 s grace — and the result is reported explicitly as `testCommand timed out after N min and was terminated` (`timedOut: true`) instead of a bare `exit 1`.

#### Sequence wait results (#307, SP-802)

`spine run sequence` waits now end with a classified result instead of hanging: **`sequence_wait_timeout`** when the hard cap `orchestrator.sequenceMaxWaitMs` (default 24 h) is reached, or **`engine_stalled`** when no progress signal lands within `orchestrator.sequenceStallMs` (default 30 min). Both carry the reconciliation result and suggest `spine status --diagnose` for recovery.

#### Missing `pi` fails closed (#299, SP-801)

Without `SPINE_WORKER_STUB=1`, a worker whose PATH lacks the `pi` CLI fails fast with classification **`launch_failed`**, journal **`worker.spawn_failed`** with `reason: "pi_missing"` (phase `preflight`), and output `worker requires pi on PATH (fail closed); set SPINE_WORKER_STUB=1 only for stub runs` — instead of silently falling back to the stub. Fix the PATH (detached engines inherit the launching shell's PATH, so launch from a shell where `pi` resolves) and rerun the lane with `spine batch retry <taskId>`. Execute-only tasks and `agentSession` workers never consult PATH for `pi` and are unaffected.

### v2.27.0 changes (#328, #329, #330, #332)

v2.27.0 adds automatic provider quota fallback for workers (#329), hardens review honoring against foreign stub verdicts (#328), re-spawns no-artifact reviewers once (#332), stops recommending salvage while a live engine is mid-task (#330), and replaces `micromatch` with `picomatch`.

#### Automatic provider quota fallback (#329, SP-804–SP-810)

When a **worker** fails with exhausted provider quota (for example Z.ai `429` code `1308`, or a Kimi `403` billing-cycle limit), the engine can move the whole batch to a named fallback profile on a **different provider pool** — automatically, once per batch — and retry the failed task in its own lane worktree, without an operator `spine batch retry`.

**Configuration:** set `agents.quotaFallbackProfile` to a profile defined in `agents.profiles` whose worker model resolves to a different quota pool than the active worker:

```bash
spine settings set agents.quotaFallbackProfile <profile>
```

Unset or blank means disabled — behavior and journal output are unchanged.

**Classification:** quota-classified worker exits get `exitReason` **`provider_quota_exhausted`** (hard limit) or **`provider_overloaded`** (transient overload), run-metrics record **`failureKind: "quota"`**, and the journal records **`worker.quota_exhausted`** with the pool, provider code, and raw reset text. **Transient overload never falls back** — it stays on the active profile.

**Behavior:**

- **One hop at a time, sticky.** Once applied, the fallback is recorded at **`state.resilience.quotaFallback`** (survives `spine batch resume`) and never switches back or hops again until it expires or is cleared (see below) — parallel lanes hitting the same pool produce exactly one **`batch.quota_fallback_applied`** event.
- **One automatic retry per task**, in the same lane worktree (partial work kept), journaled as **`task.quota_fallback_retry`**. A second quota failure on that task is only journaled, never retried again.
- Later worker spawns receive **`SPINE_AGENT_PROFILE_OVERRIDE`** so the fallback takes effect at spawn time — the engine **never edits `.spine/spine-config.json`**.
- Refused fallbacks (no fallback configured, fallback profile missing, same pool, probe-reported-exhausted fallback pool, or the `agentSession` worker backend, where quota fallback remains unsupported) journal **`batch.quota_fallback_exhausted`** with every pool exhausted so far and each pool's raw reset text, and the task keeps its original failure.

**Expiry and clear (#350, SP-843):** the hop does not strand the batch on the fallback pool forever. It ends in one of two ways, and both journal **`batch.quota_fallback_cleared`** with `reason`, `fromProfile`, `toProfile`, `exhaustedPool`, and `resetAt`:

- **Expiry.** The engine parses the exhausted pool's reset text when it applies the hop and stores it as `resetAt` (epoch ms) on `state.resilience.quotaFallback`. Z.ai `YYYY-MM-DD HH:MM:SS` is read as **UTC+8** (the provider prints local time without a zone); Google `retry in <N>s` is relative to the hop time. Once `now >= resetAt + 5 minutes`, the next worker run deletes the hop (`reason: "expired"`, journaled once), spawns on the primary profile, and a later quota error may hop again. A reset text that does not parse (for example Kimi `10pm PT`, or no reset text) **never expires** — clear it by hand.
- **Operator clear.** `spine batch quota-fallback clear` deletes the hop (`reason: "operator"`) and prints the next command (`spine batch retry <taskId>` for each failed task, then `spine batch resume`). It works only on a **paused / failed / needs_retry** batch (pause a running batch first) and errors when no hop is active. Plain `spine batch retry` never clears the hop — clearing is always explicit.

Use the operator clear when the primary pool has reset but the hop has not expired (unparsable reset text, or you are inside the 5-minute grace), or when the fallback pool is also exhausted: `spine status --diagnose` then names the command.

**Operator surface:** `spine status --diagnose` shows the exhausted pool and its reset time — **shown raw, in provider local time**, exactly as the provider printed it — plus the active fallback and a paste-ready release-manifest line:

```text
Agent pin override: yes (<date>, auto quota fallback <pool> -> <profile>, batch <id>)
```

While a hop is active, the diagnosis also prints `Quota fallback expires <iso>` (or `no parsable reset time`) and, when the fallback pool is exhausted too, suggests `spine batch quota-fallback clear`. When no fallback is possible, the diagnosis shows the reset time instead of implying an immediate retry will work; a `provider_overloaded` assessment says retry is reasonable. `spine doctor` includes the fallback profile's worker in its quota-risk targets and warns (advisory — never fails preflight) when the fallback worker resolves to the **same pool** as the active worker: a fallback that can never help.

**Policy (failover, not escalation):** quota fallback changes the provider pool, not model strength, so it is **allowed mid-release** and does not violate the #248 one-pin rule — which still bans *escalating* models on quota/403 or launch storms. Record the fallback in the release manifest by pasting the `Agent pin override` line above. See [spine-release-operator](../../skills/spine-release-operator/SKILL.md).

**Interim workaround retired:** the manual procedure from #329 (record the manifest override, `spine settings set agents.activeProfile <profile>`, `spine batch retry <taskId>` per quota-failed task, switch back at release end) is **no longer needed** once `agents.quotaFallbackProfile` is set — the engine performs the same switch automatically, journaled, sticky, and without editing config. Manual `activeProfile` switching remains available when no fallback profile is configured.

**Out of scope:** reviewer and supervisor fallback, automatic backoff on transient overload, and scheduling a resume at the provider reset time.

#### Review honoring hardened (#328, SP-812, SP-813)

- **Worker-launched test commands can no longer write into the live batch journal** through inherited worker env (`SPINE_JOURNAL_ATTACH` / `SPINE_BATCH_ID` / `SPINE_PROJECT_ROOT` / `SPINE_TASK_ID`): the `spine review step` CLI only uses the env-derived journal context for `--type plan` / `code` (the legitimate worker tool path); `--type final` without an explicit journal does not journal. Tests that spawn CLI or worker processes strip the live-journal keys via `tests/helpers/live-journal-env.mjs` (`withoutLiveJournalEnv`), and `npm test` sets `SPINE_SUPPRESS_JOURNAL_ATTACH=1`.
- **Foreign stub verdicts and out-of-folder artifacts are refused:** the honor path skips journaled `review.completed` events with `stub: true` in a live (non-stub) batch (`stub_verdict_in_live_batch`) and verdict artifacts outside the task folder (`artifact_outside_task_folder`), journaling **`review.honor_rejected`** once per rejected event instead of honoring them. Legitimate honors (`honorReason: "spawn_timeout_with_done"`, relative artifact paths inside the task folder, stub batches) are unaffected.
- **Contract verification runs before a final-review honor** completes the task — a task can no longer complete through the honor fast path without `contract.verified` being journaled first.

#### Reviewer no-artifact re-spawn (#332, SP-814)

A reviewer that exits without writing its artifact (empty model turn, exit 0) — previously an immediate `*_review_spawn_failed` — is **re-spawned once automatically** (same prompt, same artifact path), journaled as **`review.spawn_retry`** with `reason: "no_artifact"` or `"spawn_failed"`. Every failed attempt persists a redacted, tail-capped log at `.spine/runtime/<batchId>/lanes/lane-<n>/reviewer-output-<taskId>-<reviewType>.log`; `review.spawn_retry` and `review.failed` payloads carry **`reviewerOutputLogRef`** plus a bounded **`outputTail`** (stderr + stdout, ≤ 2 KB), so empty turns can be told apart from crashes.

#### `pending_lane_land` suppressed while the engine is live (#330, SP-815)

`spine status --diagnose` no longer reports **`pending_lane_land`** or recommends **`spine batch salvage`** while the batch engine process is alive **and** the raw batch state still shows live activity (phase `running` or a task still `running`). A lane `.DONE` is reconciled before the engine finishes that task's code and final review, so mid-wave the lane can still be landed by the engine itself — salvaging then would race it. Salvage guidance returns once the engine has exited or the state is terminal (a crashed engine with a stale `running` phase still gets it).

#### Glob engine: micromatch → picomatch (SP-817)

Glob matching (file-scope checks, Cursor rules selection) now uses **`picomatch`** (`^4.0.7`); **`micromatch` was removed** — it was the last runtime path to the `braces` audit-high advisory (GHSA-vfj7-8cjw-p6xm). Call semantics are unchanged (`picomatch(patterns, { dot: true })(str)` is equivalent to the previous `micromatch.isMatch` calls).

### Final review spawn timeout (`final_review_timeout`)

When the journal shows **`review.started`** (final or code) with **no** matching **`review.completed`** / **`review.failed`**, and lane `pi` reviewer children stay alive past the stall budget, the engine was blocked on a hung reviewer spawn (batch `20260617T164948`, SP-279).

**Symptoms:** `phase: running`, multiple tasks stuck `running` with `.DONE` in lane worktrees, pending wave tasks never scheduled, engine PID alive, last journal line is `review.started` for final review.

**Recovery:**

1. Inspect journal tail: `.spine/runtime/<batchId>/journal/events.jsonl` — look for `review.failed` with `reason: review_timeout` after SP-279 (fail-closed terminal event).
2. If still hung on pre-fix engine: `spine batch resume --force` after confirming reviewer PIDs are stale, or wait for reviewer timeout (`SPINE_REVIEW_TIMEOUT_MS` / per-task stall budget).
3. Retry failed lane: `spine batch retry <taskId>` then `spine batch resume --attached --force`.

Reviewer spawn uses **async** `pi` with timeout aligned to **`resolveReviewSpawnTimeoutMs`** (same stall budget as workers). Override for tests or emergencies: `SPINE_REVIEW_TIMEOUT_MS`.

### Reviewer provider errors (`*_review_provider_error`)

`plan_review_provider_error`, `code_review_provider_error`, and `final_review_provider_error` (SP-820) mean the reviewer `pi` process spawned but the model provider rejected the request — a terminal 4xx payload in the reviewer output — so no verdict was produced. Like spawn failures and timeouts, this is review **infrastructure** failing, not the implementation: `spine status --diagnose` reports `needs_retry`, and recovery is re-review (`spine batch retry <taskId>` → `spine batch resume`).

**Where the provider message lives:** the journal `review.failed` event carries `reason: review_provider_error` plus `providerMessage` (and `httpStatus` when the provider returned one); the full reviewer output is in `.spine/runtime/<batchId>/lanes/lane-<n>/reviewer-output-<taskId>-<reviewType>.log`.

**Rule out context-rewriting extensions:** `spine doctor` lists installed pi packages that register `context`, `context_with_system`, or `before_provider_request` hooks (check label "pi extensions rewriting reviewer context"). It warns only when `agents.reviewer.loadUserExtensions` is `true` — with the default isolation (`pi -ne`) those packages never load in reviewers. Context: in v2.27.0 the third-party `pi-headroom` extension rewrote reviewer context and broke every Gemini review with HTTP 400, which motivated reviewer isolation (#334).

### Hung reviewer with on-disk artifact (`artifact_ready`)

When the journal shows **`review.started`** followed by **`review.completed`** with **`honorReason: artifact_ready`**, the engine honored a terminal on-disk review artifact while the reviewer `pi` child was still running (batch `20260618T000943`, SP-282/SP-294, issue #5).

**Symptoms (pre-fix):** reviewer wrote APPROVE to `{taskFolder}/.reviews/{step}-*.md` within minutes, but the engine waited the full **`resolveReviewSpawnTimeoutMs`** (~90 minutes for S tasks) before **`spawn_timeout_with_done`** honor.

**Expected (post-fix):** completion within poll interval plus mtime quiescence (typically seconds with defaults), hung child terminated, journal **`review.completed`** with **`honorReason: artifact_ready`**.

**Operator action:** Usually none — the batch proceeds. If an artifact exists but honor did not trigger, confirm the file contains a parseable terminal verdict (APPROVE/PASS) and is not still being written. Diagnostic overrides only: `SPINE_REVIEW_ARTIFACT_POLL_MS`, `SPINE_REVIEW_ARTIFACT_QUIESCENCE_MS`.

### Review crash state drift (`state_drift` after `review.started`)

When the engine crashes after journaling `review.started` but before `review.completed` and `task.completed`, the task remains stuck as `status: "running"` even though `.DONE` exists and a review artifact with a terminal verdict is on disk.

**Symptoms:** `spine status --diagnose` reports `state_drift`; journal has `review.started` with no matching `review.completed`; `.DONE` and review artifact (`.reviews/{step}-*.md` or `.reviews/final-*.md`) exist in the lane worktree.

**Self-healing (SP-484 / #131):** On `spine batch resume`, two mechanisms recover automatically:

1. **Artifact honor at any attempt count:** `findCompletedCodeReview` and `findCompletedFinalReview` check for existing review artifacts regardless of `codeReviewAttempt` / `finalAttempt` value. When a valid APPROVE/PASS artifact is found, the engine honors it and journals `review.crash_recovered`.
2. **Orphaned review reconciliation:** `reconcileOrphanedReviewEvents` detects orphaned `review.started` events, reads the on-disk artifact, and synthesizes `review.completed` + `task.completed` events with `synthesizeReason: orphaned_review_crash_recovery`.

**Manual recovery (if self-healing does not trigger):**

```bash
spine batch retry <taskId>
spine batch resume --attached --force
```

**Diagnosis in journal:**

| Event | Meaning |
|-------|---------|
| `review.crash_recovered` | Engine honored pre-existing artifact at attempt > 0 |
| `review.completed` with `synthesized: true` | Orphan reconciler synthesized missing completion |
| `task.completed` with `synthesized: true` | Orphan reconciler synthesized missing task completion |

Incident reference: [20260605-retry-state-drift.md](../incidents/20260605-retry-state-drift.md).

### Final review nested spawn (`final_review_spawn_failed`)

When the real-pi **worker** finishes (`.DONE` on disk) but the batch fails with **`final_review_spawn_failed`** / journal **`review.failed`** reason **`nested_spawn_blocked`**, the spine CLI inherited **`SPINE_WORKER_RUNNER`** from an active pi worker session (SP-195). Reviewer spawn is intentionally blocked inside worker sessions.

### In-worker `spine_review_step` skip (SP-278)

When workers call **`spine_review_step`** inside a pi worker session, the tool returns **`skipped: true`** with exit 0 (not `isError`). Journal records **`review.skipped`** with `reason: nested_spawn_blocked` instead of **`review.failed`**. This is expected — the batch engine runs plan/code/final review after worker `.DONE`.

Since SP-695 (#250), the engine-owned **plan** review phase (`runPlanReviewPhase`) actually executes after worker success for Review Level ≥ 1 — before the code (RL≥2) and final (RL≥1) phases, on both the success path and `batch resume`. It journals `review.started` / `review.completed` / `task.verdict_recorded` with `reviewType: "plan"`, honors a prior in-worker plan APPROVE from the journal or artifact instead of re-spawning, re-invokes the worker on REVISE (fail-closed on exhaustion), and uses `agents.reviewer.plan` model/thinking pins for the reviewer spawn.

Workers should **not** retry or treat the skip as failure. Task PROMPTs for real-pi batches should not require in-worker review calls (see `skills/create-spine-tasks/references/prompt-template.md`).

### Resume stall after `worker.rules_selected` (SP-309 / issue #13)

**Symptoms:** `batch resume --attached --force` restarts the worker (`task.started` with `resumed: true`, `worker.rules_selected`), then journal freezes and both `enginePid` and `workerPid` are dead. Diagnosis may show `engine_orphaned` when the journal tail includes `batch.resumed` + `worker.rules_selected`.

**Recovery:**

1. `spine status --diagnose` — prefer `spine batch resume --attached --force` when headline cites engine death after resume stall.
2. Detached `spine batch resume --force` (without `--attached`) defaults to `--wait-terminal` for orphan diagnoses and blocks up to **2 hours** while the attached child engine runs.
3. If plan `review.failed` with `nested_spawn_blocked` is still in the journal (pre-SP-278 PATH), retry the task first: `spine batch retry <taskId>`.

### Worker exited without `.DONE` (SP-313 / issue #18)

**Symptoms:** Task fails in seconds with journal `lane.died` → `task.failed`, output `pi exited but .DONE was not created`, `doneFound: false`, `changedFileCount: 0`. `spine status --diagnose` reports **`worker_done_missing`** (not `worker_orphaned` or generic `needs_retry`). Headline cites `.spine/runtime/<batchId>/lanes/lane-<N>/worker-output-<taskId>.log` and the last worker output lines.

**Cause:** pi or agent session exited before writing `.DONE` — launch/config error, prompt rejection, or early tool failure. This is **not** an orphan stall (worker PID already exited and batch-state marks the task failed).

**Recovery:**

1. Read the worker output log path from `--diagnose` headline (or `spine journal follow` → `task.failed` → `workerOutputLogRef`).
2. Fix the underlying blocker (config, PROMPT, credentials, model error) in the lane worktree if needed.
3. Retry in place:

   ```bash
   spine batch retry <taskId>
   spine batch resume --attached
   ```

**Do not** use `spine batch resume --attached --force` orphan recovery — the worker already terminated cleanly without completing the task.

### Plan review `review.failed` + `worker_orphaned` (SP-308 / batch 20260619T020951)

**Symptoms:** Journal shows **`review.started`** (plan, step 0) then **`review.failed`** with `reason: nested_spawn_blocked` (not **`review.skipped`**). Dashboard later reports **`worker_orphaned`** for the same task (~14h stall in batch `20260619T020951` / SP-306).

**Cause:** Stale global **`spine` on PATH** (e.g. v1.0.1) running pre-SP-278 behavior, or operator invoked review from a worker session before skip semantics landed.

**Recovery:**

1. `spine doctor` — if **stale PATH spine** is reported, use `node bin/spine.mjs` from the checkout for all batch commands (or re-`npm link` to refresh the global).
2. `spine status --diagnose` — headline should cite plan `nested_spawn_blocked` and suggest **`spine batch retry <taskId>`** (or `node bin/spine.mjs batch retry …` when PATH is stale).
3. Retry and resume:

   ```bash
   spine batch retry SP-306
   spine batch resume --attached --force
   ```

**Prevention:** `spine preflight` fails when PATH `spine` version ≠ package (SP-308). Prefer `node bin/spine.mjs batch start …` when developing pi-spine itself.

1. Confirm worker output exists: lane worktree `.DONE`, file-scope artifacts, plan review APPROVE in journal.
2. Run recovery from a **clean shell** (unset worker session env — at minimum `SPINE_WORKER_RUNNER`, `SPINE_JOURNAL_ATTACH`, `SPINE_BATCH_ID`, `SPINE_PROJECT_ROOT`):

   ```bash
   spine batch retry <taskId>
   spine batch resume --attached --force
   ```

3. Resume with `.DONE` on disk skips re-spawn and commits the lane; proceed with gate → integrate → complete.

Consumer pilot evidence: batch `20260614T002449` (SP-233), adoption fixture temp repo.

### Dismiss and complete (terminal limbo)

When tasks are green but the batch record is stale (common after Taskplane manual recovery):

```bash
spine status --diagnose

# Work already merged to main manually:
spine batch complete --detect-manual-merge

# Clear batch without claiming merge:
spine batch dismiss --reason "manual recovery"

# Normal happy path after integrate:
spine batch complete
```

**Worker tree teardown (SP-609 / #194):** abort, dismiss, stall timeout, and hung-worker teardown kill the tracked lane `workerPid` **and** its descendants (nested `pi` / tool children). If a leftover `pi` still appears after teardown (rare race or pre-existing orphan), detect and clean up:

```bash
# List pi processes tagged with this batch (env inherited by workers):
pgrep -af "SPINE_BATCH_ID=<batchId>" || pgrep -af '[p]i '

# Confirm before kill — only processes for the finished batch:
kill -9 <pid>
```

**Never** edit `.pi/batch-state.json` or `.spine/batch-state.json` by hand. pi-spine archives to `.spine/runtime/<batchId>/archive/` first.

**Crash-safe persistence:** `.spine/batch-state.json` and `.spine/runtime/<batchId>/gate.json` are written atomically (temp file + rename). A crash mid-write should leave the previous file intact or the new complete file — never torn partial JSON. The append-only journal and run-metrics paths are unchanged.

---

## 7. Dashboard

Local SSE UI for batch, lanes, gate, and journal (default port **8109**, avoids Taskplane 8099).

```bash
spine dashboard              # preferred port; auto-falls back to ephemeral if busy
spine dashboard --port 8110  # strict — fails if 8110 is busy
spine dashboard --port 0     # always an OS-assigned ephemeral port
```

In pi: `/spine-dashboard`

- URL prints on listen (e.g. `http://127.0.0.1:8109`)
- **Port fallback (#388):** when the preferred port (default **8109** or `dashboard.port` in `.spine/spine-config.json`) is busy, the server binds an OS-assigned ephemeral port and the banner prints `Note: preferred port N busy — bound ephemeral port M` — the move is never silent. An explicit **`--port N>0` is strict**: busy exits 1 with ``Dashboard port N is already in use (--port N). Free the port or run `spine dashboard --port 0` to bind an ephemeral port.`` instead of falling back.
- **Loopback-only Host (SP-870/#316):** requests whose `Host` header is not `127.0.0.1`/`localhost` (with the listen port, when a port is present) get 400 — access via other hostnames/DNS aliases is intentionally refused; concurrent SSE clients cap at 32 (further tabs get 503)
- **Default view** (always visible): diagnosis banner (`headline`, `suggestedCommand`, action chips) and integrate gate status when applicable — same reconciliation fields as `spine status` (no `--diagnose` required). Banner badge color follows **`diagnosis`**, not macro phase.
- **Active batch panels** (when a batch is reconciled): batch summary (raw `phase` + **macro phase** label), wave progress (wave index + macro phase), lane table (includes **Phase** column — worker/review activity inferred from journal events; **Elapsed**, **Done**, and **Rate** throughput columns — task-based elapsed time, completed task count, and tasks/hr derived from journal and run-metrics; **status row highlighting** — failed tasks red with `❌ FAILED — {exitReason}`, succeeded green with `✅ Done`, running amber), journal tail
- **Read-only** — run CLI commands from your terminal (action chips copy suggested commands)
- Keep the dashboard terminal open while it runs

Configure port in `.spine/spine-config.json`:

```json
"dashboard": { "port": 8109 }
```

A busy configured port behaves like the default — it auto-falls back to an ephemeral port with the busy→bound note in the banner, not an error.

When `diagnosis` is `needs_integrate`, the banner uses integrate styling even if raw `phase` is `completed`.

### 7.1 Run metrics (v1.3 — FR-UXB-06)

After batches complete, inspect per-task outcomes (model, duration, final verdict, contract result):

```bash
spine metrics show
spine metrics show --batch 20260610T140000
spine metrics show --batch 20260610T140000 --json
spine metrics show --last 20
```

| Field | Meaning |
|-------|---------|
| `laneNumber` | Lane that executed the task (1-based) |
| `durationMs` | Wall-clock task duration from `startedAt` to `endedAt` (milliseconds) |
| `finalVerdict` | `PASS`, `REVISE`, or `REPLAN` from final review |
| `contractOk` | Machine contract verifier result |
| `finalAttempts` | Final review attempt count (capped by `review.maxFinalAttempts`) |
| `outcome` | `completed`, `failed`, or `skipped` |

**Reviewer rows (#325):** each reviewer verdict or failure also appends a `recordType: "review"` row (`agentRole: "reviewer"`) with `reviewType` (`plan`/`code`/`final`), effective `model`/`thinking` (`inherit` when unpinned), `attempt` (1-based; a REVISE then PASS is attempts 1 and 2), `verdict`, `durationMs`, and `outcome` (`verdict`, `spawn_failed`, `timeout`, `provider_error`, or `blocked` with `failureReason`). **Reviewer usage (SP-880 / #338):** reviewers run `pi --mode json`, so a row also carries optional `tokensIn` / `tokensOut` / `estimatedUsd` when pi reported usage for that spawn — keys are omitted when pi reports none (no invented costs) — and `spine metrics show` by-role/by-model rollups attribute that spend (`byRole.reviewer`). `spine metrics show` prints a **Reviews by type and model** rollup (also `rollups.reviews` in `--json`), and `spine metrics quota` counts reviewer models toward pool usage (not toward task counts).

Data appends to `.spine/run-metrics.jsonl` when `metrics.enabled` is true (default). The path is added to `.gitignore` by `spine init`. If the file was committed before upgrading, `spine doctor` warns with `git rm --cached .spine/run-metrics.jsonl`; until then, preflight ignores append-only changes to that path. Disable collection with `"metrics": { "enabled": false }` in `.spine/spine-config.json`. v1.3 collects metrics only; `spine settings suggest-models` is deferred to v1.4. `spine doctor` hints when the metrics file exists.

---

## 8. Taskplane coexistence

Do **not** run Taskplane `/orch` and `spine batch start` on the same repo concurrently (PRD §22.1).

`spine doctor` and `spine preflight` inspect both:

- `.spine/batch-state.json` (pi-spine)
- `.pi/batch-state.json` (Taskplane)

| Situation | Action |
|-----------|--------|
| Active Taskplane batch | Finish or dismiss Taskplane batch before spine start |
| Migrating | `spine migrate-from-taskplane`, stub batch, then retire `/orch` |
| Dual active (error) | `spine doctor` names both IDs — dismiss one orchestrator |
| Taskplane limbo, tasks green | `spine batch dismiss` or `complete --detect-manual-merge` |

Same task folders (`taskplane-tasks/`, `PROMPT.md`, `dependencies.json`) work in both systems; only one orchestrator should own batch state at a time.

---

## 8.1 Stet code review (v2.27.x)

pi-spine uses **stet** for per-task LLM code review via Option A (baseline-at-setup + contract `reviewCommand` since v2.30.0, SP-845). See [stet integration overview](../stet-overview.md) §1.

### Preflight (operator)

Before starting a stet-gated batch:

1. **stet ≥ v1.4.0** on `PATH` (`stet --version`; `stet doctor` exits 0). The contract gate uses `stet list --min-severity/--min-confidence`, added in stet v1.4.0; an older stet falls back to gating on every active finding (with a stderr warning). Without stet at all the scripts degrade cleanly: `scripts/spine-worktree-setup.sh` prints `{"ok":true,"skipped":"stet not on PATH"}` and exits 0. `spine doctor` flags this too: its **stet version** check compares `stet --version` numerically against v1.4.0 and warns (`ok: true, warning: true`, with the install command) when stet is older or unparseable — advisory only, it never fails preflight or doctor.
2. **LM Studio** local server at `http://127.0.0.1:1234/v1` with model **`qwen/qwen3.8-27b`** loaded (stet SP-039 model comparison: fits in memory next to OpenJev; `qwen3-coder-next` does not). The model's LM Studio preset must have **Enable Thinking off** — reasoning tokens share `max_completion_tokens` (4096).
3. **OpenJev System One** critic server at `http://127.0.0.1:8080` running (config: `systemone_model = "openjev-latest"`, `systemone_timeout = "90s"`). If OpenJev is down, set `STET_CRITIC_ENABLED=false` to run without the second-pass critic.
4. Verify:

```bash
export STET_PROVIDER=openai
export STET_OPENAI_BASE_URL=http://127.0.0.1:1234/v1
export STET_MODEL=qwen/qwen3.8-27b
stet doctor   # expect: OpenAI-compatible API OK, Model: qwen/qwen3.8-27b
```

Config is committed at `.review/config.toml` so lane worktrees inherit settings without per-worker env exports. Secrets stay env-only (`STET_SYSTEMONE_API_KEY`).

### Required for spine batches: `SPINE_STET_NO_AUTO_FINISH=1`

**Export `SPINE_STET_NO_AUTO_FINISH=1` before `spine batch start` / `spine batch resume`.** This is required for batch runs, not optional:

- The engine re-runs the task Contract at final review (`contract.verified`), and `worktreeSetupHook` opens the stet session **once per lane**, not once per task.
- Without the flag, the worker's passing contract run calls `stet finish`, which clears the session. The engine's re-run — or the next task on the same lane — then starts a **fresh full review from the lane baseline**: it can resurface dismissed findings and re-review earlier tasks' diffs as if they were new.

Keep auto-finish (the default, no env var) for manual, one-off contract runs, where a fresh review is what you want.

### How it runs

| Phase | Mechanism | Command |
|-------|-----------|---------|
| Lane setup | `worktreeSetupHook` (`scripts/spine-worktree-setup.sh`) | `git rev-parse HEAD` → `stet start "$baseline" --allow-dirty --quiet`; writes `.review/spine-stet-baseline.ref`; prints `{"ok":true}` (no `node -e`; skips cleanly when stet is missing) |
| Contract verify | task `reviewCommand` (v2.30.0+, SP-845) | `scripts/spine-stet-contract-run.sh [lenient\|default\|strict] [task-id]` — restores session from baseline ref if needed; **do not** run `stet start HEAD` here (resets baseline → 0 hunks, no LLM review). Legacy packets still chain the script onto `testCommand`; new packets put it in `reviewCommand` |

### Lane commit keep paths: stet state survives serialized tasks (v2.29.0+)

The lane-commit sanitizer treats gitignored artifact roots as regenerable and runs `git clean -fdX` on them. Before v2.29.0 that included `.review/`, so the **second task serialized on a lane** lost the stet session and `.review/spine-stet-baseline.ref` the setup hook created — its contract then failed with `contract_failed` or re-reviewed earlier tasks' diffs from the lane baseline ([#349](https://github.com/beettlle/pi-spine/issues/349)).

Since v2.29.0 (SP-844), `lanes.laneCommitKeepPaths` (default `[".review/"]`) protects those roots: the sanitizer skips them, kept paths do not trip the `GitignoredDirtyWorktree` gate, and the session + baseline ref survive every lane commit. `spine settings set lanes.laneCommitKeepPaths ".review/, .other-state/"` adds roots; an empty list restores the old clean-everything behavior.

The workaround this replaces — the setup hook's second baseline copy under the git dir (`git rev-parse --git-path spine-stet-baseline.ref`, which `git clean` does not touch) and the task-scoped re-review in `scripts/spine-stet-contract-run.sh <level> <task-id>` — remains in place as a safety net for operators on older versions or with `laneCommitKeepPaths: []`.

Contract behavior (ported from the stet repo's dogfooding scripts, stet SP-035–SP-040):

- `stet run --strictness <level>` runs the review. A **`stet run` failure fails the contract with that exit code** and prints a hint (`stet doctor`; LM Studio / OpenJev up); the contract never calls `stet finish` after a failed run.
- Gating counts findings from **`stet list --min-severity "$SPINE_STET_MIN_SEVERITY" --min-confidence "$SPINE_STET_MIN_CONFIDENCE"`** (defaults `warning`, `0.8`). Findings below either threshold stay active but do not fail the gate; the script prints a stderr note when every finding is below threshold. Plain `stet list` (no flags) still shows all active findings, including gated-out ones. `stet status` also counts dismissed findings, so it is not used. A failing `stet list` exits 1.
- Findings at or above both thresholds → contract exits 1 with triage text; session stays open. Dismissing them (or raising the thresholds) turns the re-run green.
- Zero gating findings → `stet finish`, unless `SPINE_STET_NO_AUTO_FINISH=1` (required for spine batches, see above).
- Any strictness other than `lenient|default|strict`, or a `SPINE_STET_MIN_SEVERITY` outside `error|warning|info|nitpick`, exits 2 before touching stet.
- **stet older than v1.4.0** (no `--min-severity`/`--min-confidence` flags) gates on every active finding and prints a stderr warning — upgrade stet for threshold gating.

Non-code files (markdown, config, lockfiles, assets) are skipped via `exclude_patterns` in `.review/config.toml`.

### Review step: own timeout and policy (v2.30.0+, SP-845)

Since SP-845 the stet call lives in the packet's `reviewCommand` Contract field instead of chained onto `testCommand`. The review step runs **once**, only when the test step passed (a failed `testCommand` fails the contract and skips the review), and **never retries** — reviewers resume their own session, so a re-run would re-review.

- **`contract.reviewTimeoutMs`** (default 20 min, same 1000–14400000 bounds as `contract.testTimeoutMs`) bounds the review alone, so a slow local-LLM review can no longer eat the test step's 10-minute budget.
- **`contract.reviewPolicy`** decides what a failing review does. `blocking` (default) fails the contract with a `reviewCommand` check. `advisory` passes the contract but journals `contract.review_advisory` (taskId, exitCode, timedOut, summary) and appends a row to the task STATUS.md Discoveries table, so the failure stays visible without blocking lanes on local-LLM review noise. Set it with `spine settings set contract.reviewPolicy advisory`.
- Both keys validate in `src/config/contract.mjs` and are editable through `spine settings` (`contract.reviewTimeoutMs`, `contract.reviewPolicy`).

### Strictness by task

- S tasks, low risk → `lenient` or no stet gate
- M tasks → `default`
- Review / gate / security code → `default` or `strict`

### Known hazards (from stet dogfooding)

- **`stet finish` clears the session.** Re-running a contract after it passed starts a fresh review that can resurface dismissed findings and invent new ones. This is why `SPINE_STET_NO_AUTO_FINISH=1` is required for spine batches (above).
- **New-file diffs can produce hallucinated syntax findings.** The reviewer may report syntax or indentation defects that lint/typecheck/tests disprove. Tool output beats reviewer claims — dismiss with that evidence.
- **Dismissals survive line shifts (stet ≥ v1.4.0, stet #38).** A finding dismissed once stays dismissed when edits above it shift its lines; it resurfaces only if its own lines change. Do not expect line drift to re-surface old findings — audit with `stet list --min-severity info`.
- **Time budget.** The Contract `testCommand` wall clock defaults to 10 minutes per attempt; raise it with `contract.testTimeoutMs` (for example `spine settings set contract.testTimeoutMs 1800000` for 30 minutes). Since SP-845, stet reviews run in `reviewCommand` with their own budget (`contract.reviewTimeoutMs`, default 20 minutes) — only packets that still chain stet onto `testCommand` need to stretch the test timeout. Since stet v1.4.0, critic requests carry the reviewer's expanded context (imports and symbol definitions, up to 16384 characters), so critic-enabled reviews take longer — for stet-gated batches set `spine settings set contract.reviewTimeoutMs 1800000` (30 minutes). A first stet review of a small diff took ~3–5 minutes with the critic on stet v1.3.x; re-runs after dismissals are incremental (<1s). Use `maxParallel` 2 for stet-gated waves so lanes do not starve LM Studio.

### Triage

- `stet list` — active findings with IDs
- `stet dismiss <id> <reason>` — reasons: `false_positive`, `already_correct`, `wrong_suggestion`, `out_of_scope` (see `.cursor/rules/stet-integration.mdc`)
- `scripts/spine-stet-file-issues.sh [SP-XXX]` — file GitHub issues on beettlle/pi-spine with label `stet`

**Findings policy:** Project code defects → fix in the task diff, or file beettlle/pi-spine issues (`stet` label). stet reviewer bugs (bad prompt, parser, critic) → dismiss with a reason, record under Discoveries in the task STATUS, and file at https://github.com/beettlle/stet/issues. Never dismiss a real defect without a fix.

### State & feedback loop (`history.jsonl`)

Stet writes `.review/history.jsonl` only when feedback occurs: `stet dismiss <id> <reason>`, auto-dismiss during re-review, or `stet finish` when the session had findings. **Zero-finding sessions that finish do not create `history.jsonl`** — that is expected; stet ran, no dismissals were recorded.

| Symptom | Likely cause |
|---------|--------------|
| No `.review/history.jsonl` | No dismissals and no finish-with-findings yet (common in batches with 0 findings) |
| `stet optimize` fails or no-ops | Same — optimizer reads `history.jsonl` |
| Git notes on `refs/notes/stet` exist | Sessions finished; notes are analytics, not the optimizer input |

**When findings exist:** triage before the session auto-finishes — `stet list`, then `stet dismiss <id> <reason>` for each finding you accept as suppressed. Each dismiss appends to `history.jsonl` and feeds prompt shadowing.

**Contract failure → triage → re-run:** When contract verify reports findings, `scripts/spine-stet-contract-run.sh` exits non-zero and prints triage steps. Dismiss each finding (with reason), then re-run the task `reviewCommand` (or `scripts/spine-stet-contract-run.sh` alone). Do not dismiss project code defects without a filed issue or documented reason in `STATUS.md`.

**Session lifetime:** in spine batches the session stays open across the lane (`SPINE_STET_NO_AUTO_FINISH=1`, see above); the lane operator closes it with `stet finish` after integrate, or it is reused by the next task on the lane.

**Quality loop (optional cadence):**

```bash
stet stats    # dismissal rate, categories (reads history + git notes)
stet optimize # after enough dismissals; writes .review/system_prompt_optimized.txt
```

See [stet feedback loop brief](../features/stet-feedback-loop-brief.md) for v1.5.0 audit and next-release proposals.

### Gate evidence

v2.11.0+ adds an optional `testing.review` evidence slot (SP-674). Set it to `scripts/spine-evidence-review.sh` to attach a stet review of the full wave diff to the integrate gate evidence bundle:

```json
{
  "testing": {
    "review": "scripts/spine-evidence-review.sh"
  }
}
```

The script runs `stet start main`, `stet run --json`, and `stet finish` and emits the JSON review output to stdout; the engine captures this into the gate evidence bundle as `evidence/review-output.txt`. Active findings are evidence, not a gate failure — the operator reviews them before `spine gate approve`. If `stet` is not on `PATH`, the script prints a clear skip message and exits 0 so the gate does not fail on environments without stet installed.

Gate evidence commands also accept Phase A single allowlisted argv or `scripts/…` wrappers, plus Phase B allowlisted `&&` chains (see [v2.7.0 operator UX + evidence Phase B](#v270-operator-ux--evidence-phase-b-202-160)). Use `testing.review` for a dedicated review artifact; use `testing.build` with a wrapper if you prefer to combine build and review.

---

## 8.2 Quota snapshots and provider probes (v2.11.0)

v2.11.0+ adds `spine metrics quota` (SP-678–SP-680) to build a privacy-safe quota snapshot from the active agent model configuration and `.spine/run-metrics.jsonl`.

```bash
# Write a timestamped JSON report and print a short human summary
spine metrics quota

# Emit snapshot JSON to stdout
spine metrics quota --json

# Also write a self-contained HTML report beside the JSON file
spine metrics quota --open
```

Report paths:

- JSON: `.spine/reports/quota-snapshot-<ISO-timestamp>.json`
- HTML: `.spine/reports/quota-snapshot-<ISO-timestamp>.html` (only with `--open`)

The JSON report includes a `snapshotSource` (`estimate` / `absent` / `live`) and a per-provider `pools` map. Each pool shows expected models (from `spine-config.json`), observed models (from metrics), task count, duration, tokens, estimated cost, and drift. Reports are runtime artifacts under `.spine/reports/` and are never committed.

### Credential classes

Provider probes (SP-681) distinguish two credential classes:

- **Inference credentials** — the API keys used by worker/reviewer models during task execution (e.g., Z.ai, Kimi, Google provider keys in `~/.pi/agent/auth.json`). When a provider exposes a usage endpoint, probes may use these credentials read-only to enrich the snapshot with live usage.
- **Admin credentials** — separate Cursor Admin/Enterprise analytics or provider account keys that can see account-wide quota and billing. Probes that require admin credentials only run when an explicit admin key is configured.

Spine never reads credentials itself; probes run as optional adapters and fail closed. Inference keys are never promoted to admin endpoints.

### Degrade matrix

All probes are optional and fail-closed:

| Probe result | Pool source | Remaining headroom |
|--------------|-------------|-------------------|
| Provider returns usage and a configured limit | `live` | Computed (`limit - used`) |
| Provider auth missing / not configured | `estimate` or `absent` | `unknown` |
| Provider returns 403 (non-Enterprise, disallowed) | `absent` | `unknown` |
| Provider probe hard failure | `estimate` or `absent` | `unknown` |

Headroom, burn rate, and ETA are reported as **unknown** when limits are not available. No fake cost, invented remaining percentage, or guessed quota is emitted.

### Cross-links

- See [docs/QUICK-REFERENCE.md](../QUICK-REFERENCE.md) for `spine metrics show` usage rollups and `spine metrics quota` CLI flags.
- See [docs/stet-overview.md](../stet-overview.md) for the `testing.review` Approach 2 stet integration.

---

## 9. Troubleshooting

### Dev verification (pi-spine repo)

When developing or contributing to **pi-spine itself**, run these from the repo root after `npm ci`:

```bash
npm run release:check
```

`npm run release:check` runs the full local gate in CI order: `typecheck` → `lint` → `SPINE_WORKER_STUB=1 npm test` → `coverage:check`. Run this before `npm version` / push to avoid lint-only CI failures.

`npm run coverage:check` is a blocking coverage gate, not a report-only command. It fails when aggregate line coverage is below **77%**, aggregate branch coverage is below **75%**, or any configured per-file floor is missed. The recovery-module line floors are:

| Module | Minimum line coverage |
|--------|-----------------------|
| `src/batch/integrate.mjs` | 77% |
| `src/batch/integrate-worktree.mjs` | 85% |
| `src/batch/resume.mjs` | 78% |
| `src/batch/resume-multi-lanes.mjs` | 55% |
| `src/cli/sync-base.mjs` | 52% |
| `src/batch/lane-dirty-check.mjs` | 95% |

GitHub Actions CI runs `npm run coverage:check` directly, without `--if-present`; a missing script, test failure, or unmet threshold fails the job. Use `npm run test:coverage` when you want the same full-suite coverage report without threshold enforcement. Generated `coverage/` output stays untracked and ignored; do not commit it. Confirm with `git ls-files coverage` (expected: no output).

`npm run lint` runs ESLint on `src/`, `bin/`, `tests/`, and `scripts/` with `--max-warnings 0` (any warning fails, same as CI). GitHub Actions runs lint after typecheck on every push and pull request to `main`.

`npm run typecheck` runs TypeScript on `extensions/**/*.ts` plus batch modules via `tsconfig.batch.json` with `checkJs: true`. The include list covers the batch hot paths (`src/batch/engine.mjs`, `worker-host.mjs`, `worktree.mjs`, `state-io.mjs`, `state-guards.mjs`, `contract-exec.mjs`, `src/process/liveness.mjs`, `src/config/spine-config-load.mjs`), the `src/batch/engine-lanes/` modules plus the `engine-lanes.mjs` facade (since #266 Phase 2 / #283 — SP-770–SP-772), and — since #266 Phase 3 / #284 (SP-774–SP-776) — the reconcile cluster (`src/batch/reconcile.mjs`, `reconcile-batch.mjs`, `reconcile-orphan.mjs`, `reconcile-classify.mjs`, `reconcile-diagnosis.mjs`, `reconcile-diagnosis-context.mjs`, `reconcile-light-cache.mjs`) plus `src/doctor/run-doctor-checks.mjs`, all without `// @ts-nocheck`. Other batch modules still carry `// @ts-nocheck` and are tracked by the arch guard allowlist in `tests/arch/ts-nocheck-guard.test.mjs`.

### Contract `testCommand` false positives in worker environment (issue #132)

When final contract verification runs inside a **real-pi worker**, the `testCommand` subprocess inherits `SPINE_IS_WORKER=1` from `worker-host.mjs`. Pre-existing tests that call `startBatch` (or otherwise spawn a batch from inside a test) hit the `nested_batch_spawn_blocked` guard in `engine.mjs` (SP-482) and fail — even when the task's own code changes are correct, step checkboxes are complete, `.DONE` was written, and code review returned **APPROVE**.

**Symptom:** Batch diagnosis `needs_retry` + **`contract_failed`** after the worker finished normally. Journal shows `contract.verified` with `ok: false`; run-metrics uses `failureKind: contract`. Worker `STATUS.md` shows all steps complete and `.DONE` on disk.

**Cause:** Broad `testCommand` values such as `` `npm run typecheck && SPINE_WORKER_STUB=1 npm test` `` run the **full** suite inside the worker environment. Dozens of batch/adoption/cli tests intentionally call `startBatch`; under `SPINE_IS_WORKER=1` those calls return `nested_batch_spawn_blocked` by design — not because the lane task regressed.

**Observed incidents:** Batch `20260703T183108` — **SP-451** (journal read cache) and **SP-435** (sequence detached false failure) both failed final contract verify with full-suite `testCommand` while task-scoped work was correct. Same pattern appears in other real-pi lanes when PROMPT Testing step uses scoped commands but Contract `testCommand` runs the full suite.

**Diagnosis:**

1. `spine status --diagnose` — headline includes `contract_failed`; suggested next step is often `spine batch retry <id>`.
2. Open the lane worker's `spine-tasks/<task-id>/STATUS.md` — if steps and `.DONE` look complete, suspect false positive rather than incomplete worker work.
3. Inspect journal `contract.verified` / `contract.failed` for the task — stderr often lists many `nested_batch_spawn_blocked` failures from unrelated test files.
4. Re-run the PROMPT **Testing step** command from the lane worktree **without** `SPINE_IS_WORKER=1` (or run only the scoped test files listed in PROMPT). If those pass, the failure is environmental, not a product defect in the task diff.

**Resolution:**

1. Confirm the task implementation is actually correct (review verdict, scoped tests, lane diff).
2. Narrow `PROMPT.md` **## Contract** `testCommand` to match the Testing step (task-scoped files, or `` `true` `` for docs-only tasks). See [Cross-model PROMPT authoring](#cross-model-prompt-authoring-issue-84).
3. `spine batch retry <task-id>` — contract verify re-runs after PROMPT edit; no worker re-implementation required when only `testCommand` scope was wrong.

### Contract verify nested batch spawn in lane worktrees (issue #162)

When contract `testCommand` runs batch integration tests from a **lane worktree**, sanitized subprocess env clears `SPINE_IS_WORKER` (SP-491) but must **not** spawn live nested batch engines in the parent batch. `buildContractTestEnv()` moves `SPINE_BATCH_ID` → `SPINE_PARENT_BATCH_ID` and blocks `startBatch` when `projectRoot` is under `.worktrees/spine-*`.

**Symptom:** Journal shows rogue `spine.mjs batch start` PIDs under `.worktrees/spine-<batchId>/lane-*`; parent batch hits `state_drift` or duplicate resume engines.

**Resolution:** Guard is in `detectNestedWorkerContext` (SP-495). If nested engines appear, `pkill` rogue PIDs, `spine batch pause`, `spine batch retry <id>`, single `spine batch resume --attached --force`. Narrow contract `testCommand` to scoped tests when possible.

**Prevention:**

| Avoid | Prefer |
|-------|--------|
| Full `` `npm test` `` or `` `SPINE_WORKER_STUB=1 npm test` `` in Contract when Testing step is scoped | Same scoped command in both Testing step and Contract |
| Assuming full-suite green in a developer checkout implies lane contract verify will pass | Treat worker env (`SPINE_IS_WORKER=1`) as distinct from operator shell |
| Interpreting `contract_failed` as bad code when STATUS + review are green | Follow diagnosis above before rewriting implementation |

**Fix (SP-491):** Contract `testCommand` now runs in a sanitized subprocess that omits `SPINE_IS_WORKER` (see `buildContractTestEnv` in `src/batch/contract-verify.mjs`), so full-suite `testCommand` matches operator re-run behavior outside worker-host ([#155](https://github.com/beettlle/pi-spine/issues/155)). Scoped `testCommand` values remain faster and are still preferred for large suites.

**Historical note:** Before SP-491, operators saw false `contract_failed` when Contract `testCommand` ran the full suite inside worker env; the diagnosis steps above still apply when investigating older batches or custom contract runners that bypass `runContractTestCommand`.

### Scenario fixture registry

Central catalog for incident replays, stub batches, adoption fixtures, and test recipes. **Source of truth:** `tests/fixtures/scenarios/registry.json` (schema version 1). Module API: `src/fixtures/scenario-registry.mjs`.

| `kind` | Meaning | `fixturePath` |
|--------|---------|---------------|
| `incident` | Batch-state + journal tail for orphan/retry/resume regression | Required — JSON under `tests/fixtures/incidents/` |
| `stub` | Generated or README-only stub replay (e.g. SAT-020 stall) | Required |
| `adoption` | Git-backed consumer layout for install/batch drills | Required — directory under `tests/fixtures/` |
| `recipe` | Test-driven scenario without a dedicated fixture dir | Optional |

**Inspect the catalog** (pi-spine repo root; requires SP-332 `spine scenarios` CLI):

```bash
spine scenarios list
spine scenarios list --json
spine scenarios show adoption-smoke
spine scenarios show adoption-smoke --json
```

`list` prints one line per scenario: `id`, `kind`, and `title` (sorted by id). `show` prints all registry fields for one id (`description`, `fixturePath`, `batchId`, `tests`, `docs`, `relatedTasks`, `tags`). `--json` emits a single object or array for automation.

**Materialize incident/stub fixtures** (dev/dogfood only — writes `.spine/batch-state.json` and journal tail into the target repo):

```bash
spine scenarios materialize orphan-running-resume
spine scenarios materialize orphan-running-resume --force   # when active batch present
```

Materialize does **not** start a batch. Refuses when `.spine/batch-state.json` shows an active batch unless `--force` is passed.

**v1.8.1 reconciliation incidents** (Phase 59 / FR-STA-06; fixes in SP-512, SP-513):

| Registry id | Batch | Symptom | Fixture |
|-------------|-------|---------|---------|
| `v181-batch-20260705T210857` | `20260705T210857` | `state_drift` with lane `.DONE` + review APPROVE while cache `running` ([#170](https://github.com/beettlle/pi-spine/issues/170)) | `tests/fixtures/incidents/v181-batch-20260705T210857.json` |
| `v181-batch-20260706T052912` | `20260706T052912` | `engine_orphaned` after pause → SIGTERM → force resume with lane `.DONE` ([#184](https://github.com/beettlle/pi-spine/issues/184)) | `tests/fixtures/incidents/v181-batch-20260706T052912.json` |

Regression: `npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test tests/batch/incident-replay-v181.test.mjs`. Explore narrative: `spine-tasks/_explore/reconciliation-v181/findings.md`.

**Adoption smoke recipe** (`adoption-smoke` in the registry): operator entry point for pre-publish validation — typecheck plus stub adoption tests (no network, no real `pi`):

```bash
./scripts/adoption-smoke.sh
```

Equivalent targeted run:

```bash
npm run typecheck
SPINE_WORKER_STUB=1 node --test tests/adoption/fixture-batch.test.mjs tests/adoption/replan-needs-replan.test.mjs
```

Related registry entry `adoption-repo` points at the consumer fixture under `tests/fixtures/adoption-repo/` (AD-001 stub batch, AD-002 real-pi). See [bootstrap checklist](./bootstrap-checklist.md#adoption-fixture-smoke-target).

### `node bin/spine.mjs` vs global `spine`

| Symptom | Fix |
|---------|-----|
| `spine: command not found` | `npm link` from checkout, or `node /path/to/pi-spine/bin/spine.mjs …` |
| Global `spine` exits 0 with no output | Fixed in SP-099 — upgrade and run `spine version`; should print package info |
| Doctor warns **stale global spine** | `which spine` points at old build — re-`npm link` or use `node …/bin/spine.mjs`; **`spine preflight` fails** when PATH version ≠ package (SP-308) |
| Slash commands work, CLI wrong version | Pi uses linked package; shell uses stale PATH binary |
| CI / scripts | `SPINE_BIN="node ../pi-spine/bin/spine.mjs"` (see `./scripts/adoption-smoke.sh`) |

**Rule of thumb:** Developing pi-spine itself → always `node bin/spine.mjs` from repo root. Consumer pilot → `npm link` or explicit `node` path after every `git pull`.

### Task sizing vs batch stalls

Oversized task packets and wide parallel waves are the main cause of **stall_timeout** on real `pi` workers (workers alive but no checkpoint progress).

| Practice | Why |
|----------|-----|
| Target **S/M** tasks (≤4 implementation steps) | Fits stall grace + review cycles |
| Split **L/XL** epics into dependent tasks | Avoids 60m+ silent pi runs |
| Run **≤4** parallel M tasks per wave; land between waves | Batch `20260603T225112` stalled 5/8 tasks at once |
| Set `lanes.stallTimeoutMinutes` ≥ **120** for real `pi` | Template default; doctor warns if unset/low |
| Use PROMPT **Size:** S/M/L | Engine applies per-task floor (SP-088): M→180m, L→300m |
| Operator matrix / 2h+ external jobs | Add `stallTimeoutMinutes: 240` (or higher) to task `## Contract` (SP-314); optional `extendGraceOnFileScope: true` when only `STATUS.md` changes during the run |

`spine doctor` warns on oversized **pending** packets (XL, >4 steps, wide file scope). `skills/create-spine-tasks` documents decomposition rules.

#### Contract stall override (SP-314)

When a single task runs a long external job (matrix arms, remote CI) with little lane git/STATUS checkpoint progress, raise the **per-task** stall budget in `## Contract` instead of the global `lanes.stallTimeoutMinutes`:

```markdown
## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run typecheck && SPINE_WORKER_STUB=1 npm test` |
| stallTimeoutMinutes | 240 |
| extendGraceOnFileScope | true |
```

The engine applies `max(global, size floor, contract.stallTimeoutMinutes)` for both the worker stall loop and `SPINE_WORKER_PI_TIMEOUT_MS`. Set `extendGraceOnFileScope: true` when the worker only touches in-scope `STATUS.md` during the external phase (batch `20260620T043504` / SP-029 pattern).

### Stall diagnosis (5-minute path)

When a lane dies with `stall_timeout` or frozen heartbeats, use this flow before re-running a long batch. Full design: [stall-recovery-improvements-brief.md](../features/stall-recovery-improvements-brief.md).

```bash
spine status --diagnose
# Journal tail: .spine/runtime/<batchId>/journal/events.jsonl
```

| Step | What to look for | Action |
|------|------------------|--------|
| 1 | `lane.checkpoint_warning` | File-scope edits without commit — commit step work + `spine_report_progress` |
| 2 | `lane.stall_killed` → `logPath` | Read `.spine/runtime/<batchId>/lanes/lane-N/worker-output-<taskId>.log` for stderr tail |
| 3 | `lane.salvage_inspection` | Note `changedFileCount` / `dirtyPaths` — valid WIP may exist without `.DONE` |
| 4 | `task.failed` | Confirm non-empty `output` and `classification` |
| 5 | Retry | `spine batch retry <taskId>` (diagnose may suggest this when salvageable) |

**Lane config** (`.spine/spine-config.json` → `lanes`):

| Key | Default | Meaning |
|-----|---------|---------|
| `stallTimeoutMinutes` | 120 (template); 60 if unset | Hard silence timeout; use ≥120 for real `pi` workers |
| `stallGraceAfterProgressMinutes` | **30** (`spine init` template); **15** code fallback when unset | Extra grace after STATUS/commit/`task.step_completed` |
| `checkpointWarningMinutes` | 10 | Warn when file-scope activity lacks checkpoint |
| `extendGraceOnFileScope` | false | File-scope mtime must **not** extend stall grace |
| `workerOutputMaxBytes` / `workerOutputTailLines` | 262144 / 200 | Bounded worker log on terminal failure |
| `autoCommitOnStall` | false | Opt-in WIP commit on stall (§18.5 lane branch); default off |

**Contract config** (`.spine/spine-config.json` → `contract`, v2.0):

| Key | Default | Meaning |
|-----|---------|---------|
| `mode` | `required` | `required` — `## Contract` mandatory for non-legacy tasks; `optional` — warn only when missing; `legacy` — ignore Contract section |
| `legacyTaskIdPrefixes` | `["TP-"]` | Task IDs matching these prefixes use legacy Contract behavior regardless of `mode` |

Missing keys are merged on `loadSpineConfig` from template defaults (SP-141). Invalid `contract.mode` values fail config load with `CONFIG_CONTRACT_MODE_INVALID`.

**Stall grace default (template vs code):** `templates/spine-config.json` sets `stallGraceAfterProgressMinutes: 30` (SP-087 — longer grace for real `pi` workers). `src/batch/heartbeat.mjs` falls back to **15** only when the key is missing or zero in the loaded config. After `spine init`, the on-disk value is **30**; do not assume 15 unless you removed the key.

**Retry with salvage:** `autoCommitOnStall: false` (default) leaves uncommitted scoped work on the lane branch for human review before retry. When `autoCommitOnStall: true`, one scoped `wip(<taskId>): stall salvage …` commit may be created; atomic retry (§18.5) keeps that commit on the lane branch.

### Contract `fileScopeMustNotChange` failures (issue #63)

When journal `contract.verified` shows `testCommand` **pass** but `fileScopeMustNotChange` **fail**, code review may still APPROVE — the batch fails on contract gate only (`review_exhausted`).

**Symptom:** `contract.verified` payload with `field: fileScopeMustNotChange`, `ok: false`, and messages like:

```text
Contract fileScopeMustNotChange: forbidden change spine-tasks/SP-001/STATUS.md
Contract fileScopeMustNotChange: forbidden change spine-tasks/SP-001/.DONE
```

#### Serialized lane scoped verify (issue #62, SP-416)

When the planner serializes multiple tasks on one lane (`lane.tasks_serialized`), final contract verify scopes `fileScopeMustChange` and `fileScopeMustNotChange` to **this task only**:

| Mechanism | Behavior |
|-----------|----------|
| `resolveTaskStartCommit` | Reads journal `task.started` / prior `lane.committed` to find the lane HEAD at task start |
| Scoped diff | `taskStartCommit..HEAD` via `verifyContract` `sinceCommit` — excludes prior same-lane task commits |
| First task on lane | No prior anchor — falls back to cumulative `main...HEAD` (same as single-task lanes) |
| Parallel lanes | Unchanged — each lane branch typically has one active task per wave |

Regression coverage: `tests/batch/contract-verify-serialized.test.mjs` (task 2 passes `fileScopeMustNotChange` for paths only task 1 committed when `sinceCommit` is set).

#### Contract verify after pause/retry/resume (issue #105, SP-478)

After `spine batch retry` + `spine batch resume`, the engine may append a second `task.started` with `resumed: true`. Final contract verify must still diff from the **original** task-start baseline — not from the task's own `lane.committed` SHA (which would make `sinceCommit..HEAD` empty and false-fail `fileScopeMustChange` even when the lane commit is present).

| Mechanism | Behavior |
|-----------|----------|
| Baseline anchor | `resolveTaskStartCommit` uses the **first** matching `task.started` for the task in the batch journal |
| Same-task lane commit | Prior `lane.committed` events for the **same** `taskId` are excluded when resolving the start anchor |
| Payload commit | When the first `task.started` carries `taskStartCommit` (or alias keys), that SHA wins over journal inference |

**Symptom:** First final review passes; after operator pause/retry/resume, `contract.verified` fails with `fileScopeMustChange: no matching changes for <path>` while `git log` on the lane branch shows the required commit.

**Recovery:** No PROMPT edit required when the lane commit is correct — `spine batch retry <taskId>` and `spine batch resume` re-run verify with the stable baseline. If failure persists, inspect journal for missing first `task.started` or absent `taskStartCommit` on serialized lanes.

Regression coverage: `tests/batch/contract-resume-baseline.test.mjs`.

**Cause (remaining failure patterns):**

| Pattern | Why it fails |
|---------|--------------|
| `spine-tasks/**` in `fileScopeMustNotChange` | Workers must update `STATUS.md`, write `.DONE`, and may write `.reviews/` — orchestration artifacts, not product scope violations |
| Current task folder in must-not-change | Same — blocks required delivery paths for the running task |
| True scope violation on this task | Scoped diff still flags files the **current** worker changed in forbidden paths |

`fileScopeMustNotChange` is for **parallel lane** collision detection (concurrent lanes editing the same product path). On serialized lanes, scoped verify (SP-416) prevents false failures from prior same-lane commits; use disjoint `fileScopeMustChange` paths when `spine plan` reports overlap — do not rely on must-not-change for queue ordering.

> **Fail-closed git failures (#309, SP-867 / SP-951):** since SP-867 a `fileScopeMustNotChange` failure can also mean the lane `git diff` itself failed or timed out — the probe is `unknown` (journaled as `check.unknown`, SP-951) and the check fails closed instead of passing on an empty diff. If the journal messages cite the git failure instead of listing `forbidden change <file>`, fix git health in the lane worktree and retry; see [Fail-closed contract checks](#fail-closed-contract-checks-issue-309-sp-867).

**Fix:**

1. Edit `PROMPT.md` **## Contract** — remove `spine-tasks/**` and the current task folder from `fileScopeMustNotChange`.
2. Keep only product paths that parallel lanes must not touch, e.g. `extension/**`, `.spine/**` (not `spine-tasks/**`).
3. For failures on paths the **current** task legitimately touched, narrow must-not-change patterns or fix the worker scope — prior same-lane task paths should not fail after SP-416 when journal resolution succeeds.
4. `spine tasks validate <taskId>` then `spine batch retry <taskId>` and `spine batch resume`.

Authoring reference: [contract-template.md](../../skills/create-spine-tasks/references/contract-template.md#filescopemustnotchange-semantics).

### Graphify post-commit hook vs spine batches

When [graphify](https://github.com/beettlle/graphify) is installed with `graphify hook install`, the **post-commit** hook (`.git/hooks/post-commit`) launches a background rebuild of `graphify-out/` after **every** commit — including spine lane commits in `.worktrees/spine-<batchId>/lane-N/`.

**Observed pattern** (issue [#113](https://github.com/beettlle/pi-spine/issues/113)):

After a successful lane commit, `git status --porcelain` in the lane worktree may show:

```text
 M graphify-out/.graphify_labels.json
 D graphify-out/.rebuild.lock
 M graphify-out/cache/stat-index.json
?? graphify-out/.pending_changes
?? graphify-out/cache/ast/v0.9.4/<hash>.json
```

Spine classifies this as **`DirtyWorktree`** → `task.failed` → wave **`merge_blocked`** even when task implementation succeeded. The same hook output on the **main checkout** can fail preflight **git clean** before batch start.

**Mitigation (consumer repos — do this before spine batch dogfood):**

1. Add `graphify-out/` to `.gitignore` (generated cache — do not track in git).
2. If `graphify-out/` was previously committed, remove from the index once:

   ```bash
   git rm -r --cached graphify-out/
   git commit -m "chore: stop tracking graphify-out cache"
   ```

3. Re-run `spine preflight` — main checkout should be clean aside from ignored hook churn.

**Engine fix (pi-spine):** [SP-463](https://github.com/beettlle/pi-spine/issues/113) extends lane dirty-worktree hygiene (same family as [SP-427](https://github.com/beettlle/pi-spine/issues/73) coverage and [SP-430](https://github.com/beettlle/pi-spine/issues/95) gitignored paths) to treat gitignored `graphify-out/` as ephemeral hook output — lane merge does not fail when only that directory is dirty.

**Optional follow-ups** (not required for batch operation): defer graphify rebuild when spine lane env is set; document hook coordination in graphify itself.

### Common batch failures

| Problem | Command / fix |
|---------|----------------|
| `contract.verified` pass on `testCommand`, fail on `fileScopeMustNotChange` for `spine-tasks/**` | Remove `spine-tasks/**` from must-not-change; see [Contract fileScopeMustNotChange failures](#contract-filescopemustnotchange-failures-issue-63) |
| `contract.verified` fail on `fileScopeMustNotChange` with a **git diff failure** message (no `forbidden change` lines) | Fail-closed by design ([#309](https://github.com/beettlle/pi-spine/issues/309), SP-867 / SP-951) — the probe is `unknown`, journaled as `check.unknown`; fix git health in the lane worktree (index lock, broken HEAD), then `spine batch retry <taskId>`; see [Fail-closed contract checks](#fail-closed-contract-checks-issue-309-sp-867) |
| Preflight git dirty | Commit or stash; lanes need clean tree |
| `DirtyWorktree` / `merge_blocked` with only `graphify-out/**` dirty | [Graphify post-commit hook](#graphify-post-commit-hook-vs-spine-batches) — gitignore `graphify-out/`; engine auto-cleans gitignored hook output ([SP-463](https://github.com/beettlle/pi-spine/issues/113)) |
| `no-active-batch` while you think batch runs | Check `.spine/runtime/detached-engine.log`; `spine status --diagnose` |
| Worker stall | Follow [Stall diagnosis](#stall-diagnosis-5-minute-path); `spine status --diagnose` → worker log + `lane.salvage_inspection`; ensure `spine_report_progress` after steps |
| Stall salvage WIP | Set `lanes.autoCommitOnStall: true` to commit scoped File Scope + task folder on stall (default **false**). Journal `lane.salvage_commit`. Refused during merge, index conflicts, or hook failure. `spine batch retry` keeps WIP on the lane branch (PRD §18.5). |
| Review fail-closed | Fix reviewer feedback; re-run `spine review step` |
| Empty orch merge | Engine blocks complete — check task actually committed in lane worktree |
| Post-merge limbo (`running`, merges done, no gate) | Normal engine path auto-opens the gate immediately after the last wave merge (SP-280, SP-281, SP-358). Attached engines also finalize on `SIGTERM`/`SIGINT` when merges are done but the land loop has not finished (SP-316); if that fails, a detached resume engine is spawned automatically. If diagnose still shows limbo, run **`spine batch resume --force`** (detached fast path finalizes in-process without spawning a second engine). When global `spine` on PATH may be stale (`spine doctor` → “spine on PATH (stale)”), use **`node bin/spine.mjs batch resume --attached --force`** from the repo root |
| Integrate merge conflict (`MergeConflict`) | Merge aborted automatically — follow [§4.1 Integrate merge conflicts](#41-integrate-merge-conflicts-fr-ship-12); resolve in git on orch or `main`, then re-run land loop |
| Integrate sync timeout (`IntegrateTimeout`) | Merge ref landed but worktree sync timed out — [§4.2 Integrate sync timeout](#42-integrate-sync-timeout-issue-114); merge is safe on the ref, run `git checkout main && git reset --hard main` then `spine integrate` to retry sync |
| Orphaned engine after resume wedge | Detached resume kills stale PID **before** spawning the new engine (`prepareDetachedResumeEngineHandoff`, SP-254); check journal `engine.orphan_terminated`. If dashboard shows `state_drift` after a successful land loop, kill leftover `spine.mjs batch` processes and re-run `spine batch complete` |
| rules-manifest merge conflict (lane→orch) | Engine auto-resolves when only `.spine/rules-manifest.json` `generatedAt` differs (rules[] identical); merge keeps the newest timestamp. If rules[] differ, merge fails loud — run `spine rules sync` on one branch, commit, and retry the batch merge |
| `docs/PRD.md` merge conflict (lane→orch) | Engine auto-merges disjoint additive PRD hunks (common after merge-origin-main tasks); overlapping edits fail with recovery commands in `lastError` — resolve in lane worktree, commit, `spine batch resume` |
| Port 8109 in use | No action needed — the dashboard auto-falls back to an ephemeral port (banner prints the busy→bound note). Need a fixed port? `spine dashboard --port 8110` (strict — fails if busy) or stop the other dashboard |

### Atomic orchestration writes (SP-318+)

pi-spine persists orchestration artifacts with **temp file + rename** so crash mid-write does not leave torn JSON on disk:

| Artifact | Path |
|----------|------|
| Spine config | `.spine/spine-config.json` |
| Rules manifest | `.spine/rules-manifest.json` |
| Batch state / gate | `.spine/batch-state.json`, gate records |
| Evidence / salvage | `.spine/runtime/<batchId>/evidence/`, salvage bundles |
| Worker output log | `.spine/runtime/<batchId>/lanes/lane-N/worker-output-<taskId>.log` |
| Task completion | `<tasksRoot>/<id>/.DONE` |

Stub and agent-session workers write structured `.DONE` JSON (`{ "taskId", "completedAt" }`). Legacy empty or text `.DONE` markers remain valid for pending-task filtering. Partial JSON bodies are invalid and should not appear when workers use atomic writes.

**Fail-closed done marker (SP-569 / [#190](https://github.com/beettlle/pi-spine/issues/190)):** Reconcile, paused-resume promote, resume fast-path, and lane→orch merge require **`.DONE` committed on the lane task branch** (`git cat-file -e task/spine-lane-N-<batchId>:<tasksRoot>/<id>/.DONE`), not merely present in the worktree or implied by journal terminal events (`lane.completed`, `contract.verified`, review APPROVE). A worker that finishes `STATUS.md` without creating `.DONE` stays `running` until retry or manual fix — the engine does **not** auto-create `.DONE`.

**`skippedDoneOnDisk` journal field:** When reconcile or resume promotes a task whose `.DONE` was already on the lane branch before the normal `task.completed` journal line, the engine may journal `task.completed` with `skippedDoneOnDisk: true`. This means “completion journal synthesized during reconcile/resume,” **not** “`.DONE` was intentionally omitted.” If `.DONE` is missing from the branch, promote/merge is blocked (fail-closed).

### Worktree layout

| Path | Purpose |
|------|---------|
| `.worktrees/spine-<batchId>/lane-N` | Lane worktrees |
| `.spine/runtime/<batchId>/journal/events.jsonl` | Audit trail |
| `.spine/runtime/<batchId>/evidence/` | Gate evidence bundle |
| `<tasksRoot>/<id>/.DONE` | Task completion marker — structured JSON from spine workers; legacy empty/text still accepted (`spine-tasks/` or `taskplane-tasks/` — see [bootstrap checklist](./bootstrap-checklist.md#tasks-root-decision)) |

**Cleanup after complete/dismiss/abort:** When `lanes.cleanupWorktreesOnComplete` is true (default), `spine batch complete` and `spine batch dismiss` call `removeLaneWorktrees`, journal `batch.worktrees_cleaned`, and remove empty `.worktrees/spine-<batchId>/` shells. Hard abort (`spine batch abort --hard`) removes lane worktrees when `lanes.cleanupWorktreesOnHardAbort` is true (default) with the same journal event. Legacy batches completed before this behavior may leave `.worktrees/spine-<batchId>/` on disk.

**Operator cleanup CLI:**

```bash
spine cleanup worktrees --dry-run   # list stale batch dirs and dangling git worktree refs
spine cleanup worktrees --yes       # remove empty batch shells + git worktree prune
```

**Stale worktree warning:** `spine doctor` (and preflight via doctor) reports **stale worktrees** when `.worktrees/spine-*` directories exist for batch IDs other than the in-progress batch in `.spine/batch-state.json`.

To clean up manually after confirming no active batch (`spine status --diagnose`):

```bash
# One completed batch (repeat per stale batchId)
git worktree remove --force .worktrees/spine-<batchId>/lane-1
# ... lanes 2-N ...
rm -rf .worktrees/spine-<batchId>
git branch -D task/spine-lane-<N>-<batchId>   # when merged
```

To keep worktrees after terminal lifecycle (debugging), set `lanes.cleanupWorktreesOnComplete` to `false` in spine-config — expect doctor stale-worktree warnings until you remove dirs yourself.

### Flutter lane worktrees (#78, #80)

Flutter consumer repos often hit **contract verify** failures in lane worktrees while the main checkout passes: gitignored `pubspec.yaml` asset dirs missing from git-only worktrees ([#80](https://github.com/beettlle/pi-spine/issues/80)), and `flutter analyze` scanning polluted `build/SourcePackages` ([#78](https://github.com/beettlle/pi-spine/issues/78)).

**Engine hygiene (SP-458, #78):** When a task Contract `testCommand` includes **unscoped** `flutter analyze` (for example `flutter analyze && flutter test`), contract verify removes the lane worktree `build/` directory before running the command. Scoped analyze (`flutter analyze lib test`) is unchanged. Disable with `contract.flutterAnalyzerHygiene: false` in spine-config when you intentionally rely on `build/` during verify.

**Operator guide:** [flutter-worktree-guide.md](./flutter-worktree-guide.md) — symlink pattern via `worktreeSetupHook` + `SPINE_PROJECT_ROOT`, scoped Contract `testCommand`. **`spine init`** copies optional [`scripts/spine-worktree-setup-flutter.sh`](../../templates/spine-worktree-setup-flutter.sh) from the pi-spine template; customize asset paths, then set `"worktreeSetupHook": "scripts/spine-worktree-setup-flutter.sh"` in `.spine/spine-config.json`. **`spine doctor`** warns when gitignored pubspec assets exist on main but lanes would miss them without the hook (SP-459, closes [#80](https://github.com/beettlle/pi-spine/issues/80)).

### Get help from reconciliation

```bash
spine status --diagnose    # primary signal
spine next                 # suggestedCommand
spine next --execute       # run suggested dismiss/preflight (careful)
```

---

## Daily checklist (operator)

1. `git status` — clean working tree
2. `spine doctor` — no ❌ (warnings OK if understood)
3. `spine preflight`
4. `spine batch start <scope>` (stub or real pi)
5. Monitor: `spine status --diagnose` and/or dashboard
6. Land loop: gate → integrate → complete → push
7. Next batch: preflight again

---

## Related docs

| Doc | Purpose |
|-----|---------|
| [bootstrap-checklist.md](./bootstrap-checklist.md) | First-time consumer setup |
| [local-install.md](./local-install.md) | Install paths and PATH |
| [real-project-readiness.md](./real-project-readiness.md) | Phase 9 adoption plan |
| [real-pi-e2e.md](./real-pi-e2e.md) | Real-pi fixture validation |
| [README § Batch lifecycle](../../README.md) | Full CLI reference |
| [PRD](../PRD.md) | Normative requirements |
| [stall-recovery-improvements-brief.md](../features/stall-recovery-improvements-brief.md) | Stall epic (SAT-020), FR-STALL-* |
| [integrate-conflict-recovery.md](../design/integrate-conflict-recovery.md) | FR-SHIP-12 spike — merger-agent defer, manual integrate conflicts |
| [flutter-worktree-guide.md](./flutter-worktree-guide.md) | Flutter — gitignored assets, analyzer scope, worktree setup hook |
| [post-mortem-v2.7.0-batch-20260713T171709.md](../release/post-mortem-v2.7.0-batch-20260713T171709.md) | v2.7.0 land dogfood — F1–F4 taxonomy; basis for [v2.8.0 dogfood land](#v280-dogfood-land-recovery-205206207) |
