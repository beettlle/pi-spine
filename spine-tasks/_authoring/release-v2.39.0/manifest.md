# Release manifest — v2.39.0

**Created:** 2026-12-09
**Amended:** 2026-12-09 (M→S split pass: 6→8 S packets)
**Current version:** 2.39.0 (`package.json` / tag `v2.39.0`)
**Target version:** v2.39.0
**Bump type:** minor
**Profile:** minor
**Operator approved scope:** yes (2026-12-09 — approve release scope; create tasks; M→S split; run through OIDC stage; stop before 2FA)
**Stage status:** OIDC stage **succeeded** 2026-12-09 ([48290243966](https://github.com/beettlle/pi-spine/actions/runs/48290243966)); GitHub Release [v2.39.0](https://github.com/beettlle/pi-spine/releases/tag/v2.39.0). Stage id `1325c6ea-304d-4fef-85fc-8dc324e9250c` **2FA-approved and published**; `npm view pi-spine version` = **2.39.0**; post-publish smoke OK; global `spine` prints 2.39.0.
**Worker model pin:** `kimi-coding/k3.1-pro` (`activeProfile: allegretto`; matches `.spine/spine-config.json` `agents.worker.model`) — do not change mid-release ([#248](https://github.com/beettlle/pi-spine/issues/248))
**Agent pin override:** none
**Quota fallback profile:** `default` (GLM provider failover only; not escalation)
**Content escalate profile:** `gemini4`

---

## Operator request

Release **v2.39** (minor `2.38.0` → `2.39.0`). Scope approved 2026-12-09. Author packets, split former M work into S, execute through npm OIDC **stage**, then stop for 2FA / publish approvals.

---

## Composition audit

| Bucket | Selected | Profile limit | Status |
|--------|----------|---------------|--------|
| Documentation | 2 (#389, #395 Partial) | 2–4 | PASS |
| Bug fixes | 3 issues / 4 S tasks (#425×2, #426, #422) | 3–5 issues | PASS |
| Enhancements | 1 issue / 2 S tasks (#361 Partial×2) | 1–2 | PASS |
| **Total tasks** | 8 SP-* (all **S**) | 10–15 | WARN (under floor; lean open backlog) |

**Profile audit:** PASS (total-count WARN only)
**M→S split:** Former M candidates (#425, #426, #422, #361) split or rewritten as S. No M/L remain in scope.

---

## Dependency drift

| Check | Result |
|-------|--------|
| `npm outdated` | `@types/node` 22→26 latest; eslint/globals patch drift; typebox 1.3→1.4; typescript 6→7. pi-coding-agent 1.8.0 OK. |
| `npm audit` highs/criticals | **0** (2 low) |
| Action | **deferred:** deps OK — no security-high; toolchain majors deferred |

---

## Selected tasks

| SP-ID | Issue | Bucket | Size | Title | Notes |
|-------|-------|--------|------|-------|-------|
| SP-923 | #389 | docs | S | Doctor advisory: colocated missing `export-ignore` | Closes #389 |
| SP-924 | #395 | docs | S | Docs: footprint policy (sidecar planned) | Partial #395 |
| SP-925 | #425 | bug | S | Force-resume: exclude lane-complete from pending | Partial #425 |
| SP-926 | #425 | bug | S | Force-resume: heal ownership cache | Closes #425; depends SP-925 |
| SP-927 | #426 | bug | S | Force-resume: no cross-lane re-home in-progress | Closes #426; depends SP-925 |
| SP-928 | #422 | bug | S | Worker pi json stream capture (no spawnSync maxBuffer kill) | Closes #422 |
| SP-929 | #361 | enh | S | CheckResult tri-state type module | Partial #361 |
| SP-930 | #361 | enh | S | Gate fail-closed on unknown CheckResult | Partial #361; depends SP-929 |

**Release scope ID:** `SP-923,SP-924,SP-925,SP-926,SP-927,SP-928,SP-929,SP-930`

---

## Gaps requiring new packets

| Issue | Bucket | Proposed SP-ID | Author with |
|-------|--------|----------------|-------------|
| #389 | docs | SP-923 | done |
| #395 | docs | SP-924 | done (Partial) |
| #425 | bug | SP-925, SP-926 | done (split) |
| #426 | bug | SP-927 | done |
| #422 | bug | SP-928 | done |
| #361 | enh | SP-929, SP-930 | done (split Partial) |

Next Task ID: **SP-931**.

---

## Wave plan snapshot

```text
(pending validate/plan — expected)
Wave 0: SP-923 ∥ SP-924 ∥ SP-925 ∥ SP-928 ∥ SP-929
Wave 1: SP-926 ∥ SP-927 ∥ SP-930
```

---

## Deferred backlog

| Item | Type | Rationale |
|------|------|-----------|
| #395 remaining | docs | Full sidecar-default copy waits on #392 |
| #361 remaining | enh | Full multi-site burn-down after Partial |
| #400 | enh | Dashboard REVISE UX — enh slot used |
| #324 | epic P1 | Out of minor scope |
| #390–#396 | epic | Sidecar engine — out of scope |
| #413–#424 | epic/enh | OpsSink / wave-room — out of scope |
| Toolchain majors | dep | No audit-high; enh slot used |

---

## Risks and blockers

- Resume cluster (#425/#426) serialized via SP-925 → SP-926/SP-927
- #395 Partial must not claim shipped `spine init --mode sidecar`
- `main` 1 commit ahead of origin — push after first green post-integrate gate

---

## Publish checklist (Phase 5–6)

- [x] All release-scoped tasks `.DONE` on `main`
- [x] Post-integrate `release:check` green after **each wave**
- [x] `spine preflight` green
- [x] `npm run release:check` green on final `HEAD`
- [x] CI workflow green on `HEAD`
- [x] `git status` clean (at publish bump)
- [x] Operator approved publish bump type: **minor**
- [x] `npm version minor` + `git push && git push --tags`
- [x] `release.yml` stage succeeded
- [x] Maintainer 2FA approve staged package; `npm view pi-spine version` = 2.39.0
- [x] Post-publish smoke OK; global `spine` → 2.39.0
