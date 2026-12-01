# Release manifest — v2.36.0

**Created:** 2026-11-30
**Current version:** 2.36.0 (published; tag `v2.36.0` / `0fcd4f26`; npm `latest` **2.36.0**)
**Target version:** v2.36.0
**Bump type:** minor
**Profile:** minor
**Operator approved scope:** yes (2026-11-30) — docs/bugs under-budget override; include #327 companion
**Operator approved amended scope:** yes (2026-11-30) — split SP-897 M→SP-897+SP-903 S; add #388 (SP-904/SP-905)
**Operator approved packets:** yes (2026-11-30) — commit packets only; do not start Phase 4
**Operator approved execute:** yes (2026-11-30) — run all waves; complete land loops
**Operator approved publish:** yes (2026-12-01) — bump **minor** → v2.36.0
**Worker model pin:** `zai/glm-5.3-flash`, quota fallback profile `allegretto` — do not change mid-release ([#248](https://github.com/beettlle/pi-spine/issues/248))
**Agent pin override:** none
**Phase 4 completed:** 2026-12-01 — all SP-897–SP-905 `.DONE` on `main` @ `cd250810`; issues #327 #358 #388 CLOSED
**Phase 6:** complete — stage `7adc4c3c-8968-4479-ac2d-6b73f5b21cfc` approved 2026-12-01; `npm view` **2.36.0**; post-publish smoke OK; global `spine` **v2.36.0**

**Theme:** Drop tick barriers; dispatch the next ready VL onto a free physical slot ([#358](https://github.com/beettlle/pi-spine/issues/358)). Companion dashboard/status honesty at barriers ([#327](https://github.com/beettlle/pi-spine/issues/327)). Dashboard preferred-port `EADDRINUSE` auto-fallback ([#388](https://github.com/beettlle/pi-spine/issues/388)).

---

## Release guardrails

| Field | Value | Enforcement |
|-------|-------|-------------|
| **M-size budget** | ≤ 4 M packets per wave | All S after SP-897 split |
| **Scope freeze** | End of Phase 3 | Later work → next minor/patch |
| **Binary policy** | Checkout `node bin/spine.mjs` | Never `npm link`; global upgraded to 2.36.0 after publish |
| **Epic policy** | #358 + #327 + #388 | Close #358 via SP-902; #327 via SP-901; #388 via SP-905 |

---

## Composition audit

| Bucket | Selected | Profile limit | Status |
|--------|----------|---------------|--------|
| Documentation | **2** (SP-902, SP-905) | 2–4 | PASS |
| Bug fixes | **1** (#327 → SP-901) | 3–5 | WARN — only open bug; thematic companion to #358 |
| Enhancements | **2** issues (#358 → SP-897/903/898–900/902; #388 → SP-904/905) | 1–2 | PASS |
| **Total tasks** | **9** (SP-897–SP-905) | 10–15 | PASS |

**Profile audit:** PASS with operator override — bugs 1 (<3–5); docs now PASS after #388 docs packet

---

## Dependency drift

| Check | Result |
|-------|--------|
| `npm outdated` | `@earendil-works/pi-coding-agent` **1.5.2 → 1.7.0** (≥1 minor); `@types/node` 22.20.4 → 22.20.7 / latest 26.x; eslint 10.15→10.16; typebox 1.3→1.4; typescript 6→7 majors |
| `npm audit` highs/criticals | **0 high, 0 critical** |
| Action | **deferred: enh slots filled by #358 + #388** — peer 1.7.0 threshold fired; no security highs. Intake snapshot: `spine-tasks/_authoring/release-v2.36.0/intake-snapshot-20261130.md` |

---

## Intake table (Phase 1)

| Issue | Labels | Mapped SP-* | Bucket | Profile fit |
|-------|--------|-------------|--------|-------------|
| #358 | enhancement, P2 | SP-897, SP-903, SP-898–SP-900, SP-902 | enh (+doc) | **include** — operator-requested |
| #327 | bug, P3 | SP-901 | bug | **include** — companion display/honesty |
| #388 | enhancement, P2 | SP-904, SP-905 | enh (+doc) | **include** — amended scope 2026-11-30 |
| Remaining ~28 | various | none | enh/epic | **defer** |

Pending tasks: release-scoped only. Next Task ID: **SP-906**.

GitNexus: refreshed 2026-11-30 — Status up-to-date at `59ac54f`.

Local hygiene: `main` is **1 commit ahead** of `origin` (`59ac54f2`) — push after execute approval / before Phase 4 remote sync (F8).

---

## Selected tasks

| SP-ID | Issue | Bucket | Size | Title | Notes |
|-------|-------|--------|------|-------|-------|
| SP-897 | #358 | enh | S | VL slot-pool dispatch helper | Partial #358; `vl-slot-dispatch.mjs` + unit tests |
| SP-903 | #358 | enh | S | Engine: wire VL→slot-pool; drop tick barriers | Partial #358; after SP-897; `engine.mjs` |
| SP-898 | #358 | enh | S | Persist `task.laneNumber` at VL dispatch | Partial #358; after SP-903 |
| SP-899 | #358 | enh | S | Resume: remaining VLs via slot pool | Partial #358; after SP-903 |
| SP-900 | #358 | enh | S | Stub early-dispatch + overlap serialize tests | Partial #358; after SP-903/898/899 |
| SP-901 | #327 | bug | S | Dashboard/status free-slot conflict-wait honesty | Closes #327; after SP-903 |
| SP-902 | #358 | doc | S | Docs: FR-SCHED ticks advisory; runtime slot-pool | **Closes #358**; after SP-900+SP-901 |
| SP-904 | #388 | enh | S | Dashboard preferred-port EADDRINUSE fallback | Partial #388; disjoint from SP-901 |
| SP-905 | #388 | doc | S | Docs: dashboard preferred-port auto-fallback | **Closes #388**; after SP-904 |

**Release scope ID:** `SP-897,SP-898,SP-899,SP-900,SP-901,SP-902,SP-903,SP-904,SP-905`

**Deps:**

- SP-897 → SP-903
- SP-903 → SP-898, SP-899, SP-901
- SP-903 + SP-898 + SP-899 → SP-900
- SP-900 + SP-901 → SP-902
- SP-904 → SP-905 (parallelizable with #358 waves where scopes disjoint)

---

## Gaps requiring new packets

| Issue | Bucket | Proposed SP-ID | Author with | Status |
|-------|--------|----------------|-------------|--------|
| #358 | enh | SP-897, SP-903, SP-898–SP-900 | create-spine-tasks (lean) | **authored** + **split** 2026-11-30 |
| #327 | bug | SP-901 | create-spine-tasks (lean) | **authored** 2026-11-30 |
| #358 | doc | SP-902 | create-spine-tasks (lean) | **authored** 2026-11-30 |
| #388 | enh | SP-904 | create-spine-tasks (lean) | **authored** 2026-11-30 |
| #388 | doc | SP-905 | create-spine-tasks (lean) | **authored** 2026-11-30 |

**Phase 3 validation (amended):** `spine tasks validate` → **9 passed, 0 failed**. `spine tasks analyze` → **0 blocking** (1 pre-existing warning: missing `_explore/engine-lanes-split/findings.md`).

---

## Wave plan snapshot

```text
9 task(s) · 5 wave(s) · maxParallel 2

Wave 0 · 2 tasks · 2 lanes in parallel
  Lane 1: SP-897 — VL slot-pool dispatch helper
  Lane 2: SP-904 — Dashboard auto-fallback on preferred port busy

Wave 1 · 2 tasks · 2 lanes in parallel
  Lane 1: SP-903 — Engine: wire VL→slot-pool (drop tick barriers)
  Lane 2: SP-905 — Docs: dashboard preferred-port auto-fallback

Wave 2 · 3 tasks · 2 rounds (queued by maxParallel)
  Round 1 (2 parallel):
    Lane 1: SP-898 — Persist task.laneNumber at VL dispatch
    Lane 2: SP-899 — Resume: dispatch remaining VLs via slot pool
  Round 2:
    Lane 1: SP-901 — Dashboard/status: free-slot conflict-wait vs stuck

Wave 3 · 1 task
  Lane 1: SP-900 — Stub-worker early-dispatch + overlap serialize tests

Wave 4 · 1 task
  Lane 1: SP-902 — Docs: FR-SCHED ticks advisory; runtime slot-pool
```

Note: Wave 0 parallelizes #358 helper with #388 impl. Wave 2 “2 rounds” is plan-preview tick packing; after SP-903 lands, runtime should slot-pool SP-901 onto a freed slot (dogfood of #358).

---

## Deferred backlog

| Item | Type | Rationale |
|------|------|-----------|
| pi-coding-agent 1.7.0 | dep hygiene | Threshold fired; enh budget used by #358+#388; audit clean |
| TypeScript 7 / @types/node 26 | toolchain major | not this theme |
| #361 | enh P1 | tri-state checks; not this theme |
| #339 | enh P2 | worker extension isolation |
| #348 / #347 | enh P3 | dashboard polish beyond #327/#388 |
| #366 / #324 / #225 | epic | out of minor scope |
| Remaining ~25 enh | enh | Exceed minor enh budget |

---

## Risks and blockers

- Hot shared files: `engine.mjs`, `resume-multi-queue.mjs`, `snapshot-lanes.mjs` — serialize via deps
- SP-904 vs SP-901: disjoint scopes (`server.mjs`/`cli` vs `snapshot-lanes.mjs`) — may parallel
- Out of scope per #358: mid-run steal; dependency wave formation; full global ready-queue
- Out of scope per #388: path-hash sticky ports; discovery file; auto-open browser
- Matrix `acquireLaneSlot` / `releaseLaneSlot` prior art — do not break matrix rows (#225)
- Doctor quota-risk advisory out of scope for mid-release pin changes (#248 / #251)

---

## Publish checklist (Phase 5–6)

- [x] All release-scoped tasks `.DONE` on `main`
- [x] Post-integrate `release:check` green after **each wave** — `/tmp/pi-spine-post-integrate-wave-{0..4}.log` (all exit 0)
- [x] `spine preflight` green
- [x] `npm run release:check` green on final `HEAD` — `/tmp/pi-spine-release-check-phase5.log` exit 0; coverage ~91.46%; tests 3495 pass
- [x] CI workflow green on `HEAD` — [46594021578](https://github.com/beettlle/pi-spine/actions/runs/46594021578) success @ `cd250810`
- [x] `git status` clean; `main` synced to `origin`
- [x] Operator approved publish bump type: **minor** (2026-12-01)
- [x] `npm version minor` + `git push && git push --tags` — tag `v2.36.0` @ `0fcd4f26`
- [x] `release.yml` succeeded (OIDC stage) — [46696405926](https://github.com/beettlle/pi-spine/actions/runs/46696405926)
- [x] Maintainer 2FA approve staged package — stage `7adc4c3c-8968-4479-ac2d-6b73f5b21cfc`; `npm view` **2.36.0**
- [x] Post-publish smoke per `docs/release/npm-publish.md` — `scripts/post-publish-smoke.sh 2.36.0` exit 0; global `spine` v2.36.0
- [x] Close remaining `Closes #NNN` sweep — #327 #358 #388 CLOSED

### Batches landed

| Wave | Batch | Tasks | Integrate |
|------|-------|-------|-----------|
| 0 | `20261201T021310-66eb` | SP-897, SP-904 | `71ad0925` |
| 1 | `20261201T025506-1e1a` | SP-903, SP-905 | `8a54dbc8` |
| 2 | `20261201T043030-c96d` | SP-898, SP-899, SP-901 | `5826bb9a` |
| 3 | `20261201T053731-543f` | SP-900 | `3189a7b9` |
| 4 | `20261201T062651-47fe` | SP-902 | `cd250810` |
