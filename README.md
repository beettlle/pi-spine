# pi-spine

[![CI](https://github.com/beettlle/pi-spine/actions/workflows/ci.yml/badge.svg)](https://github.com/beettlle/pi-spine/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/pi-spine.svg)](https://www.npmjs.com/package/pi-spine)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22.19.0-blue)](https://nodejs.org/)

**pi-spine runs parallel, multi-day coding-agent batches on a real git repo — isolated worktree lanes, checkpointed workers, and a human gate before anything lands on `main`.**

AI coding agents break down at scale in four predictable ways: a long session loses context halfway through a task, agents running in parallel collide on the same files, a crashed batch resumes without showing what already happened, and finished work merges without evidence it ever passed anything. pi-spine answers each one: task packets (`PROMPT.md` + `STATUS.md`) keep every worker on-script, dependency waves plus one git worktree per lane keep parallel agents in disjoint file scopes, an append-only journal makes every resume auditable, and a human gate blocks the merge until tests and reviews show real evidence.

## Who it is for

pi-spine is for operators who already use the [pi](https://pi.dev) coding agent and need more than one agent session on the same repo — a feature sweep across many files, a release cycle of small fixes, a refactor that must survive review before it lands.

Stay on plain pi — or on [Taskplane](https://pi.dev/packages/taskplane) — if you run one agent session at a time or want merges with no human in the loop. pi-spine keeps Taskplane's packet format and adds worktree lanes, cross-model review, and human gates; the full comparison (including [Babysitter](https://github.com/a5c-ai/babysitter) and the archived pi-conductor) is in **[Why pi-spine?](docs/adoption/why-pi-spine.md)**.

## Install

```bash
pi install npm:pi-spine
# or install the CLI globally:
npm install -g pi-spine
```

| Dependency | Minimum | Notes |
|------------|---------|-------|
| [Node.js](https://nodejs.org/) | ≥ 22.19.0 | `engines.node` in `package.json` |
| [pi](https://pi.dev) coding agent | ≥ 0.80.0 | `pi.minPiVersion` in `package.json` |
| Git | worktree support | each lane runs in its own worktree |

`spine doctor` warns when pi is older than the supported floor or when a stale global `spine` on PATH shadows your install. For git or path installs during development, see **[local-install.md](docs/adoption/local-install.md)**.

## Quick start

Tasks are staged in `spine-tasks/` — decompose a PRD into packets with the `create-spine-tasks` skill. First-time repo setup: **[bootstrap checklist](docs/adoption/bootstrap-checklist.md)**.

1. **Check your install.**
   ```bash
   spine init && spine doctor
   ```
   You should see `All checks passed!` — Node, git, pi, and your `.spine/` config all validate.

2. **Preflight before starting.**
   ```bash
   spine preflight
   ```
   All required checks pass (exit 0); anything that would block a batch start is named so you can fix it first.

3. **Preview the plan.**
   ```bash
   spine plan all
   ```
   You should see dependency waves — tasks grouped so a wave only runs work whose dependencies are already done — with the lanes assigned to each wave.

4. **Start the batch.**
   ```bash
   spine batch start pending
   ```
   Workers start on worktree lanes in dependency order and work through their packets to `.DONE`.

5. **Diagnose, then land.**
   ```bash
   spine status --diagnose
   spine gate status       # review the evidence the lanes produced
   spine gate approve      # open integrate once the evidence holds
   spine integrate         # merge the orch branch into main
   ```
   `--diagnose` prints a reconciled batch picture plus the suggested next action. The gate lists test and review evidence per lane; after approval, integrate merges the orch branch into `main`.

Full command reference: **[docs/QUICK-REFERENCE.md](docs/QUICK-REFERENCE.md)**.

## Commands at a glance

### CLI

| Command | Purpose |
|---------|---------|
| `spine init` | Create `.spine/` config and agent stubs |
| `spine doctor` | Validate Node, git, pi, config |
| `spine preflight` | Required checks before batch start |
| `spine plan all` / `pending` | Preview dependency waves and lanes |
| `spine batch start pending` | Run unfinished tasks in dependency order |
| `spine status --diagnose` | Reconciled batch diagnosis + next action |
| `spine batch pause` / `resume` | Stop or continue scheduling |
| `spine gate status` / `approve` | Review evidence; approve integrate |
| `spine integrate` | Merge orch branch → main |
| `spine dashboard` | Local SSE dashboard (default port 8109) |

### pi slash commands

| Command | Purpose |
|---------|---------|
| `/spine-plan all` | Preview waves and lanes |
| `/spine pending` | Start batch for pending tasks |
| `/spine-status` | Batch diagnosis + lane health |
| `/spine-gate` | Gate inspection and resolution |
| `/spine-integrate` | Merge orch branch after gate approval |
| `/spine-dashboard` | Start dashboard in background |

## How it works

```text
preflight → plan waves → batch start (worktree lanes)
    → workers (PROMPT/STATUS, .DONE) → lane merge → orch branch
    → gate approve → integrate → main
```

Waves serialize dependency groups; lanes parallelize disjoint file scopes within a wave. See **[EXECUTION-FLOW-DIAGRAMS.md](docs/EXECUTION-FLOW-DIAGRAMS.md)** and **[EXECUTION-FLOW.md](docs/EXECUTION-FLOW.md)** for lifecycle detail.

## Best-of-N (dev script)

`scripts/best-of-n.mjs` runs the same prompt through multiple pi models in parallel worktrees — for comparing outputs, not production batches. Git checkout only; not shipped on npm. See **[docs/QUICK-REFERENCE.md](docs/QUICK-REFERENCE.md)** (dev scripts) and `scripts/best-of-n.mjs`.

## Migrating from Taskplane

1. Install pi-spine in the same or a new repo.
2. `spine init` then `spine doctor`
3. Migrate config from `.pi/taskplane-config.json` (`spine migrate-from-taskplane`).
4. Run `/spine-plan all` and compare to your last Taskplane plan.

Do **not** run Taskplane and pi-spine batches on the same repo concurrently. See **[bootstrap-checklist.md](docs/adoption/bootstrap-checklist.md)**.

## Project status

**v1.1.0** on [npm](https://www.npmjs.com/package/pi-spine) and [pi.dev](https://pi.dev/packages/pi-spine). API may still evolve in patch releases; see git tags and **[docs/release/](docs/release/)**.

CI runs on every push and PR: typecheck, tests, coverage, and CLI smoke checks — see **[.github/workflows/ci.yml](.github/workflows/ci.yml)** and **[npm-publish.md](docs/release/npm-publish.md)**.

## Documentation

| Document | Purpose |
|----------|---------|
| [docs/PRD.md](docs/PRD.md) | Product requirements and implementation contract |
| [docs/QUICK-REFERENCE.md](docs/QUICK-REFERENCE.md) | Operator command reference |
| [docs/EXECUTION-FLOW.md](docs/EXECUTION-FLOW.md) | Batch lifecycle and scheduling |
| [docs/adoption/why-pi-spine.md](docs/adoption/why-pi-spine.md) | Positioning vs Taskplane, Babysitter, pi-conductor (archived) |
| [docs/adoption/operator-runbook.md](docs/adoption/operator-runbook.md) | Daily operator procedures |
| [docs/adoption/bootstrap-checklist.md](docs/adoption/bootstrap-checklist.md) | First-time setup |

## License

MIT (intended).
