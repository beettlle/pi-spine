# Release manifest — v2.41.0

**Created:** 2026-12-12
**Current version:** 2.40.0 (`package.json`; `npm view pi-spine version` = 2.40.0)
**Target version:** v2.41.0
**Bump type:** minor
**Profile:** minor
**Operator approved scope:** no
**Worker model pin:** `kimi-coding/k3.1-pro` (`activeProfile: allegretto`; matches `.spine/spine-config.json` `agents.worker.model`) — do not change mid-release ([#248](https://github.com/beettlle/pi-spine/issues/248))
**Agent pin override:** none
**Quota fallback profile:** `default` (GLM provider failover only; not escalation)
**Content escalate profile:** `gemini4`

---

## Operator request

Release **v2.41** (minor `2.40.0` → `2.41.0`). No GitHub issue exists for the README. Operator asked to spend part of this release researching successful READMEs and making the root `README.md` more attractive and far more informative.

Intake: **0 pending SP-***, **0 open `bug`-labeled issues**, **1 open `documentation` issue** (#395, still blocked on sidecar init #392). Proposed scope is README rewrite (split from one M into two serial S packets) + docs-nav sync, two operator-visible UX fixes counted as bugs with override, and the peer-agent bump that fires the Phase 1 drift threshold. Rules-manifest **sync** is operator hygiene on `main`, not a worker packet.

Research note: [`readme-research.md`](./readme-research.md)

---

## Composition audit

| Bucket | Selected | Profile limit | Status |
|--------|----------|---------------|--------|
| Documentation | 3 (README first screen; README remainder; docs index/nav sync) | 2–4 | PASS |
| Bug fixes | 2 (doctor stale detail; #400 VL waiter callout) | 3–5 | WARN with override note* |
| Enhancements | 1 (pi-coding-agent 1.9.1 → 1.10.0) | 1–2 | PASS |
| **Total tasks** | 6 SP-* (all **S**) | 10–15 | WARN (under floor; empty pending backlog) |

\*Open backlog has **no `bug` labels**. Rules-manifest sync was dropped from the worker set because packet Do NOT bans `.spine/`; that drops the bug bucket from 3 to 2. Requires **operator override**.

**Profile audit:** PASS with operator override (bug-label empty backlog; bug count 2; total-count WARN)

---

## Dependency drift

| Check | Result |
|-------|--------|
| `npm outdated` | `@earendil-works/pi-coding-agent` **1.9.1 → 1.10.0** (≥1 minor — include); `@types/node` 22→26 latest; eslint 10.15→10.17; globals 17.14→17.15; typebox 1.3→1.4; typescript 6→7 major |
| `npm audit` highs/criticals | **0** (2 low via `minimatch` under pi-coding-agent) |
| Action | **include** proposed SP-943 — bump locked/dev pi-coding-agent to **1.10.0**. Defer toolchain majors (`typescript` 7, `@types/node` 26), typebox 1.4, and eslint/globals patches |

No existing open “Bump dependencies” / pi-coding-agent issue.

---

## Selected tasks

| SP-ID | Issue | Bucket | Size | Title | Notes |
|-------|-------|--------|------|-------|-------|
| SP-938 | README gap (no issue yet) | docs | S | README first screen: pitch, install, quick start | Split from original M SP-938. Follow [`readme-research.md`](./readme-research.md) |
| SP-939 | README gap (no issue yet) | docs | S | README remainder: core ideas, tables, status, license | Dep SP-938; same `README.md` hot file |
| SP-940 | README follow-through | docs | S | Sync `docs/INDEX.md` and `docs/README.md` with the rewritten overview | Dep SP-939; keep README as the everyone-path |
| SP-941 | doctor UX | bug* | S | Doctor stale rules-manifest detail names the drifted fields | When counts match, print first changed `relPath` / field instead of `15 rules; rescan: 15 rules` |
| SP-942 | #400 | bug* | S | Dashboard: show VL serialized-waiter reason | Partial #400 remainder after SP-934 occupancy honesty |
| SP-943 | dep drift | enh | S | Bump `@earendil-works/pi-coding-agent` → 1.10.0 | Threshold fire; lockfile + smoke |

**Release scope ID:** `SP-938,SP-939,SP-940,SP-941,SP-942,SP-943`

**SP-938 M→S split decision:** Yes. The README has two serial halves on one hot file. Parallel same-wave README tasks are invalid. SP-938 owns the first screen; SP-939 owns the remainder. Docs-nav is SP-940 after both.

**Dropped worker packet:** former SP-940 rules-manifest sync. Workers cannot edit `.spine/`. Operator runs `spine rules sync` on `main` as hygiene.

**Proposed wave sketch** (confirm with `spine plan` after packets exist):

```text
Wave 0: SP-938 ∥ SP-941 ∥ SP-942 ∥ SP-943
Wave 1: SP-939
Wave 2: SP-940
```

Serialize SP-939 after SP-938 (same `README.md`). Serialize SP-940 after SP-939. Independent S tasks share Wave 0 because File Scope is disjoint.

---

## Gaps requiring new packets

| Issue | Bucket | Proposed SP-ID | Author with |
|-------|--------|----------------|-------------|
| README first screen | docs | SP-938 | authored |
| README remainder | docs | SP-939 | authored (serial after SP-938) |
| docs nav follow-through | docs | SP-940 | authored (serial after SP-939) |
| doctor stale detail | bug* | SP-941 | authored |
| #400 Partial remainder | bug* | SP-942 | authored |
| pi-coding-agent 1.10.0 | enh | SP-943 | authored |
| doctor rules-manifest sync | bug* | — | operator hygiene; not a worker packet |

Next Task ID after authoring: **SP-944**.

---

## Wave plan snapshot

```text
Spine plan — ids
6 task(s) · 3 wave(s) · maxParallel 2

Wave 0 · 4 tasks · 2 rounds (queued by maxParallel)
  Round 1 (2 parallel):
    Lane 1: SP-938 — README first screen, install, and quick start
    Lane 2: SP-941 — doctor stale rules-manifest detail
  Round 2 (2 parallel):
    Lane 1: SP-942 — dashboard VL serialized-waiter reason
    Lane 2: SP-943 — bump pi-coding-agent to 1.10.0

Wave 1 · 1 task
  Lane 1: SP-939 — README core ideas, tables, status, and license

Wave 2 · 1 task
  Lane 1: SP-940 — docs navigation sync after README rewrite
```

`node bin/spine.mjs tasks validate SP-938,SP-939,SP-940,SP-941,SP-942,SP-943` → 6 passed, 0 failed.
`node bin/spine.mjs tasks analyze …` → 0 blocking, 1 warning (pre-existing CONTEXT `_explore/engine-lanes-split/findings.md` missing).
Phase 4 not started. Packets uncommitted. Operator approval still required.

---

## Intake snapshot

| Issue # | Labels | Mapped SP-* | Bucket | Profile fit | Notes |
|---------|--------|-------------|--------|-------------|-------|
| — | — | SP-938 + SP-939 | docs | minor ✓ | Operator README request; no issue filed yet; M split to two S |
| #395 | documentation, enhancement, P2 | SP-924 + SP-932 `.DONE` | docs | defer | Remaining AC needs shipped sidecar init (#392). Docs already say sidecar is not available |
| #400 | enhancement, P2 | SP-934 Partial `.DONE` | bug* | minor ✓ override | Occupancy landed; waiter callout still open |
| #347 / #348 | — | SP-935 / SP-936 `.DONE` | — | exclude | CLOSED |
| #361 | enhancement, P1 | — | enh | defer | Enh slot used by peer bump |
| #339 | enhancement, P2 | — | enh | defer | Worker `-ne` isolation — larger |
| #341 | enhancement, P3 | — | enh | defer | Duplicate suite runs |
| #360 | enhancement, P2 | — | enh | defer | File Scope allow-list |
| #324 | epic P1 | — | epic | defer | Brutal audit epic |
| #390–#396 | epic / enh / docs | — | epic | defer | Sidecar engine |
| #413–#427 | epic / enh | — | epic | defer | OpsSink / wave-room / transcript |
| #43, #127, #135, #209–#212, #225, #231, #312–#326, #362–#366, #408–#412 | enhancement | — | enh | defer | Outside this minor’s one enh slot |

Pending tasks: **0**. Next Task ID: **SP-938**.

### Deps mini-table

| Package | Current | Latest | Action |
|---------|---------|--------|--------|
| @earendil-works/pi-coding-agent | 1.9.1 | 1.10.0 | include (SP-943) |
| @types/node | 22.20.4 | 26.6.12 | defer: toolchain major |
| typescript | 6.0.3 | 7.0.2 | defer: toolchain major |
| typebox | 1.3.34 | 1.4.9 | defer: same-major minor; enh slot full |
| eslint | 10.15.0 | 10.17.0 | defer: patch drift |
| globals | 17.14.0 | 17.15.0 | defer: patch drift |

---

## README rewrite intent (Phase 3 packet input)

Successful READMEs convert a stranger in ten seconds: one plain sentence, a visual, a copy-paste install, a short first-result path, then links to the real manual.

The current 149-line README still opens with Taskplane / Babysitter / pi-conductor, lists internals, and ends with **v1.1.0** and **MIT (intended)**. Git history shows later pin edits, so the page did change after bootstrap; the public story did not keep up with v2.40.0.

Rewrite goal: a landing page that explains the product in plain language and is **more informative** than today’s feature list, while leaving the operator encyclopedia in `docs/QUICK-REFERENCE.md` and `docs/adoption/operator-runbook.md`. No invented metrics. No return to the 618-line pre-SP-302 manual.

Full research: [`readme-research.md`](./readme-research.md)

---

## Deferred backlog

| Item | Type | Rationale |
|------|------|-----------|
| #395 remaining | docs | Consumer sidecar default waits on #392; SP-932 already documented “not shipped” |
| #361 remaining | enh | Tri-state burn-down; enh slot used by dep bump |
| #339 | enh | Worker isolation — larger |
| #341 | enh | Duplicate suite runs |
| #360 | enh | File Scope allow-list |
| #324 | epic P1 | Brutal audit epic |
| #390–#396 | epic | Sidecar engine |
| #413–#427 | epic/enh | OpsSink / wave-room / transcript |
| typescript 7 / @types/node 26 | dep | Toolchain majors deferred |
| CONTRIBUTING.md | docs | Useful, but out of this README-first slice unless operator adds it |

---

## Risks and blockers

- Empty `bug`-label backlog — composition uses override; operator must accept counting doctor hygiene + #400 waiter UX as bugs
- README packets must stay docs-only (`README.md`). Do not let them become a docs-tree rewrite
- SP-939 must wait for SP-938; SP-940 must wait for SP-939
- Operator must `spine rules sync` on `main`; workers cannot edit `.spine/rules-manifest.json`
- #400 waiter work shares `src/dashboard/**` with later dashboard tasks; keep File Scope tight
- Doctor quota-risk advisory on kimi/google/zai pins (#251) — advisory only; keep allegretto pin
- Doctor warns stet swap nearly exhausted and leftover worktrees — local machine, not release scope
- GitNexus `analyze` rewrites symbol counts in `AGENTS.md` / `CLAUDE.md`; restore those before preflight if they dirty the tree
- `spine rules discover` writes `.spine/rules-manifest.json`; do not run it on `main` except as dedicated operator hygiene after authoring

---

## Pre-work evidence

- GitNexus: `gitnexus analyze` succeeded; `gitnexus status` **up-to-date** at `0482153` before intake files were written
- Branch: `main`, clean except this `_authoring` folder
- `spine --version`: checkout **v2.40.0**
- `spine doctor`: all checks passed, with advisory warnings (PATH spine v2.39.0, quota-risk, stet swap, stale worktrees, stale rules-manifest)
- `spine status --diagnose`: idle, no active batch
- `npm view pi-spine version`: **2.40.0**
- Intake snapshot: [`intake-snapshot-20261212.md`](./intake-snapshot-20261212.md)

---

## Publish checklist (Phase 5–6)

- [ ] All release-scoped tasks `.DONE` on `main`
- [ ] Post-integrate `release:check` green after **each wave** (log paths recorded)
- [ ] `spine preflight` green
- [ ] `npm run release:check` green on final `HEAD` (typecheck, lint, tests, coverage — CI parity)
- [ ] CI workflow green on `HEAD`
- [ ] `git status` clean
- [ ] Operator approved publish bump type: **minor**
- [ ] `npm version minor` → `2.41.0` / tag `v2.41.0` + push
- [ ] `release.yml` stage succeeded
- [ ] Maintainer 2FA approve staged package; `npm view pi-spine version` = 2.41.0
- [ ] Post-publish smoke OK; global `spine` → 2.41.0
