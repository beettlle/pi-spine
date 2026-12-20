# pi-spine bootstrap checklist

Copy-paste steps to adopt pi-spine on a **greenfield** repo, **repair an existing install**, or **migrate from Taskplane**, without touching production until you are ready.

**Prerequisites:** Node.js ≥ 22, Git, [pi](https://pi.dev). Install pi-spine from a checkout first — see [local-install.md](./local-install.md).

## Tasks root decision

Greenfield and Taskplane migration paths intentionally use different default folders. Pick one root per repo and keep `paths.tasksRoot` (or `SPINE_TASKS_ROOT`) aligned.

| Situation | Tasks root | Command / source |
|-----------|------------|------------------|
| **Greenfield** (new spine project) | `spine-tasks/` | `spine init` |
| **Taskplane migrant** (existing `taskplane-tasks/`) | `taskplane-tasks/` | `spine migrate-from-taskplane` or `spine init --tasks-root taskplane-tasks` |
| **Custom layout** | Your folder name | Set `paths.tasksRoot` in `.spine/spine-config.json` or `SPINE_TASKS_ROOT` env |
| **Adoption fixture** (pi-spine smoke only) | `taskplane-tasks/` | Pre-seeded under `tests/fixtures/adoption-repo/` |

Both roots use the same packet format (`PROMPT.md`, `STATUS.md`, `dependencies.json`). Completion markers live at `<tasksRoot>/<task-id>/.DONE`. `spine doctor` and `spine plan` read the configured root — mixing folders without updating config will hide tasks.

### Footprint modes: colocated today, sidecar planned

- **pi-spine dogfood:** this repository stays **colocated**, with Spine control-plane paths such as `.spine/` and `spine-tasks/` in the product checkout.
- **Consumer repositories:** the planned default is **sidecar**, tracked by [#390](https://github.com/beettlle/pi-spine/issues/390) and [#392](https://github.com/beettlle/pi-spine/issues/392). Sidecar will keep task packets, `STATUS.md`, and runtime state outside the product tree under the XDG layout `~/.local/share/spine/<projectId>/`.

**Not shipped yet:** `spine init --mode sidecar` is **not available**; do not use that flag. Current consumer setup remains colocated through `spine init` and the tasks-root options above. Until sidecar init and engine support land ([#392](https://github.com/beettlle/pi-spine/issues/392), [#393](https://github.com/beettlle/pi-spine/issues/393)), follow the [colocated release hygiene](#release-hygiene-colocated-installs) below and [#389](https://github.com/beettlle/pi-spine/issues/389) to keep Spine paths out of release artifacts.

Packet/`STATUS.md` locations under each mode and the absolute `paths.tasksRoot` / `paths.dataRoot` override semantics: [operator-runbook § Footprint modes](./operator-runbook.md#12-footprint-modes-where-packets-and-statusmd-live-issue-395).

**Upstream authoring (v1.3):** Before your first batch, read [upstream-execution-workflow.md](./upstream-execution-workflow.md) — how PRDs (or optional [zero-pi](https://pi.dev/packages/@gonrocca/zero-pi) explore/plan, or [spec-kit](https://github.com/github/spec-kit) constitution → spec → plan → tasks) become task packets, then `spine tasks validate` → `spine batch start`. pi-spine does not depend on zero-pi or spec-kit.

---

## Adoption fixture (smoke target)

The pi-spine repo ships a minimal consumer layout at **`tests/fixtures/adoption-repo/`** (registry id `adoption-repo`, kind `adoption`):

| Path | Role |
|------|------|
| `taskplane-tasks/AD-001-smoke/` | Review Level 0 smoke task |
| `taskplane-tasks/AD-002-real-pi-smoke/` | Review Level 1 real-pi smoke task |
| `taskplane-tasks/dependencies.json` | Task dependency graph (AD-001, AD-002) |

No `.spine/` config is checked in — bootstrap runs `spine init` on first use. Stub batch completion is marked by **`taskplane-tasks/AD-001-smoke/.DONE`** (worker also touches `DONE.txt` when using real pi).

**Operator smoke recipe** (registry id `adoption-smoke`, kind `recipe`): typecheck plus stub adoption integration tests — no network, stub workers only.

Run the automated smoke:

```bash
./scripts/adoption-smoke.sh
# or from pi-spine repo root:
SPINE_WORKER_STUB=1 node --test tests/adoption/fixture-batch.test.mjs tests/adoption/replan-needs-replan.test.mjs
```

List all scenarios (including `adoption-smoke` and `adoption-repo`): `spine scenarios list` — see [operator-runbook § Scenario fixture registry](./operator-runbook.md#scenario-fixture-registry).

Use this fixture to validate install and batch wiring before pointing spine at your real project.

**Real-pi E2E (manual, optional):** after stub smoke passes, run [`real-pi-e2e.md`](./real-pi-e2e.md) / `./scripts/real-pi-adoption-e2e.sh --batch` against `AD-002-real-pi-smoke`.

---

## Greenfield bootstrap

In a **new or spine-free** application repository:

### 1. Read the quick start (README)

Follow the **[README quick start](../../README.md#quick-start)** for the high-level path: install → preflight/plan → batch → monitor → land.

For command detail and daily procedures, use **[QUICK-REFERENCE.md](../QUICK-REFERENCE.md)**, **[EXECUTION-FLOW.md](../EXECUTION-FLOW.md)**, and **[operator-runbook.md](./operator-runbook.md)**.

### 2. Install pi-spine

From your consumer repo (replace with your checkout path):

```bash
pi install /absolute/path/to/pi-spine -l
# optional CLI on PATH:
cd /absolute/path/to/pi-spine && npm link
```

See [local-install.md](./local-install.md) for `file:` dependencies and PATH troubleshooting.

**Optional — Cursor IDE rules:** If you develop with [Cursor](https://cursor.com), open the pi-spine checkout as the workspace. Rules under [`.cursor/rules/`](../../.cursor/rules/) load automatically in the IDE. For this repo, the primary subset is JavaScript/CLI (`javascript-3-development-standards.mdc`, `general-llm-anti-patterns.mdc`, `critical-rules-quick-reference.mdc`) plus task authoring (`taskplane-task-authoring.mdc`, `taskplane-worker-cursor.mdc`). Other language packs (Swift, Python, AWS, etc.) are optional. Phase audits: [`.cursor/rules/audit-workflow.mdc`](../../.cursor/rules/audit-workflow.mdc).

**Packaged spine rules (consumer repos):** pi-spine ships three spine rules (`spine-task-authoring.mdc`, `spine-worker-cursor.mdc`, `spine-operator-cursor.mdc`) under `templates/cursor-rules/`. Install them into your repo with `spine rules install` — it copies each packaged rule into `.cursor/rules/`, skipping files that already exist; add `--force` to overwrite. `spine doctor` runs a drift advisory that suggests `spine rules install --force` when an installed rule no longer matches the packaged copy. Run `spine rules sync` after editing `.cursor/rules/` to refresh the manifest.

**Spine batch workers (FR-WORK-05):** When `.cursor/rules/` exists, `spine init` copies `.spine/rules-profile.json`, runs discovery, and writes **`.spine/rules-manifest.json`** (committed to git). Workers auto-select rules per task using PROMPT File Scope (micromatch glob match) plus profile always-includes (`taskplane-worker-cursor.mdc` by default). Non-empty `config.standards` **append** after auto-selection. See [cursor-rules-discovery.md](../design/cursor-rules-discovery.md).

### 3. Initialize spine

```bash
spine init            # add --dry-run to preview without writing
```

`spine init` detects your project type (npm, Flutter, Python, Go, Rust, Swift) and writes the scaffold:

| Path | Content |
|------|---------|
| `.spine/spine-config.json` | Config with **detected `testing.*` commands** (per-ecosystem candidates validated against the gate-evidence allowlist — npm/cargo today; unmatched ecosystems stay empty with a `spine settings set testing.test "…"` hint), **detected `baseBranch`** (your git default branch, not a hardcoded `main`), and greenfield contract defaults (no `legacyTaskIdPrefixes` — Taskplane migrants only) |
| `.spine/rules-profile.json` | Worker rule-selection profile |
| `.spine/agents/` | Worker/reviewer/orchestrator agent stubs |
| `spine-tasks/` | Tasks root with `CONTEXT.md` and an empty `dependencies.json` (v1 `{version, tasks}` — init never overwrites an existing dependency graph, even with `--force`) |
| `docs/constitution.md` | Editable principles scaffold listed in `referenceDocs` |
| `.gitignore` | Spine runtime entries appended (`.pi/`, `.spine/runtime/`, `.spine/batch-state.json`, `.worktrees/`, …) |

Conditional additions:

- **`.cursor/rules/` present:** init also runs `spine rules discover` and writes `.spine/rules-manifest.json` — **commit the manifest** to git. Workers auto-select rules per task from it (see the step 2 notes).
- **Flutter repo (`pubspec.yaml` present):** init also copies `scripts/spine-worktree-setup-flutter.sh`. It stays inert until you set `worktreeSetupHook` in config — see [flutter-worktree-guide.md](./flutter-worktree-guide.md). Non-Flutter repos get no `scripts/` directory.

Init finishes with a numbered **Next steps** block: review `docs/constitution.md` and the detected `testing.*` commands, commit the scaffold (exact `git add` line printed), run `spine doctor`, optionally `spine rules install` (when a `.cursor/` directory exists), author your first task, run `spine preflight`.

Edit `docs/constitution.md` and confirm the detected `testing.*` commands before your first task packets so Mission and evidence commands reflect your project.

### 4. Commit the scaffold

Init does not commit for you. Run the `git add` / `git commit` lines it prints (typically):

```bash
git add .spine spine-tasks docs/constitution.md .gitignore
git commit -m "chore: spine init"
```

Commit right after init: `spine preflight` fails on a dirty working tree, so an uncommitted scaffold would block your first batch.

### 5. Add your first task

**Option A — authoring skill (recommended for PRD/epic work):**

In pi (after `pi install /path/to/pi-spine -l`), ask the agent to use the **`create-spine-tasks`** skill:

```text
Use create-spine-tasks to decompose docs/PRD.md into spine-tasks/ packets.
Start with Review Level 0 for a wiring smoke task, then M-sized implementation tasks.
Update spine-tasks/CONTEXT.md and dependencies.json.
```

Skill reference: [`skills/create-spine-tasks/SKILL.md`](../../skills/create-spine-tasks/SKILL.md).

**Option B — manual packet:**

Create `spine-tasks/<ID>-<slug>/PROMPT.md` (spine task packet format; Taskplane-interoperable). Start with **Review Level 0** for wiring checks.

Register dependencies in `spine-tasks/dependencies.json` when you have more than one task.

### 6. Doctor

```bash
spine doctor
```

Fix any ❌ failures before starting a batch. ⚠️ warnings (for example stale global `spine` on PATH) are documented in [local-install.md](./local-install.md).

### 7. Plan and preflight

```bash
spine plan pending
spine preflight
```

**Optional — environment overrides (FR-CFG-04):** runtime values override `.spine/spine-config.json` (precedence: **env > file**).

| Variable | Config field | Example |
|----------|--------------|---------|
| `SPINE_TASKS_ROOT` | `paths.tasksRoot` | `SPINE_TASKS_ROOT=alt-tasks spine plan pending` |
| `SPINE_MAX_LANES` | `lanes.maxParallel` | `SPINE_MAX_LANES=2 spine batch start pending` |

Inspect effective values and source with `spine settings show` or `spine doctor` (look for `source: env`).

Resolve reconcile hints (stale batch state, limbo worktrees) before `batch start`.

### 8. First batch (stub, then real pi)

**Stub (CI-safe, no real pi workers):**

```bash
SPINE_WORKER_STUB=1 spine batch start <task-id> --dry-run   # preview
SPINE_WORKER_STUB=1 spine batch start <task-id>
```

**Real pi workers** (after stub path is green):

```bash
SPINE_WORKER_STUB=0 spine batch start <task-id>
```

Monitor with `spine status` or `/spine-status` in pi. After batch completes, follow the land loop per [operator-runbook.md](./operator-runbook.md) (gate → integrate → complete).

**After your first batch:** For multi-wave development driven by an external agent (pi, OpenCode, Cursor), see [agent-orchestrated-waves.md](./agent-orchestrated-waves.md) — the recommended outer loop for hands-off batch execution across dependency waves.

**Flutter repos:** Lane worktrees omit gitignored pubspec assets and may carry stale `build/` artifacts. Greenfield init already copied `scripts/spine-worktree-setup-flutter.sh` for you (step 3) — set `worktreeSetupHook` to point at it, read [flutter-worktree-guide.md](./flutter-worktree-guide.md), and use scoped Contract `testCommand` (see [cross-model authoring](./operator-runbook.md#cross-model-prompt-authoring-issue-84)).

---

## Existing project or upgrade

Already initialized (`.spine/spine-config.json` exists) and refreshing the scaffold after a pi-spine upgrade, or recovering files you deleted?

- **`spine init --repair`** adds missing scaffold files and config keys and **never overwrites** existing ones (a second repair run is a no-op). `--tasks-root` is not accepted with `--repair` — the tasks root in your existing config is authoritative. On a project that was never initialized, `--repair` behaves exactly like plain init. Re-run the commit step (greenfield step 4) afterwards.
- **`spine deps init`** creates an empty `dependencies.json` in the tasks root (refuses when one already exists). Preflight treats a **missing** file as a ⚠️ warning — "planner treats as no dependencies" — and suggests exactly this command.
- **`spine deps repair [--write]`** repairs a present-but-broken `dependencies.json` (legacy edges format, bare task map, wrong version, invalid or unknown task IDs). Without `--write` it previews the repairs; with `--write` it rewrites the file. Preflight suggests `spine deps repair` for every broken-file case; doctor's ⚠️ advisories (including drifted packaged Cursor rules, `→ spine rules install --force`) never block.

---

## Migrate from Taskplane

For repos that already use Taskplane `/orch` and `taskplane-tasks/`:

### 1. Stop Taskplane batches

Do **not** run Taskplane `/orch` and `spine batch start` concurrently on the same repo. `spine doctor` and `spine preflight` inspect **both** `.pi/batch-state.json` (Taskplane) and `.spine/batch-state.json` (pi-spine) and fail with `suggestedCommand` when an active Taskplane batch would conflict (PRD §22.1).

### 2. Install pi-spine

Same as greenfield step 2 — `pi install /path/to/pi-spine -l`.

### 3. Preview config migration

```bash
spine migrate-from-taskplane --dry-run --source .pi/taskplane-config.json
```

Review mapped fields (tasks root, testing commands, lanes, gates).

### 4. Apply migration (or init)

**If `.pi/taskplane-config.json` exists:**

```bash
spine migrate-from-taskplane --source .pi/taskplane-config.json
```

**If no Taskplane config (tasks only):**

```bash
spine init --tasks-root taskplane-tasks
```

Agent stubs are copied on init; re-run init with `--force` only if you intend to overwrite.

### 5. Doctor, plan, first batch

Same as greenfield steps 6–8. Existing `taskplane-tasks/` folders and `dependencies.json` are reused.

### 6. Retire Taskplane orchestration

After a successful stub batch, remove or disable Taskplane `/orch` usage. Until then, rely on `spine doctor` / `spine preflight` mutual-exclusion checks before each spine batch.

---

## Release hygiene for colocated installs

Colocated spine installs commit control-plane paths next to product code: `.spine/` config, `{tasksRoot}/` packets, `.review/`. Runtime paths already gitignored by `spine init` (`SPINE_GITIGNORE_ENTRIES`: `.pi/`, `.spine/runtime/`, `.spine/batch-state.json`, `.worktrees/`, …) — the release risk is **committed** paths shipping in artifacts (source tarballs, npm packages). Strip before you ship.

This is **Phase A** (documented manual patterns). A `spine doctor` advisory and a `release-hygiene` apply command are tracked in [#389](https://github.com/beettlle/pi-spine/issues/389); sidecar footprint mode (tasks root outside the product tree) is tracked in [#390](https://github.com/beettlle/pi-spine/issues/390).

### `git archive` and source tarballs: `.gitattributes` `export-ignore`

`export-ignore` excludes paths from `git archive`, GitHub source archives, and tagged tarballs. Paths stay tracked and spine keeps working in your working tree. Root-anchor each entry (leading `/`) so nested directories with the same name don't match:

```gitattributes
# keep spine control-plane out of source archives
/.spine/       export-ignore
/spine-tasks/  export-ignore
/.worktrees/   export-ignore
/.review/      export-ignore
```

Replace `/spine-tasks/` with your configured tasks root (`taskplane-tasks/` for Taskplane migrants — see [Tasks root decision](#tasks-root-decision)). Verify: `git archive HEAD | tar -t | grep spine` prints nothing.

### npm publish: `"files"` allowlist (preferred over `.npmignore`)

npm ignores `.gitattributes`; `npm pack` ships based on the `"files"` allowlist in `package.json` or a `.npmignore` denylist. **Prefer the `"files"` allowlist** — only listed paths ship, so new stray top-level directories stay excluded by default:

```json
{
  "files": ["bin/", "lib/", "dist/"]
}
```

`.npmignore` inverts the default: everything ships unless you deny it, and forgotten paths are re-included silently. pi-spine itself ships via a `"files"` allowlist with no `.npmignore`. Verify: `npm pack --dry-run`.

---

## Verification

From pi-spine repo root (contributors and pre-publish validation):

```bash
npm run typecheck && npm test
```

Full suite: `npm test` (the test count changes with every release — no fixed number). Targeted subsets:

| Command | Scope |
|---------|-------|
| `npm run test:core` | All suites except `tests/batch/` |
| `npm run test:batch` | `tests/batch/*.test.mjs` only |
| `npm run coverage:check` | Full suite + ≥77% line coverage gate (SP-061) |

Use `npm run test:batch` or `npm run test:core` instead of appending directory paths to `npm test` (Node treats bare directories as test modules and reports false failures).

---

## Quick reference

| Step | Command |
|------|---------|
| Install | `pi install /path/to/pi-spine -l` |
| Init (greenfield) | `spine init` |
| Init (Taskplane tasks folder) | `spine init --tasks-root taskplane-tasks` or `spine migrate-from-taskplane` |
| Repair existing install | `spine init --repair` (adds missing files/keys, never overwrites) |
| Migrate | `spine migrate-from-taskplane --source .pi/taskplane-config.json` |
| Commit scaffold | `git add .spine spine-tasks docs/constitution.md .gitignore` then `git commit` (init prints the exact paths) |
| Health | `spine doctor` |
| Rules install (Cursor) | `spine rules install` (`--force` overwrites existing) |
| Rules sync | `spine rules sync` (after `.cursor/rules/` changes) |
| Dependencies file | `spine deps init` / `spine deps repair --write` |
| Preview work | `spine plan pending` |
| Preflight | `spine preflight` |
| Stub batch | `SPINE_WORKER_STUB=1 spine batch start <id>` |
| Adoption smoke | `./scripts/adoption-smoke.sh` (registry: `adoption-smoke`) |
| Scenario catalog | `spine scenarios list` / `spine scenarios show <id>` |
| Task authoring | `create-spine-tasks` skill in pi (see step 5) |

## Related docs

| Doc | Purpose |
|-----|---------|
| [local-install.md](./local-install.md) | Git/path install before npm publish |
| [operator-runbook.md](./operator-runbook.md) | Daily operator procedures |
| [real-project-readiness.md](./real-project-readiness.md) | Phase 9 adoption tiers and task map |
| [README](../../README.md) | Project overview and quick start |
| [QUICK-REFERENCE.md](../QUICK-REFERENCE.md) | Operator command reference |
| [EXECUTION-FLOW.md](../EXECUTION-FLOW.md) | Batch lifecycle and scheduling |
| [cursor-rules-discovery.md](../design/cursor-rules-discovery.md) | Cursor rules auto-discovery for workers |
| [flutter-worktree-guide.md](./flutter-worktree-guide.md) | Flutter lane worktrees — assets, analyze scope, setup hook |
