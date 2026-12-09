# Release manifest — v2.38.0

**Created:** 2026-12-05
**Amended:** 2026-12-07 (add SP-922 / #423 — customer cost-tracking metrics integrity)
**Current version:** 2.38.0 (`package.json` / tag `v2.38.0` @ `d05d2d8e`)
**Target version:** v2.38.0
**Bump type:** minor
**Profile:** minor
**Operator approved scope:** yes (2026-12-08 — enh override for full #402+#124; bug floor WARN with #401+#423)
**Stage status:** OIDC stage **succeeded** 2026-12-09 ([48236740701](https://github.com/beettlle/pi-spine/actions/runs/48236740701)); GitHub Release [v2.38.0](https://github.com/beettlle/pi-spine/releases/tag/v2.38.0). **2FA approved** stage id `c4e37c8c-91b0-45f4-9377-3e40dc81e491`; `npm view pi-spine version` = **2.38.0**; post-publish smoke OK; global `spine` prints 2.38.0.
**Worker model pin:** `kimi-coding/k3.1-pro` (`activeProfile: allegretto`; matches `.spine/spine-config.json` `agents.worker.model`) — do not change mid-release ([#248](https://github.com/beettlle/pi-spine/issues/248))
**Agent pin override:** none
**Quota fallback profile:** `default` (GLM provider failover only; not escalation)
**Content escalate profile:** `gemini4` (`agents.escalatePolicy.toProfile` — off Kimi/GLM pools)

---

## Operator request

Release **v2.38** containing:

1. [#124](https://github.com/beettlle/pi-spine/issues/124) — Parallel wave **failure** strategies (`all-or-nothing` / `best-effort` / `first-success` / `quorum`)
2. Full epic [#402](https://github.com/beettlle/pi-spine/issues/402) — Ready-set **chunking** (children [#403](https://github.com/beettlle/pi-spine/issues/403)–[#407](https://github.com/beettlle/pi-spine/issues/407))
3. [#423](https://github.com/beettlle/pi-spine/issues/423) — Long Google reviewer runs omit usage on successful verdicts (**customer cost-tracking**; amended 2026-12-07)

Cross-link note (from #124 comment + #402 body): #124 and #402 are **distinct** scopes — failure semantics vs dispatch/integrate budget. Do not merge implementations; keep packets and contracts separate.

#423 is distinct from [#422](https://github.com/beettlle/pi-spine/issues/422) (worker `spawnSync` / ENOBUFS) — do not merge; #422 stays deferred.

Epic intake order (from #402): **#403 → #404 → #405**, then **#406** and **#407** in parallel after #403. #124 and #423 are independent of the epic chain (can parallel when file-scope allows).

---

## Composition audit

| Bucket | Selected | Profile limit | Status |
|--------|----------|---------------|--------|
| Documentation | 1 (#407 skill/analyze guidance; #405 carries adoption-doc slice) | 2–4 | **WARN** (under floor; epic docs live inside #405/#407 packets) |
| Bug fixes | 2 (#401, #423) | 3–5 | **WARN** (still under floor; #423 customer amend improves bucket) |
| Enhancements | 6 issues (#403–#407 + #124) | 1–2 | **FAIL** without operator override (operator-requested epic + #124) |
| **Total tasks** | 8 SP-* | 10–15 | Under floor; cap OK |

**Profile audit:** FAIL (enh bucket) / WARN (bugs under floor) — **requires operator override** to proceed. Override rationale: explicit operator request for full #402 + #124; #423 added 2026-12-07 for customer cost-tracking.

---

## Dependency drift

| Check | Result |
|-------|--------|
| `npm outdated` | `@types/node` 22.20.4 → 22.20.7 wanted / 26.6.11 latest; `eslint` 10.15.0 → 10.16.0; `globals` 17.14.0 → 17.15.0; `typebox` 1.3.34 → 1.4.8; `typescript` 6.0.3 → 7.0.2. No `@earendil-works/pi-coding-agent` ≥1-minor overdue signal in this snapshot. |
| `npm audit` highs/criticals | **0** (2 low only) |
| Action | **deferred:** deps OK — no security-high; toolchain majors (TS 7 / `@types/node` 26) would consume enh slot already taken by epic |

---

## Selected tasks

| SP-ID | Issue | Bucket | Size | Title | Notes |
|-------|-------|--------|------|-------|-------|
| SP-915 | #401 | bug | S | Diagnose fail-closed: no terminal-success / `doneFileFound` mid-REVISE; surface `stale_engine_pid` | Closes #401 |
| SP-916 | #403 | enh | M | Planner ready-set chunking + `waves.maxTasks` / `waves.mode` | Partial #402; Closes #403; foundation |
| SP-917 | #404 | enh | S | Plan output + `--wave` indexing for chunked ready-sets | Partial #402; Closes #404; depends SP-916 |
| SP-918 | #405 | enh | S | Automation sequence profile uses ready-set caps + orchestrate/adoption docs | Partial #402; Closes #405; depends SP-916, SP-917 |
| SP-919 | #406 | enh | M | Weight-aware ready-set packing (`waves.maxWeight`) | Partial #402; Closes #406; depends SP-916 |
| SP-920 | #407 | docs | S | Analyze mega ready-sets + create-spine-tasks guidance | Partial #402; Closes #407; depends SP-916 |
| SP-921 | #124 | enh | S | Wave failure strategies: `best-effort` / `quorum` / `first-success` | Closes #124; **disjoint** from #402 chunking |
| SP-922 | #423 | bug | S | Reviewer usage survives bounded JSONL capture (incremental / separate budget + artifact_ready drain) | Closes #423; customer cost-tracking; disjoint from #422 |

**Release scope ID:** `SP-915,SP-916,SP-917,SP-918,SP-919,SP-920,SP-921,SP-922`

**Epic close rule:** Close #402 only after children #403–#407 are all CLOSED on `main` (Phase 6 sweep or final land). Child `Closes` lines close each child at land (§4.3c).

---

## Gaps requiring new packets

| Issue | Bucket | Proposed SP-ID | Author with |
|-------|--------|----------------|-------------|
| #401 | bug | SP-915 | create-spine-tasks (lean) — done |
| #403 | enh | SP-916 | create-spine-tasks (lean) — done |
| #404 | enh | SP-917 | create-spine-tasks (lean) — done |
| #405 | enh | SP-918 | create-spine-tasks (lean) — done |
| #406 | enh | SP-919 | create-spine-tasks (lean) — done |
| #407 | docs | SP-920 | create-spine-tasks (lean) — done |
| #124 | enh | SP-921 | create-spine-tasks (lean) — done |
| #423 | bug | SP-922 | create-spine-tasks (lean) — done 2026-12-07 |

Phase 3 authoring complete (amended 2026-12-07): packets SP-915–SP-922 on disk. Next Task ID: **SP-923**.

---

## Wave plan snapshot

```text
(from spine plan SP-915..SP-922 — 2026-12-07)
Wave 0: SP-915 ∥ SP-916; then SP-921 ∥ SP-922
Wave 1: SP-917 ∥ SP-919; then SP-920
Wave 2: SP-918
```

Validate: 8 passed, 0 failed. Analyze: 0 blocking (CONTEXT missing `_explore/engine-lanes-split/findings.md` warning only — pre-existing).

---

## Deferred backlog

| Item | Type | Rationale |
|------|------|-----------|
| #422 | bug | Worker `spawnSync` / ENOBUFS — distinct from #423; not in customer cost-tracking ask |
| #395 | doc | Blocked on #390 sidecar children |
| #389 remaining | doc/enh | Partial via SP-911 in v2.37; doctor advisory slice deferred (enh/doc budget to epic) |
| #361 | enh P1 | Enh budget consumed by operator epic |
| #324 | epic P1 | Brutal audit remediation — out of scope |
| #390–#396 | epic/enh | Sidecar footprint — out of scope |
| #339, #341, #360, #362–#366, #317–#323, #312, #326 | enh | Enh budget used |
| #348, #347, #135, #127, #43, #209, #211, #212, #225, #231 | enh | P3 / out of budget |
| TypeScript 7 / `@types/node` 26 | dep | Toolchain major; enh slot full; no audit-high |

---

## Risks and blockers

- **Enhancement count (6) exceeds minor budget (1–2).** Operator must approve override.
- **Bug floor still under 3–5** (now 2 with #423) — improved vs prior; override still needed if treating floor as hard.
- **#403/#404/#405 share planner + batch surfaces** — serialize via `dependencies.json`; split any packet that exceeds 4 impl steps or mixes unrelated areas.
- **#124 vs #402:** keep File Scope / Contract language clear so workers do not conflate failure strategies with ready-set chunking.
- **#423 vs #422:** SP-922 must not expand into worker ENOBUFS; raise-only `workerOutputMaxBytes` is out of scope.
- **Doctor advisories (non-blocking):** PATH pi mismatch; quota-risk on zai/kimi pins; stale worktree leftover; rules-manifest stale — run `spine rules sync` before Phase 4 if preflight complains.
- **GitNexus:** refreshed 2026-12-05; indexed commit matched HEAD at Phase 0 (`fbd7719`); hygiene commit `e833c377` ahead of origin — push after first green post-integrate (F8).

---

## Publish checklist (Phase 5–6)

- [x] Operator approved scope (`Operator approved scope: yes` — 2026-12-08)
- [x] All release-scoped tasks `.DONE` on `main` (SP-915–SP-922)
- [x] Post-integrate `release:check` green after **each wave**
- [x] `spine preflight` green
- [x] `npm run release:check` green on pre-tag `HEAD` (via `npm version` preversion / Phase 5)
- [x] CI workflow green on tagged commit ([48234818538](https://github.com/beettlle/pi-spine/actions/runs/48234818538) on pre-tag; release job re-verified CI)
- [x] Operator approved **stage** bump type: **minor** (2026-12-09 — stage only; 2FA deferred)
- [x] `npm version minor` + `git push && git push --tags` → tag `v2.38.0` @ `d05d2d8e`
- [x] `release.yml` succeeded ([48236740701](https://github.com/beettlle/pi-spine/actions/runs/48236740701)) — OIDC `npm stage publish` + GitHub Release
- [x] Maintainer **2FA approve** staged package (`c4e37c8c-91b0-45f4-9377-3e40dc81e491`) — published successfully
- [x] Confirm `npm view pi-spine version` = `2.38.0`
- [x] Post-publish smoke OK (`/tmp/pi-spine-v238-post-publish-smoke.log`); `npm install -g pi-spine@2.38.0`; CONTEXT.md release note updated 2026-12-09

**Published:** 2026-12-09 — tag `v2.38.0` @ `d05d2d8e`; Release [48236740701](https://github.com/beettlle/pi-spine/actions/runs/48236740701); GitHub [v2.38.0](https://github.com/beettlle/pi-spine/releases/tag/v2.38.0); stage approve `c4e37c8c-91b0-45f4-9377-3e40dc81e491`; smoke OK.

**Issues:** release-scoped `Closes` (#124, #401, #403–#407, #423) and epic #402 **CLOSED** on land (§4.3c).
