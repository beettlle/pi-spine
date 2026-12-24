# Release manifest — v2.44.0

**Created:** 2026-12-24
**Current version:** 2.43.0
**Target version:** v2.44.0
**Bump type:** minor
**Profile:** minor
**Operator approved scope:** yes (2026-12-24) — invocation "Run the next release. Make sure #453, #469, #470, and #471 are in the release" (unattended run; the release operator chose the bug and doc slots — review below)
**Worker model pin:** zai/glm-5.3-flash (`.spine/spine-config.json` `agents.worker.model`, set once) — do not change mid-release ([#248](https://github.com/beettlle/pi-spine/issues/248))
**Agent pin override:** none

Theme: planner controls for consumer projects (policy caps, soft edges, external gates/holds, non-JS verify weight) plus the v2.43.0 lesson bugs that hit the release loop itself.

---

## Composition audit

| Bucket | Selected | Profile limit | Status |
|--------|----------|---------------|--------|
| Documentation | 2 (SP-988, SP-989) | 2–4 | PASS |
| Bug fixes | 4 (SP-975, SP-976, SP-977, SP-978) | 3–5 | PASS |
| Enhancements | 4 features (#471 SP-979; #453 SP-980; #470 SP-981–SP-983; #469 SP-984–SP-987) | 1–2 | WARN (operator override — all four required by the operator) |
| **Total tasks** | 15 | 10–15 | PASS |

**Profile audit:** PASS with operator override (4 enhancement features; 7 planned waves vs 2–4 guidance). Sizes S/M only; 6 M tasks.

---

## Dependency drift

| Check | Result |
|-------|--------|
| `npm outdated` | `@earendil-works/pi-coding-agent` 1.10.0 → 1.11.0 (peer, 1 minor), `@types/node` 22.20.4 → 26.6.12 (major), `eslint` 10.15.0 → 10.17.0, `globals` 17.14.0 → 17.15.1, `typebox` 1.3.34 → 1.4.12, `typescript` 6.0.3 → 7.1.2 (major) |
| `npm audit` highs/criticals | 0 (1 low, 2 moderate; transitive) |
| Action | deferred: no security high. The pi-coding-agent 1-minor drift would take an enhancement slot, and the slot is already over cap with the four required features. Toolchain majors (TypeScript 7, `@types/node` 26) deferred again — candidates for a dedicated hygiene release. |

---

## Selected tasks

| SP-ID | Issue | Bucket | Size | Review | Title | Notes |
|-------|-------|--------|------|--------|-------|-------|
| SP-975 | [#460](https://github.com/beettlle/pi-spine/issues/460) | bug | S | 1 | Sync on land resolves absolute taskFolder | Closes |
| SP-976 | [#461](https://github.com/beettlle/pi-spine/issues/461) | bug | M | 1 | Worker usage sidecar never fails a done task | Closes |
| SP-977 | [#463](https://github.com/beettlle/pi-spine/issues/463) | bug | M | 2 | `batch complete` works right after integrate | Closes |
| SP-978 | [#466](https://github.com/beettlle/pi-spine/issues/466) | bug | S | 1 | Deterministic early-honor reviewer test | Closes |
| SP-979 | [#471](https://github.com/beettlle/pi-spine/issues/471) | enh | S | 1 | Non-JS full-suite commands in packing weight | Closes |
| SP-980 | [#453](https://github.com/beettlle/pi-spine/issues/453) | enh | M | 1 | Planner policy caps (L2 and per-profile) | Closes |
| SP-981 | [#470](https://github.com/beettlle/pi-spine/issues/470) | enh | S | 1 | `prefer` soft edges in dependencies.json | Partial |
| SP-982 | [#470](https://github.com/beettlle/pi-spine/issues/470) | enh | M | 1 | Soft edges as planner tie-breakers | Partial |
| SP-983 | [#470](https://github.com/beettlle/pi-spine/issues/470) | enh | S | 1 | Soft-edge wave deferral + `waves.honorSoftEdges` | Partial — close #470 manually after SP-983 lands |
| SP-984 | [#469](https://github.com/beettlle/pi-spine/issues/469) | enh | S | 2 | `**Blocked Until Closed:**` packet header | Partial |
| SP-985 | [#469](https://github.com/beettlle/pi-spine/issues/469) | enh | S | 1 | Manual task holds CLI | Partial |
| SP-986 | [#469](https://github.com/beettlle/pi-spine/issues/469) | enh | M | 1 | Issue-state lookup + external-gate resolver | Partial |
| SP-987 | [#469](https://github.com/beettlle/pi-spine/issues/469) | enh | M | 2 | Honor external gates and holds in plan and batch start | Closes |
| SP-988 | [#453](https://github.com/beettlle/pi-spine/issues/453) | doc | S | 0 | Operator docs: planner controls and external gates | Partial |
| SP-989 | [#470](https://github.com/beettlle/pi-spine/issues/470) | doc | S | 0 | Authoring docs: `Blocked Until Closed` and soft edges | Partial |

**Release scope ID:** `SP-975,SP-976,SP-977,SP-978,SP-979,SP-980,SP-981,SP-982,SP-983,SP-984,SP-985,SP-986,SP-987,SP-988,SP-989`

### Design decisions taken during authoring (review)

- #453: policy caps split ready-sets in **every** `waves.mode` (explicit opt-in policy), with `policy:*` chunk reasons. Added `waves.reviewLevel2MaxPartners` for the issue's optional "L2 takes at most N partners".
- #469: holds persist in an operator-local, gitignored `.spine/task-holds.json` (they must apply before any batch exists), and are journaled when a batch is active. GitLab refs (`gitlab:N`) parse but resolve as `unknown` and stay held until #468 ships a provider. Gates are evaluated at batch start only.
- #470: `prefer` lives inside `dependencies.json` (no sibling file); `waves.honorSoftEdges` is `tiebreak` (default) | `strict` | `off`.
- #471: user patterns are appended to the defaults (not replacing them).

---

## Sequence runner (Phase 4)

```bash
node bin/spine.mjs tasks validate <scope>
node bin/spine.mjs plan <scope>
node bin/spine.mjs batch start <scope> --wave N    # detached
node bin/spine.mjs wait --until completed,failed,needs_integrate,needs_retry,aborted --timeout 4h --interval 60
node bin/spine.mjs gate approve && node bin/spine.mjs integrate && npm install && node bin/spine.mjs batch complete
npm run release:check 2>&1 | tee /tmp/pi-spine-post-integrate-v2.44.0-wave-${WAVE}.log; test "${PIPESTATUS[0]}" -eq 0
git push origin main
```

SP-975 (#460) fixes `syncOnLand`; once it lands, later waves' `Closes #N` issues should auto-close on integrate. Verify each one and close by hand if sync fails.

---

## Wave plan snapshot

```text
(spine plan, 2026-12-24 — 15 tasks · 7 waves · maxParallel 2)
W0 serial lane SP-984 → SP-979 (shared planner/index.mjs) · SP-977
W1 SP-980 · SP-976
W2 SP-981 · SP-985
W3 SP-975 · SP-978
W4 SP-982 · SP-986
W5 serial lane SP-983 → SP-987 (shared planner/index.mjs)
W6 SP-988 · SP-989
```

`spine tasks analyze` overlap warnings (SP-979/SP-980/SP-984 in ready-set 0; SP-983/SP-987) are intentional same-lane serialization on `src/planner/index.mjs`, `src/planner/waves.mjs`, and `src/config/spine-config-schema.mjs`.

---

## Deferred backlog

| Item | Type | Rationale |
|------|------|-----------|
| [#462](https://github.com/beettlle/pi-spine/issues/462) | bug | `human_base_diverged` after post-integrate fix — bug slot full; next patch |
| [#465](https://github.com/beettlle/pi-spine/issues/465) | bug | Diagnostics grab-bag (5 symptoms) — needs splitting first |
| [#464](https://github.com/beettlle/pi-spine/issues/464) | enh | Authoring contract regressions — enhancement slot over cap |
| [#458](https://github.com/beettlle/pi-spine/issues/458), [#459](https://github.com/beettlle/pi-spine/issues/459) | enh/doc | `spine wait` aliases + docs (doc depends on the enhancement) |
| [#454](https://github.com/beettlle/pi-spine/issues/454)–[#457](https://github.com/beettlle/pi-spine/issues/457) | enh | Remaining #436 splits — over cap |
| [#467](https://github.com/beettlle/pi-spine/issues/467), [#468](https://github.com/beettlle/pi-spine/issues/468) | enh | GitLab providers — separate release (#469 fails closed on GitLab refs until then) |
| #390–#396 | epic | Sidecar footprint modes |
| #413–#421 | epic | Wave-room / OpsSink / Delta |
| #427–#435 | enh | Uber Vibe lessons |
| #366, #362–#365 | epic | Harness² lessons |
| #324, #317–#323, #312 | epic | Brutal-audit remediation |
| #408–#412, #400, #339, #341, #326, #231, #225, #212, #211, #209, #135, #127, #43 | mixed | Out of theme |
| Dependency bumps | hygiene | See Dependency drift |

---

## Risks and blockers

- SP-977 (#463) is investigate-then-fix in the engine lifecycle (Level 2). If the root cause lands in `src/batch/engine.mjs`, the 500-line LOC cap applies (engine.mjs is 462 lines).
- SP-987 changes dispatch in `startBatch` (Level 2); a regression could block every batch start. The no-gates baseline must deep-equal today's plan.
- SP-984 touches `parse-prompt.mjs` (hot; Level 2).
- 7 waves exceeds the minor-profile 2–4 wave guidance; expect a long cycle.
- Doctor quota-risk advisory (#251) may fire for the `zai` pin; advisory only. Quota fallback profile `allegretto` is configured (#329).

---

## Recovery log

(none yet)

## Publish checklist (Phase 5–6)

- [ ] All release-scoped tasks `.DONE` on `main`
- [ ] Post-integrate `release:check` green after **each wave** (log paths recorded)
- [ ] `spine preflight` green
- [ ] `npm run release:check` green on final `HEAD`
- [ ] CI green on `HEAD`
- [ ] `git status` clean
- [ ] Issues closed on land: #460, #461, #463, #466, #471, #453, #469, #470
- [ ] Operator approved publish bump type: minor
- [ ] `npm version minor` + `git push && git push --tags`
- [ ] `release.yml` succeeded
- [ ] Staged package approved with 2FA; `npm view pi-spine version` = 2.44.0
- [ ] Post-publish smoke
