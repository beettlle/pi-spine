# Release manifest — v2.40.0

**Created:** 2026-12-10
**Current version:** 2.39.0 (`package.json`)
**Target version:** v2.40.0
**Bump type:** minor
**Profile:** minor
**Operator approved scope:** yes (2026-12-11 — approve release scope)
**Operator approved publish:** yes (2026-12-11 — approve publish; bump **minor**)
**Stage status:** OIDC stage **succeeded** 2026-12-12 ([48910478945](https://github.com/beettlle/pi-spine/actions/runs/48910478945)); GitHub Release [v2.40.0](https://github.com/beettlle/pi-spine/releases/tag/v2.40.0). Stage id `1d56b1fd-ccb3-4789-87ed-9646c7cf4095` **awaiting 2FA approve**. `npm view pi-spine version` is still **2.39.0** until approve — stage is not publish.
**Worker model pin:** `kimi-coding/k3.1-pro` (`activeProfile: allegretto`; matches `.spine/spine-config.json` `agents.worker.model`) — do not change mid-release ([#248](https://github.com/beettlle/pi-spine/issues/248))
**Agent pin override:** yes (2026-12-11, kimi weekly 100% + unclassified `failed` exits; temporary `activeProfile` → `default`/zai; **restored `allegretto` 2026-12-11 after all release waves landed**)
**Quota fallback profile:** `default` (GLM provider failover only; not escalation)
**Content escalate profile:** `gemini4`

---

## Operator request

Release **v2.40** (minor `2.39.0` → `2.40.0`). Intake found **0 pending SP-*** and **0 open `bug`-labeled issues** after v2.39.0. Proposed scope uses doctor hygiene + operator-visible dashboard correctness (#400/#347/#348) in the bug bucket, docs for dogfood export-ignore apply + #395 Partial remainder, and the peer-agent bump that fires the Phase 1 drift threshold.

---

## Composition audit

| Bucket | Selected | Profile limit | Status |
|--------|----------|---------------|--------|
| Documentation | 2 (dogfood `.gitattributes` apply; #395 Partial remainder) | 2–4 | PASS |
| Bug fixes | 4 (#400, #347, #348, tracked-gitignored untrack) | 3–5 | PASS with override note* |
| Enhancements | 1 (pi-coding-agent 1.8.0→1.9.1) | 1–2 | PASS |
| **Total tasks** | 7 SP-* (all **S**) | 10–15 | WARN (under floor; empty pending backlog) |

\*Open backlog has **no `bug` labels**. Bug bucket filled with doctor hygiene + dashboard UX that behaves like operator-facing defects. Requires **operator override** to count #400/#347/#348 + untracked-gitignored as the bug quota.

**Profile audit:** PASS with operator override (bug-label empty backlog; total-count WARN)

---

## Dependency drift

| Check | Result |
|-------|--------|
| `npm outdated` | `@earendil-works/pi-coding-agent` **1.8.0 → 1.9.1** (≥1 minor — include); `@types/node` 22→26 latest; eslint/globals patch; typebox 1.3→1.4; typescript 6→7 major |
| `npm audit` highs/criticals | **0** (2 low via `minimatch` under pi-coding-agent) |
| Action | **include** SP-937 — bump locked/dev pi-coding-agent to **1.9.1** (clears low advisory transitively). Defer toolchain majors (`typescript` 7, `@types/node` 26) and typebox 1.4 |

---

## Selected tasks

| SP-ID | Issue | Bucket | Size | Title | Notes |
|-------|-------|--------|------|-------|-------|
| SP-931 | hygiene (#389 follow) | docs | S | Apply dogfood `.gitattributes` `export-ignore` | Clears doctor colocated-hygiene warn; docs already in SP-911 |
| SP-932 | #395 | docs | S | Docs: #395 Partial — STATUS/packet sidecar location + overrides | Stay honest: init `--mode sidecar` still not shipped |
| SP-933 | doctor hygiene | bug | S | Untrack `tests/coverage/policy.test.mjs` (tracked+gitignored) | Doctor remediates with `git rm --cached` |
| SP-934 | #400 | bug* | S | Dashboard: show lane occupancy during REVISE / long verify | Partial #400 — occupancy honesty only |
| SP-935 | #347 | bug* | S | Dashboard: discriminate empty Worker log reasons | Closes #347 |
| SP-936 | #348 | bug* | S | Dashboard: expected log path + `spine lane logs --follow` hint | Closes #348; related to #347 |
| SP-937 | dep drift | enh | S | Bump `@earendil-works/pi-coding-agent` → 1.9.1 | Threshold fire; lockfile + smoke |

**Release scope ID:** `SP-931,SP-932,SP-933,SP-934,SP-935,SP-936,SP-937`

---

## Gaps requiring new packets

| Issue | Bucket | Proposed SP-ID | Author with |
|-------|--------|----------------|-------------|
| doctor / #389 follow | docs | SP-931 | create-spine-tasks (lean) |
| #395 Partial | docs | SP-932 | create-spine-tasks (lean) |
| doctor tracked-gitignored | bug | SP-933 | create-spine-tasks (lean) |
| #400 Partial | bug* | SP-934 | create-spine-tasks (lean) |
| #347 | bug* | SP-935 | create-spine-tasks (lean) |
| #348 | bug* | SP-936 | create-spine-tasks (lean) |
| pi-coding-agent 1.9.1 | enh | SP-937 | create-spine-tasks (lean) |

Next Task ID after authoring: **SP-938**.

---

## Wave plan snapshot

```text
(from `spine plan SP-931,...,SP-937` 2026-12-11)
Wave 0: SP-931 ∥ SP-932 → SP-933 ∥ SP-934   (maxParallel 2; ready-set chunked)
Wave 1: SP-937
Wave 2: SP-935  (after SP-934)
Wave 3: SP-936  (after SP-935)
```

Dashboard cluster serialized: SP-934 → SP-935 → SP-936 (shared `src/dashboard/**`). Analyze warn: ready-set 0 had 5 tasks (> maxTasks=4) — planner split into waves 0–1.

---

## Deferred backlog

| Item | Type | Rationale |
|------|------|-----------|
| #395 remaining | docs | Full consumer-default copy waits on #392 init |
| #361 remaining | enh | Tri-state burn-down; enh slot used by dep bump |
| #339 | enh | Worker `-ne` isolation — larger; defer |
| #341 | enh | Duplicate suite runs — defer |
| #360 | enh | File Scope allow-list — defer |
| #324 | epic P1 | Brutal audit epic — out of minor scope |
| #390–#396 | epic | Sidecar engine — out of scope |
| #413–#427 | epic/enh | OpsSink / wave-room / transcript — out of scope |
| typescript 7 / @types/node 26 | dep | Toolchain majors deferred |

---

## Risks and blockers

- Empty `bug`-label backlog — composition uses override; operator must accept counting dashboard UX + doctor hygiene as bugs
- #395 Partial must not claim shipped `spine init --mode sidecar`
- Dashboard cluster (#400/#347/#348) shares `src/dashboard/**` — serialize or disjoint File Scope carefully
- Quota-risk advisory on kimi/google/zai pins (#251) — advisory only; keep allegretto pin
- Doctor also warns stet swap nearly exhausted — unload before waves if needed

---

## Publish checklist (Phase 5–6)

- [x] All release-scoped tasks `.DONE` on `main`
- [x] Post-integrate `release:check` green after **each wave**
- [x] `spine preflight` green (dirty only during pin restore; clean after commit)
- [x] `npm run release:check` green on final `HEAD` (log `/tmp/pi-spine-release-check.log`; 3663 pass; 91.73% cov)
- [x] CI workflow green on version commit `500f052f` ([48909504234](https://github.com/beettlle/pi-spine/actions/runs/48909504234))
- [x] `git status` clean (at publish bump)
- [x] Operator approved publish bump type: **minor**
- [x] `npm version minor` → `2.40.0` / tag `v2.40.0` + `git push origin main` then `git push origin v2.40.0` (CI waited green before tag push)
- [x] `release.yml` stage succeeded ([48910478945](https://github.com/beettlle/pi-spine/actions/runs/48910478945)); stage id `1d56b1fd-ccb3-4789-87ed-9646c7cf4095`
- [ ] Maintainer 2FA approve staged package; `npm view pi-spine version` = 2.40.0
- [ ] Post-publish smoke OK; global `spine` → 2.40.0
