# Release manifest — v2.39.0

**Created:** 2026-12-09
**Current version:** 2.38.0
**Target version:** v2.39.0
**Bump type:** minor
**Profile:** minor
**Operator approved scope:** no
**Worker model pin:** `kimi-coding/k3.1-pro` (`activeProfile: allegretto`; matches `.spine/spine-config.json` `agents.worker.model`) — do not change mid-release ([#248](https://github.com/beettlle/pi-spine/issues/248))
**Agent pin override:** none
**Quota fallback profile:** `default` (GLM provider failover only; not escalation)
**Content escalate profile:** `gemini4` (`agents.escalatePolicy.toProfile` — content/contract failure only)

---

## Operator request

Release **v2.39** (minor from `2.38.0` → `2.39.0`) via spine-release-operator. No explicit issue list from operator — curated from open backlog + v2.38 deferred carryovers.

Prior release deferred into this cycle: [#422](https://github.com/beettlle/pi-spine/issues/422), [#389](https://github.com/beettlle/pi-spine/issues/389) remaining (doctor slice), [#395](https://github.com/beettlle/pi-spine/issues/395), [#361](https://github.com/beettlle/pi-spine/issues/361). New P2 resume bugs [#425](https://github.com/beettlle/pi-spine/issues/425) / [#426](https://github.com/beettlle/pi-spine/issues/426) from HarmoniAudio forced-resume incidents.

Pending spine backlog: **0** (`spine plan pending` — all 899 discovered tasks `.DONE`). All selected work is **gap authoring** in Phase 3.

---

## Composition audit

| Bucket | Selected | Profile limit | Status |
|--------|----------|---------------|--------|
| Documentation | 2 (#389 remaining, #395 Partial) | 2–4 | PASS |
| Bug fixes | 3 (#425, #426, #422) | 3–5 | PASS |
| Enhancements | 1 (Partial #361) | 1–2 | PASS |
| **Total tasks** | 6 SP-* | 10–15 | WARN (under floor; lean backlog — only 3 open bugs / 2 docs) |

**Profile audit:** PASS (with total-count WARN under floor; no override required)

---

## Dependency drift

| Check | Result |
|-------|--------|
| `npm outdated` | `@types/node` 22.20.4 → wanted 22.20.7 / latest 26.6.11; `eslint` 10.15.0 → 10.16.0; `globals` 17.14.0 → 17.15.0; `typebox` 1.3.34 → 1.4.8; `typescript` 6.0.3 → 7.0.2. `@earendil-works/pi-coding-agent` at 1.8.0 (peer `*`) — no ≥1-minor overdue signal. |
| `npm audit` highs/criticals | **0** (2 low: `minimatch` via pi-coding-agent) |
| Action | **deferred:** deps OK — no security-high; toolchain majors (TS 7 / `@types/node` 26) would consume enh slot reserved for #361 |

---

## Selected tasks

| SP-ID | Issue | Bucket | Size | Title | Notes |
|-------|-------|--------|------|-------|-------|
| SP-923 | #389 | docs | S | Doctor advisory: colocated install missing `export-ignore` / release hygiene | Closes #389 (docs already shipped in SP-911; this is doctor + remediation hint) |
| SP-924 | #395 | docs | S | Docs: footprint policy — dogfood colocated; consumer sidecar planned | Partial #395 — do **not** claim `spine init --mode sidecar` shipped; link #390/#392; document current colocated + #389 hygiene |
| SP-925 | #425 | bug | M | Forced resume_handoff must not re-pend lane-complete tasks; sync cache | Closes #425; serialize before #426 |
| SP-926 | #426 | bug | M | Forced resume must not re-home in-progress tasks across lanes | Closes #426; depends SP-925 |
| SP-927 | #422 | bug | M | Worker `pi --mode json`: avoid spawnSync whole-session maxBuffer ENOBUFS | Closes #422; streaming / chunked capture or bounded policy + runbook note |
| SP-928 | #361 | enh | M | Tri-state check results (`pass` / `fail` / `unknown`); unknown fail-closed | Partial #361 — shared type + wire ≥1 gate/reconcile path; leave full burn-down open if needed |

**Release scope ID:** `SP-923,SP-924,SP-925,SP-926,SP-927,SP-928`

**Dependency notes:** SP-926 after SP-925 (same resume/ownership cluster). Docs SP-923/SP-924 and bug SP-927 can parallel with resume work when file scopes allow. SP-928 should avoid hot overlap with resume ownership files in the same wave.

---

## Gaps requiring new packets

| Issue | Bucket | Proposed SP-ID | Author with |
|-------|--------|----------------|-------------|
| #389 | docs | SP-923 | create-spine-tasks (lean) |
| #395 | docs | SP-924 | create-spine-tasks (lean) — Partial |
| #425 | bug | SP-925 | create-spine-tasks (lean) |
| #426 | bug | SP-926 | create-spine-tasks (lean) |
| #422 | bug | SP-927 | create-spine-tasks (lean) |
| #361 | enh | SP-928 | create-spine-tasks (lean) — Partial |

Next Task ID after authoring: **SP-929**.

---

## Wave plan snapshot

```text
(pending Phase 3 authoring — run: spine plan SP-923,SP-924,SP-925,SP-926,SP-927,SP-928)
Expected sketch:
  Wave 0: SP-923 ∥ SP-924 ∥ SP-925 ∥ SP-927  (disjoint docs + resume foundation + buffer)
  Wave 1: SP-926 ∥ SP-928                 (resume follow-up + tri-state; after SP-925)
```

---

## Deferred backlog

| Item | Type | Rationale |
|------|------|-----------|
| #395 remaining | docs | Full “sidecar is default init” copy waits on #392 |
| #361 remaining | enh | Full multi-site burn-down after Partial foundation |
| #400 | enh | Dashboard REVISE/empty-lane UX — enh slot used by #361 P1 |
| #324 | epic P1 | Brutal audit remediation — out of minor scope |
| #390–#396 | epic/enh | Sidecar footprint engine work — out of scope (docs-only Partial for #395) |
| #413–#424 | epic/enh | OpsSink / wave-room / Delta — out of scope |
| #408–#412 | epic/enh | Staged-review experiment — P3 |
| #362–#366, #317–#323, #312, #326 | enh | Budget used |
| #348, #347, #135, #127, #43, #209, #211, #212, #225, #231 | enh | P3 / out of budget |
| TypeScript 7 / `@types/node` 26 | dep | Toolchain major; enh slot for #361; no audit-high |
| minimatch low via pi-coding-agent | dep | Low only; wait for upstream peer bump |

---

## Risks and blockers

- Dirty tree was only GitNexus AGENTS/CLAUDE count churn — stashed as `gitnexus: AGENTS/CLAUDE symbol counts` before intake.
- `main` is **1 commit ahead** of `origin` (`feat(config): add waves configuration options…`) — push after first green post-integrate gate (F8).
- Doctor warnings (non-blocking): PATH pi mismatch, quota-risk advisory (#251), stale worktree leftover, stale rules-manifest, tracked gitignored `tests/coverage/policy.test.mjs`, stet swap nearly exhausted.
- #425/#426 are complementary forced-resume bugs — serialize to avoid conflicting ownership patches.
- #395 Partial must not document unimplemented `spine init --mode sidecar` as available.

---

## Publish checklist (Phase 5–6)

- [ ] All release-scoped tasks `.DONE` on `main`
- [ ] Post-integrate `release:check` green after **each wave** (log paths recorded)
- [ ] `spine preflight` green
- [ ] `npm run release:check` green on final `HEAD` (typecheck, lint, tests, coverage — CI parity)
- [ ] CI workflow green on `HEAD` (`gh run list --workflow ci.yml`)
- [ ] `git status` clean
- [ ] Operator approved publish bump type: **minor**
- [ ] `npm version minor` + `git push && git push --tags`
- [ ] `release.yml` succeeded (OIDC stage)
- [ ] Maintainer 2FA approve staged package; `npm view pi-spine version` = 2.39.0
- [ ] Post-publish smoke per `docs/release/npm-publish.md`
