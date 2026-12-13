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

A batch moves through the stages above; these are the pieces it is built from:

- **Task packet** — a folder in `spine-tasks/` with `PROMPT.md` (the worker's instructions and allowed file scope), `STATUS.md` (its checkpoint state), and optional `dependencies.json`. The worker checks off outcomes as they complete, commits at step boundaries, and writes `.DONE` only when the packet's acceptance criteria are met.
- **Wave** — a dependency group. `spine plan` orders packets topologically, and a wave starts only after every packet it depends on is done.
- **Lane** — one git worktree and branch per concurrent task. Lanes get disjoint file scopes, so parallel workers cannot collide on the same files; finished lanes merge into the batch's `orch` branch.
- **Review** — packets declare a review level (0–3); at declared checkpoints the engine spawns a cross-model reviewer (the reviewer model can differ from the worker model) that can send work back with feedback before it proceeds.
- **Gate** — the human decision before anything reaches `main`. `spine gate status` shows each lane's test and review evidence; `spine gate approve` opens integrate, and `spine integrate` merges the orch branch into `main`.
- **Journal** — an append-only log of every orchestration event (step progress, lane health, gate decisions). Resume, debugging, and audits read from it instead of from session memory.
- **Dashboard** — a local, read-only SSE view of wave progress, lanes, the gate, and the journal tail (`spine dashboard`, default port 8109).

For the full lifecycle, see **[EXECUTION-FLOW.md](docs/EXECUTION-FLOW.md)** and **[EXECUTION-FLOW-DIAGRAMS.md](docs/EXECUTION-FLOW-DIAGRAMS.md)**.

## Honest limits

pi-spine is operator-driven orchestration, not autonomous supervision.

| Limit | What that means in practice |
|-------|-----------------------------|
| Nothing lands without a human | The engine stops at the gate; `spine gate approve` is a person's decision, never an automatic merge. |
| No conversational supervisor | There is no supervisor-mail channel for nudging workers mid-task; diagnosis comes from `spine status --diagnose`, the dashboard, and the journal. |
| The optional supervisor only watches | `agents.supervisor` (default off) spawns a monitor that polls batch health and journals events — it does not approve gates, integrate, or retry tasks. |
| pi sessions only | pi-spine orchestrates the pi coding agent; routing work to Cursor, Codex, or other harnesses is out of scope. |

## Migrating from Taskplane

1. Install pi-spine in the same or a new repo.
2. `spine init` then `spine doctor`
3. Migrate config from `.pi/taskplane-config.json` (`spine migrate-from-taskplane`).
4. Run `/spine-plan all` and compare to your last Taskplane plan.

Do **not** run Taskplane and pi-spine batches on the same repo concurrently. See **[bootstrap-checklist.md](docs/adoption/bootstrap-checklist.md)**.

## Project status

Actively released: see the npm badge at the top of this page, run `npm view pi-spine version`, or browse the [GitHub releases](https://github.com/beettlle/pi-spine/releases). Release notes and per-version proofs live in **[docs/release/](docs/release/)**.

CI runs on every push and PR: typecheck, tests, coverage, and CLI smoke checks — see **[.github/workflows/ci.yml](.github/workflows/ci.yml)** and **[npm-publish.md](docs/release/npm-publish.md)**.

## Documentation

| Audience | Start here | Then |
|----------|------------|------|
| New user | [bootstrap-checklist.md](docs/adoption/bootstrap-checklist.md) | [Why pi-spine?](docs/adoption/why-pi-spine.md) · [QUICK-REFERENCE.md](docs/QUICK-REFERENCE.md) |
| Operator | [operator-runbook.md](docs/adoption/operator-runbook.md) | [EXECUTION-FLOW.md](docs/EXECUTION-FLOW.md) · [EXECUTION-FLOW-DIAGRAMS.md](docs/EXECUTION-FLOW-DIAGRAMS.md) · [QUICK-REFERENCE.md](docs/QUICK-REFERENCE.md) |
| Contributor | [CONTRIBUTING.md](CONTRIBUTING.md) | [docs/INDEX.md](docs/INDEX.md) · [PRD.md](docs/PRD.md) |

Contributors: `scripts/best-of-n.mjs` compares one prompt across several pi models in parallel worktrees — a git-checkout dev script, not shipped on npm (see [QUICK-REFERENCE.md](docs/QUICK-REFERENCE.md), dev scripts).

## License

[MIT](LICENSE).
