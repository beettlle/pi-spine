# Contributing to pi-spine

This guide is for people changing pi-spine itself — engine code, docs, skills, or task packets. For installing and using pi-spine, start with the [README](README.md) and [docs/INDEX.md](docs/INDEX.md).

## Prerequisites

- **Node 22+** (`>= 22.19.0` — see `engines` in [package.json](package.json))
- npm (ships with Node)
- A GitHub account for PRs (fork or branch from `main`)

## Setup

```bash
git clone https://github.com/beettlle/pi-spine.git
cd pi-spine
npm ci
```

## Run the CLI from a checkout

Run the CLI straight from your working tree:

```bash
node bin/spine.mjs --help
node bin/spine.mjs doctor
```

**Dogfood rule:** always invoke `node bin/spine.mjs`, never a globally installed `spine` from your PATH. A PATH `spine` resolves to the last released npm version, which can lag your checkout by several releases — batches then run stale engine code and produce misleading results. To link a checkout into a pi install instead, see [docs/adoption/local-install.md](docs/adoption/local-install.md).

## Verify your changes

| Command | What it checks |
|---------|----------------|
| `npm run lint` | ESLint over `src`, `bin`, `tests`, `scripts` — zero warnings allowed |
| `npm run typecheck` | TypeScript across both `tsconfig.json` and `tsconfig.batch.json` |
| `npm run release:check` | Local CI-parity gate: `typecheck` + `lint` + full `npm test` + `coverage:check` |

`npm run release:check` is the same gate CI runs on every push and PR — run it in the foreground and wait for exit 0 before pushing. Release mechanics and the git-ai daemon caveat around this gate are documented in [docs/release/npm-publish.md](docs/release/npm-publish.md).

## Authoring task packets

Spine work ships as task packets — a `PROMPT.md` (mission, file scope, contract, steps) plus a `STATUS.md` journal under `spine-tasks/`. To decompose a PRD or feature brief into packets, follow the **create-spine-tasks** skill: [skills/create-spine-tasks/SKILL.md](skills/create-spine-tasks/SKILL.md).

## How review works (engine-owned)

Since v2.41, plan and code review are **engine-owned**. Worker agents do **not** call `spine_review_step` and do not spawn reviewers — the batch engine runs plan review, code review, and final review after the worker writes `.DONE`, and delivers any REVISE feedback to the worker's next session. Contributors driving batches should let the engine run its reviews rather than invoking review tooling from inside worker sessions.

## Pull requests

1. Branch or fork from `main`; keep the change small and self-contained.
2. Run `npm run release:check` locally — CI runs the same checks.
3. Update any docs your change affects; the doc map lives in [docs/INDEX.md](docs/INDEX.md).
4. Reference the spine task ID (e.g. `SP-947`) in your PR title or description.

## Getting help

- Command lookup: [docs/QUICK-REFERENCE.md](docs/QUICK-REFERENCE.md)
- How batches execute: [docs/EXECUTION-FLOW.md](docs/EXECUTION-FLOW.md)
- Operator procedures: [docs/adoption/operator-runbook.md](docs/adoption/operator-runbook.md)
