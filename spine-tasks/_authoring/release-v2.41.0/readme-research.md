# README research — v2.41.0

**Date:** 2026-12-12
**Audience:** operator + later README worker
**Sources:** web search + fetched READMEs (ripgrep, Vite, uv) + current `README.md` + git history

This note records what successful project READMEs do, how the current pi-spine README fails that bar, and the rewrite contract for v2.41. It is an authoring artifact, not product documentation.

## Current README facts

| Fact | Evidence |
|------|----------|
| Length | 149 lines (`wc -l README.md`) |
| First commit | `d3b4ce96` 2026-05-31 bootstrap |
| Last content-shape rewrite | SP-302 slim rewrite (`5bcc1770`); later commits mostly pin/status/archive edits |
| Last touch | `08d59a61` 2026-10-09 — pin text only |
| Stated version | **v1.1.0** while `package.json` / npm are **2.40.0** |
| License line | **MIT (intended)** while `LICENSE` and `package.json` are MIT |
| Badges | CI only |
| Visuals | none (no screenshot, GIF, or Mermaid) |
| First screen | insider nouns: Taskplane, Babysitter, pi-conductor, compose-don't-merge |
| Install command depth | appears after prerequisites + jargon, not on the first screen |
| CONTRIBUTING.md | absent |

The README was edited after bootstrap. The public page still reads like an early internal overview: it names ancestors, lists internals, and never shows a stranger the job or a first result.

## What successful READMEs share

Sources: GitHub Open Source Guide; Evil Martians “how to make your open source popular”; The Good Docs README template; Microsoft Azure DevOps README guide; Studio1 / daily.dev conversion writeups; CodeTrendy sample of 30 popular CLI READMEs (2026-11-12); fetched ripgrep / Vite / uv READMEs.

1. **Ten-second answers.** What is this, why should I care, how do I try it. Put those on the first screen.
2. **One plain sentence.** Formula used by conversion guides: `[Name] is a [category] for [who] that [does the job]`. Delete adjectives a competitor could also claim.
3. **Show the work.** 28 of 30 popular CLI READMEs show a non-badge picture. uv leads with a captioned benchmark. ripgrep leads with a search screenshot. Vite leads with logo + four badges + a one-line category.
4. **Install is copy-paste and early.** Median popular CLI README puts the first pasteable command after about one laptop screen (~261 words). Commands live in `bash` blocks; expected output lives in a separate `console` block.
5. **Quick start is three to five commands** from a clean machine to a first result, each with “you should see…”.
6. **Progressive disclosure.** README is the landing path. Command encyclopedias live in docs (`uv help`, ripgrep `GUIDE.md`, pi-spine `docs/QUICK-REFERENCE.md`).
7. **Why this, not the obvious alternative.** One short paragraph. Visitors already have pi, Taskplane, or a single agent session.
8. **Honest limits after the pitch**, not before it.
9. **3–5 functional badges:** CI, npm version, license, Node. No badge wall.
10. **License is explicit.** Ambiguity costs serious users.
11. **Accuracy is a bug.** Wrong version, fake “intended” license, and stale floors are README defects.
12. **Never invent stats.** No fake benchmarks, star counts, or “10x” claims.
13. **Two audiences, one page.** Optimize for the user. Contributors get a short link. This repo has no `CONTRIBUTING.md`; do not invent a contributor program in the README.
14. **Scannable structure.** H2s, tables for reference, relative links, fenced `bash`.

CLI-specific extras that still apply: show real terminal output; keep the command table short and point at the full reference; document prerequisites with versions.

## What not to copy

- ripgrep’s full install matrix and benchmark tables. pi-spine has no published speed claim.
- Vite’s marketing bullets and sponsor block.
- uv’s long feature tour. uv can do that because the one-liner and install already converted the reader.
- SP-302’s 618-line ancestor. That page was an operator manual. The operator manual already lives in `docs/QUICK-REFERENCE.md` and `docs/adoption/operator-runbook.md`.
- Fabricated dashboard GIFs. Capture a real screenshot only if one can be committed under `docs/` with alt text. A Mermaid lifecycle is honest if no screenshot exists.

## Gap vs current `README.md`

| Reader question | Current answer | Rewrite requirement |
|-----------------|----------------|---------------------|
| What is this? | “Orchestration spine for long-running pi development.” | One sentence: category, user, job. Example direction: pi-spine runs multi-day, parallel coding-agent batches on a real git repo, with isolated worktrees and a human merge gate. |
| Who is it for? | Implied pi users | Name the operator who already uses pi and needs more than one agent session. |
| Why not one pi session / Taskplane? | Ancestor names first | Short “when to use / when not to” after the pitch. Link `docs/adoption/why-pi-spine.md`. |
| How do I try it? | Install is mid-page; quick start has no expected output | First-screen install + 5-step loop with expected outcomes (`spine doctor` healthy, `spine plan` waves, diagnose next action). |
| What does a batch look like? | ASCII arrow line | Explain wave, lane, packet, gate, journal in plain language. Keep Mermaid or the existing lifecycle, labeled. |
| Is it current? | v1.1.0 | Cite npm / git tag. Prefer live badges over a hardcoded version sentence. |
| License? | MIT (intended) | MIT, link `LICENSE`. |
| Where next? | Doc table of six files | Audience paths: new user, operator, contributor. Link bootstrap, runbook, quick reference, why-pi-spine. |

## Proposed README outline (worker contract)

Target length: informative Tier-2 tool page, roughly 220–350 lines. Deep enough to explain the product. Short enough that the command encyclopedia stays in `docs/`.

1. Title `pi-spine`
2. One-sentence value line
3. Badges: CI, npm version, license MIT, Node `>=22.19.0`
4. Two-sentence pitch: the failure modes (lost context, parallel collisions, opaque resume, merge without evidence) and the spine that addresses them
5. Optional visual: Mermaid of the land loop, or a real dashboard screenshot if captured
6. Who it is for / who should stay on plain pi or Taskplane
7. Install (`pi install npm:pi-spine` and `npm install -g pi-spine`) + prerequisites table
8. Quick start in five steps, each with expected result
9. Core ideas: task packet, wave, lane/worktree, review, gate, journal, dashboard
10. Short CLI + slash-command tables (lookup, not the full manual)
11. Honest limits
12. Taskplane migration (short)
13. Documentation map
14. Project status from badges / npm, not a frozen v1.1.0 sentence
15. License MIT

Keep Best-of-N as a one-line contributor note or drop it from the README; it is a git-checkout dev script.

## Acceptance checks for the rewrite task

- A stranger can answer what / who / how from the first screen.
- No `v1.1.0` and no `MIT (intended)`.
- Install command appears before the long command tables.
- Quick start commands are copy-pasteable and match current CLI (`spine doctor`, `spine preflight`, `spine plan`, `spine batch start`, `spine status --diagnose`, gate + integrate).
- No invented metrics.
- Links to existing docs resolve.
- `docs/INDEX.md` and `docs/README.md` still describe the README as the project overview.

## Sources

- https://github.com/github/opensource.guide/blob/main/_articles/starting-a-project.md
- https://evilmartians.com/chronicles/how-to-make-your-open-source-popular
- https://www.thegooddocsproject.dev/template/readme
- https://learn.microsoft.com/en-us/azure/devops/repos/git/create-a-readme
- https://pushpen.dev/blog/github-readme-best-practices-2026
- https://codetrendy.com/blog/readme-examples-popular-cli-repos-data-study
- https://www.studio1hq.com/blog/github-readme-best-practices
- https://github.com/BurntSushi/ripgrep
- https://github.com/vitejs/vite
- https://github.com/astral-sh/uv
- Current `README.md`, `package.json`, `LICENSE`, `docs/INDEX.md`
