# Release manifest — v2.38.0

**Created:** 2026-12-05
**Current version:** 2.37.0
**Target version:** v2.38.0
**Bump type:** minor
**Profile:** minor
**Operator approved scope:** no
**Worker model pin:** `zai/glm-5.3-flash` (matches `.spine/spine-config.json` `agents.worker.model`) — do not change mid-release ([#248](https://github.com/beettlle/pi-spine/issues/248))
**Agent pin override:** none
**Quota fallback profile:** `allegretto` (provider failover only; not escalation)

---

## Operator request

Release **v2.38** containing:

1. [#124](https://github.com/beettlle/pi-spine/issues/124) — Parallel wave **failure** strategies (`all-or-nothing` / `best-effort` / `first-success` / `quorum`)
2. Full epic [#402](https://github.com/beettlle/pi-spine/issues/402) — Ready-set **chunking** (children [#403](https://github.com/beettlle/pi-spine/issues/403)–[#407](https://github.com/beettlle/pi-spine/issues/407))

Cross-link note (from #124 comment + #402 body): #124 and #402 are **distinct** scopes — failure semantics vs dispatch/integrate budget. Do not merge implementations; keep packets and contracts separate.

Epic intake order (from #402): **#403 → #404 → #405**, then **#406** and **#407** in parallel after #403. #124 is independent of the epic chain (can parallel after foundation or late wave if file-scope allows).

---

## Composition audit

| Bucket | Selected | Profile limit | Status |
|--------|----------|---------------|--------|
| Documentation | 1 (#407 skill/analyze guidance; #405 carries adoption-doc slice) | 2–4 | **WARN** (under floor; epic docs live inside #405/#407 packets) |
| Bug fixes | 1 (#401) | 3–5 | **FAIL** without operator override (only one open `bug`-labeled issue) |
| Enhancements | 6 issues (#403–#407 + #124) | 1–2 | **FAIL** without operator override (operator-requested epic + #124) |
| **Total tasks** | 7 proposed SP-* (may split in Phase 3) | 10–15 | Under floor until splits; cap OK if ≤15 |

**Profile audit:** FAIL (enh + bug buckets) — **requires operator override** to proceed. Override rationale: explicit operator request for full #402 + #124; open bug backlog has only #401.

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

**Release scope ID:** `SP-915,SP-916,SP-917,SP-918,SP-919,SP-920,SP-921`

**Epic close rule:** Close #402 only after children #403–#407 are all CLOSED on `main` (Phase 6 sweep or final land). Child `Closes` lines close each child at land (§4.3c).

---

## Gaps requiring new packets

| Issue | Bucket | Proposed SP-ID | Author with |
|-------|--------|----------------|-------------|
| #401 | bug | SP-915 | create-spine-tasks (lean) |
| #403 | enh | SP-916 | create-spine-tasks (lean) |
| #404 | enh | SP-917 | create-spine-tasks (lean) |
| #405 | enh | SP-918 | create-spine-tasks (lean) |
| #406 | enh | SP-919 | create-spine-tasks (lean) |
| #407 | docs | SP-920 | create-spine-tasks (lean) |
| #124 | enh | SP-921 | create-spine-tasks (lean) |

Phase 3 authoring complete 2026-12-05: packets SP-915–SP-921 on disk. Next Task ID: **SP-922**. `spine plan` release scope after validate.

---

## Wave plan snapshot

```text
(from spine plan SP-915,SP-916,SP-917,SP-918,SP-919,SP-920,SP-921 — 2026-12-05)
Wave 0: SP-915 ∥ SP-916; then SP-921 (maxParallel 2 rounds)
Wave 1: SP-917 ∥ SP-919; then SP-920
Wave 2: SP-918
```

Validate: 7 passed, 0 failed. Analyze: 0 blocking (CONTEXT missing `_explore/engine-lanes-split/findings.md` warning only — pre-existing).

---

## Deferred backlog

| Item | Type | Rationale |
|------|------|-----------|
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
- **Bug floor unmet** (1 of 3–5). Only open `bug` issue is #401.
- **#403/#404/#405 share planner + batch surfaces** — serialize via `dependencies.json`; split any packet that exceeds 4 impl steps or mixes unrelated areas.
- **#124 vs #402:** keep File Scope / Contract language clear so workers do not conflate failure strategies with ready-set chunking.
- **Doctor advisories (non-blocking):** PATH pi mismatch; quota-risk on zai/kimi pins; stale worktree leftover; rules-manifest stale — run `spine rules sync` before Phase 4 if preflight complains.
- **GitNexus:** refreshed 2026-12-05; indexed commit matched HEAD at Phase 0 (`fbd7719`); hygiene commit `e833c377` ahead of origin — push after first green post-integrate (F8).

---

## Publish checklist (Phase 5–6)

- [ ] Operator approved scope (`Operator approved scope: yes`)
- [ ] All release-scoped tasks `.DONE` on `main`
- [ ] Post-integrate `release:check` green after **each wave**
- [ ] `spine preflight` green
- [ ] `npm run release:check` green on final `HEAD`
- [ ] CI workflow green on `HEAD`
- [ ] `git status` clean
- [ ] Operator approved publish bump type: **minor**
- [ ] `npm version minor` + `git push && git push --tags`
- [ ] `release.yml` succeeded + stage 2FA approved
- [ ] Post-publish smoke; close #402 after children closed
