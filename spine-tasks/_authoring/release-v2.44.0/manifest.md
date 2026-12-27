# Release manifest — v2.44.0

**Created:** 2026-12-24
**Updated:** 2026-12-27
**Current version:** 2.44.0 (shipped; was 2.43.0 at intake)
**Target version:** v2.44.0
**Bump type:** minor
**Profile:** minor
**Operator approved scope:** yes (2026-12-26)
**Worker model pin:** zai/glm-5.3-flash (`.spine/spine-config.json` `agents.worker.model`, set once) — do not change mid-release ([#248](https://github.com/beettlle/pi-spine/issues/248))
**Agent pin override:** none

Theme: planner controls for a Swift/iOS consumer project (policy caps, soft ordering edges, external tracker gates, non-JS verify weight) plus v2.43.0 release-lesson bug fixes, `spine wait --until` group aliases, and a configurable Contract command character limit.

Operator-required issues: [#453](https://github.com/beettlle/pi-spine/issues/453), [#469](https://github.com/beettlle/pi-spine/issues/469), [#470](https://github.com/beettlle/pi-spine/issues/470), [#471](https://github.com/beettlle/pi-spine/issues/471) (2026-12-24); [#458](https://github.com/beettlle/pi-spine/issues/458), [#459](https://github.com/beettlle/pi-spine/issues/459) added 2026-12-24; [#462](https://github.com/beettlle/pi-spine/issues/462) and the `pi-coding-agent` bump added 2026-12-24; [#472](https://github.com/beettlle/pi-spine/issues/472) added 2026-12-26. Operator retargeted SP-997 to `pi-coding-agent` **1.12.0** on 2026-12-26.

**Process deviation:** wave 0 (batch `20261224T202450-ece1`: SP-984, SP-979, SP-977) started 2026-12-24 before this manifest existed and before scope approval (Phase 4 HARD STOP, F1 / [#249](https://github.com/beettlle/pi-spine/issues/249)). The batch was paused at operator request. On 2026-12-26, `spine status --diagnose` reported `pending_lane_land` (3/3 tasks succeeded in lanes; orch branch already merged; engine PID 65112 stale). Scope was approved 2026-12-26. Wave 0 later landed; SP-984, SP-979, and SP-977 are `.DONE` on `main`.

---

## Composition audit

| Bucket | Selected | Profile limit | Status |
|--------|----------|---------------|--------|
| Documentation | 4 tasks, 2 issues (SP-988, SP-989, SP-991 / #459; SP-1000 / #472 docs) | 2–4 | PASS |
| Bug fixes | 5 issues, 6 tasks (#460 SP-975; #461 SP-976+SP-992; #462 SP-998; #463 SP-977; #466 SP-978) | 3–5 | PASS |
| Enhancements | 6 features (#453, #458, #469, #470, #471, #472) + 1 dep hygiene (SP-997) | 1–2 | WARN (operator override — all operator-requested) |
| **Total tasks** | 27 (24 existing + SP-999, SP-1001, SP-1000 for #472) | 10–15 | WARN (operator override) |

**Profile audit:** PASS with operator override (approved 2026-12-26; 6 enhancement features plus a dep bump, 27 tasks vs cap 15). Every existing task is Size S except SP-977 (M; already executing in wave 0, not split). #472 split into SP-999 (config + parse/validate), SP-1001 (remaining `parseContract` call sites), and SP-1000 (docs) so File Scope stays reviewable. The original six M packets were split into S tasks on 2026-12-24 (SP-992–SP-996).

---

## Dependency drift

| Check | Result |
|-------|--------|
| `npm outdated` | `@earendil-works/pi-coding-agent` 1.10.0 → 1.12.0 (peer, 2 minors), `@types/node` 22.20.4 → 26.6.12 (major), `eslint` 10.15.0 → 10.17.0, `globals` 17.14.0 → 17.15.1, `typebox` 1.3.34 → 1.4.12, `typescript` 6.0.3 → 7.1.2 (major) |
| `npm audit` highs/criticals | 0 (1 low, 2 moderate; transitive `minimatch` / `semver` under `@earendil-works/pi-coding-agent`) |
| Action | **include SP-997** (peer threshold fired: `pi-coding-agent` is ≥1 minor behind on a minor release). Operator retargeted the packet from 1.11.0 to npm latest **1.12.0** on 2026-12-26. After SP-997 landed, `npm ls` resolves `@earendil-works/pi-coding-agent@1.12.0` and `npm audit` reports **0 vulnerabilities**. Toolchain majors (TypeScript 7, `@types/node` 26) and same-major drift (`eslint`, `globals`, `typebox`) deferred: out of theme. No existing open dep-bump issue. |

---

## Selected tasks

| SP-ID | Issue | Bucket | Size | Review | Title | Notes |
|-------|-------|--------|------|--------|-------|-------|
| SP-975 | [#460](https://github.com/beettlle/pi-spine/issues/460) | bug | S | L1 | Sync on land resolves absolute taskFolder | Closes |
| SP-976 | [#461](https://github.com/beettlle/pi-spine/issues/461) | bug | S | L1 | Worker usage sidecar never fails a done task | Partial |
| SP-992 | [#461](https://github.com/beettlle/pi-spine/issues/461) | bug | S | L1 | Gitignored-dirt recovery command that works | Closes (after SP-976) |
| SP-977 | [#463](https://github.com/beettlle/pi-spine/issues/463) | bug | M | L2 | `batch complete` works right after integrate | Closes; in wave 0 batch |
| SP-978 | [#466](https://github.com/beettlle/pi-spine/issues/466) | bug | S | L1 | Deterministic early-honor reviewer test | Closes |
| SP-998 | [#462](https://github.com/beettlle/pi-spine/issues/462) | bug | S | L1 | Post-land fix commits are not `human_base_diverged` | Closes |
| SP-979 | [#471](https://github.com/beettlle/pi-spine/issues/471) | enh | S | L1 | Non-JS full-suite commands in packing weight | Closes; in wave 0 batch |
| SP-980 | [#453](https://github.com/beettlle/pi-spine/issues/453) | enh | S | L1 | Planner Review Level 2 caps | Partial |
| SP-993 | [#453](https://github.com/beettlle/pi-spine/issues/453) | enh | S | L1 | Planner per-profile concurrency cap | Closes (after SP-980) |
| SP-981 | [#470](https://github.com/beettlle/pi-spine/issues/470) | enh | S | L1 | `prefer` soft edges in dependencies.json | Partial |
| SP-982 | [#470](https://github.com/beettlle/pi-spine/issues/470) | enh | S | L1 | Soft-edge normalization and report module | Partial |
| SP-994 | [#470](https://github.com/beettlle/pi-spine/issues/470) | enh | S | L1 | Soft edges as planner tie-breakers | Partial |
| SP-983 | [#470](https://github.com/beettlle/pi-spine/issues/470) | enh | S | L1 | Soft-edge wave deferral and `waves.honorSoftEdges` | Closes |
| SP-984 | [#469](https://github.com/beettlle/pi-spine/issues/469) | enh | S | L2 | `**Blocked Until Closed:**` packet header | Partial; in wave 0 batch |
| SP-985 | [#469](https://github.com/beettlle/pi-spine/issues/469) | enh | S | L1 | Manual task holds (`spine tasks hold` / `release`) | Partial |
| SP-995 | [#469](https://github.com/beettlle/pi-spine/issues/469) | enh | S | L1 | Tracker issue-state lookup | Partial |
| SP-986 | [#469](https://github.com/beettlle/pi-spine/issues/469) | enh | S | L1 | External-gate held-task resolver | Partial |
| SP-987 | [#469](https://github.com/beettlle/pi-spine/issues/469) | enh | S | L1 | Honor external gates and holds in `spine plan` | Partial |
| SP-996 | [#469](https://github.com/beettlle/pi-spine/issues/469) | enh | S | L2 | Honor external gates and holds in `batch start` | Closes |
| SP-990 | [#458](https://github.com/beettlle/pi-spine/issues/458) | enh | S | L1 | `spine wait --until` group aliases | Closes |
| SP-997 | — (dep drift) | enh (hygiene) | S | L1 | Bump `pi-coding-agent` to 1.12.0 | No issue; operator retargeted 2026-12-26 |
| SP-999 | [#472](https://github.com/beettlle/pi-spine/issues/472) | enh | S | L1 | Configurable Contract command character limit | Partial |
| SP-1001 | [#472](https://github.com/beettlle/pi-spine/issues/472) | enh | S | L1 | Honor configured Contract command length at parse call sites | Partial (after SP-999) |
| SP-988 | [#453](https://github.com/beettlle/pi-spine/issues/453) | doc | S | L0 | Operator docs for planner controls and external gates | Partial (docs) |
| SP-989 | [#470](https://github.com/beettlle/pi-spine/issues/470) | doc | S | L0 | Authoring docs for `Blocked Until Closed` and soft edges | Partial (docs) |
| SP-991 | [#459](https://github.com/beettlle/pi-spine/issues/459) | doc | S | L0 | `spine wait --until` group aliases in docs and skills | Closes |
| SP-1000 | [#472](https://github.com/beettlle/pi-spine/issues/472) | doc | S | L0 | Document `contract.testCommandMaxLength` | Closes (after SP-1001) |

**Release scope ID:** `SP-975,SP-976,SP-977,SP-978,SP-979,SP-980,SP-981,SP-982,SP-983,SP-984,SP-985,SP-986,SP-987,SP-988,SP-989,SP-990,SP-991,SP-992,SP-993,SP-994,SP-995,SP-996,SP-997,SP-998,SP-999,SP-1000,SP-1001`

Issues closed on land (§4.3c, or automatically via `integrations.issues.syncOnLand` once SP-975 lands): #453 (SP-993), #458 (SP-990), #459 (SP-991), #460 (SP-975), #461 (SP-992), #462 (SP-998), #463 (SP-977), #466 (SP-978), #469 (SP-996), #470 (SP-983), #471 (SP-979), #472 (SP-1000). Until SP-975 lands, sync-on-land cannot read PROMPT paths (#460), so close issues from earlier waves by hand.

#472 implementation notes: `TEST_COMMAND_MAX_LENGTH = 500` lives only in `src/tasks/packet/parse-prompt.mjs` and applies to `testCommand`, `runCommand`, and `reviewCommand`. Follow the #369 shape (`contract.testTimeoutMs` in `src/config/contract.mjs` + `spine settings`). Default remains 500; document an upper bound. Keep the #268 metacharacter scanner unchanged. Split: SP-999 owns config + `parseContract`/`validatePrompt`; SP-1001 threads the limit through remaining `parseContract` callers; SP-1000 documents the key.

---

## Sequence runner (Phase 4)

```bash
S=SP-975,SP-976,SP-977,SP-978,SP-979,SP-980,SP-981,SP-982,SP-983,SP-984,SP-985,SP-986,SP-987,SP-988,SP-989,SP-990,SP-991,SP-992,SP-993,SP-994,SP-995,SP-996,SP-997,SP-998,SP-999,SP-1000,SP-1001
node bin/spine.mjs tasks validate $S
node bin/spine.mjs plan $S
node bin/spine.mjs batch start $S --wave N    # detached
node bin/spine.mjs wait --until completed,failed,needs_integrate,needs_retry,aborted --timeout 4h --interval 60
node bin/spine.mjs gate approve && node bin/spine.mjs integrate && npm install && node bin/spine.mjs batch complete
npm run release:check 2>&1 | tee /tmp/pi-spine-post-integrate-wave-${WAVE}.log; test "${PIPESTATUS[0]}" -eq 0
git push origin main
```

Re-run `spine plan $S` after each land loop: wave numbers are recomputed from the tasks still pending, so use the fresh wave 0 each time rather than the snapshot below.

**Resume order after approval:** author SP-999/SP-1001/SP-1000 → land the paused wave 0 batch `20261224T202450-ece1` (diagnosis `pending_lane_land`; follow `spine status --diagnose`, which currently recommends salvage) → post-integrate gate → re-plan.

Until SP-977 (#463) lands, run `spine wait --until completed --timeout 10m` between `integrate` and `batch complete` (known #463 behavior).

---

## Gaps requiring new packets

| Issue | Bucket | Proposed SP-ID | Author with |
|-------|--------|----------------|-------------|
| #472 | enh | SP-999, SP-1001 | create-spine-tasks (lean); model on #369 / `contract.testTimeoutMs`; call sites split so File Scope stays ≤8 |
| #472 | doc | SP-1000 | create-spine-tasks (lean); depends on SP-1001 and SP-991; File Scope must list the documented paths (#144) |

Existing packets for the 2026-12-24 scope were authored then (commits `c1c0cd78`, `7b283445`, `f97dcb0a`, `5c4d1b95`).

| Issue | Bucket | SP-IDs | Author with |
|-------|--------|--------|-------------|
| #460 | bug | SP-975 | create-spine-tasks (lean) |
| #461 | bug | SP-976, SP-992 | create-spine-tasks (lean) |
| #462 | bug | SP-998 | create-spine-tasks (lean) |
| #463 | bug | SP-977 | create-spine-tasks (lean) |
| #466 | bug | SP-978 | create-spine-tasks (lean) |
| #471 | enh | SP-979 | create-spine-tasks (lean) |
| #453 | enh + doc | SP-980, SP-993, SP-988 | create-spine-tasks (lean) |
| #470 | enh + doc | SP-981, SP-982, SP-994, SP-983, SP-989 | create-spine-tasks (lean) |
| #469 | enh | SP-984, SP-985, SP-995, SP-986, SP-987, SP-996 | create-spine-tasks (lean) |
| #458 | enh | SP-990 | create-spine-tasks (lean) |
| #459 | doc | SP-991 | create-spine-tasks (lean) |
| `pi-coding-agent` bump | dep hygiene | SP-997 | create-spine-tasks (lean), modeled on SP-943 |

---

## Wave plan snapshot

`spine plan` release scope, 2026-12-26, after SP-999/SP-1001/SP-1000. Wave 0 here differs from the paused batch (which holds SP-984, SP-979, SP-977).

```text
Wave 0 · serial · SP-984 → SP-980 · SP-977
Wave 1 · SP-979 | SP-999, then SP-981
Wave 2 · SP-985 | SP-995
Wave 3 · SP-990 | SP-976
Wave 4 · SP-975 | SP-978
Wave 5 · SP-997 | SP-998
Wave 6 · SP-982 | SP-986
Wave 7 · SP-993 | SP-1001
Wave 8 · SP-992
Wave 9 · serial — SP-987 → SP-994
Wave 10 · SP-983 | SP-996
Wave 11 · SP-988 | SP-989
Wave 12 · SP-991
Wave 13 · SP-1000
```

Re-plan after each land. SP-999 stays off hot planner files so it can run in parallel with bug-fix waves.

---

## Deferred backlog

| Item | Type | Rationale |
|------|------|-----------|
| [#465](https://github.com/beettlle/pi-spine/issues/465) | bug (P3) | Diagnostics noise bundle — multi-part, needs its own decomposition |
| [#464](https://github.com/beettlle/pi-spine/issues/464) | enh | Authoring contract coverage — separate authoring release |
| [#454](https://github.com/beettlle/pi-spine/issues/454)–[#457](https://github.com/beettlle/pi-spine/issues/457) | enh | #436 follow-ups (saved plans, active-batch exclusion, split-mode guidance, status lane list) — enhancement slot full |
| [#467](https://github.com/beettlle/pi-spine/issues/467), [#468](https://github.com/beettlle/pi-spine/issues/468) | enh | GitLab providers — #469 ships GitHub-only; GitLab refs stay held (fail closed) until #468 |
| [#395](https://github.com/beettlle/pi-spine/issues/395) | doc (P3) | Sidecar adoption docs — tied to footprint-mode epic #390 |
| #390–#396 | epic | Sidecar footprint modes — separate minor |
| #413–#421 | epic | Wave-room / OpsSink / Delta — separate minor |
| #427–#435 | enh | Uber Vibe lessons — separate release |
| #362–#366 | epic | Harness² lessons — separate release |
| #312, #317–#324 | epic | Brutal-audit remediation — separate quality release |
| #408–#412 | epic | Staged review experiment — out of theme |
| #400, #135, #43, #127, #209, #211, #212, #225, #231, #326, #339, #341 | enh | Out of theme |

---

## Risks and blockers

- **Paused batch `20261224T202450-ece1` (resolved):** diagnosis was `pending_lane_land`; engine PID stale; orch already merged. Wave 0 later landed without using salvage as the first path. SP-984, SP-979, and SP-977 are `.DONE` on `main`.
- **Hot planner files:** `src/planner/index.mjs`, `waves.mjs`, `format-plan.mjs`, and `spine-config-schema.mjs` are touched by SP-979/980/993/994/983/987. The planner serializes overlapping tasks; each wave's post-integrate `release:check` guards the merged tree. Every planner task requires "no new config → byte-identical plan" tests.
- **Engine dispatch (SP-996, L2)** and **land-loop finalize (SP-977, L2)** touch `src/batch/` under the 500-line LOC cap.
- **Planner changes repack later waves mid-release** (new weights, caps only when configured). This repo's config sets none of the new caps, so only SP-979's weight change can shift layout; re-plan after every land.
- **SP-997** changes the pi runtime the workers and the extension load. After it lands, `npm install` on `main` picks up the new peer for later waves. If the chosen version needs source changes, the packet stops and records a follow-up instead of adapting code.
- **SP-998** edits `src/batch/reconcile-classify.mjs` (489 of 500 lines); the packet allows a leaf helper module if the fix does not fit.
- **#466 flake** may hit post-integrate `release:check` until SP-978 lands; re-run once and record, do not dismiss a second failure.
- **#461** may fail a done task with `GitignoredDirtyWorktree` until SP-976 lands; recovery per v2.43.0 log: delete the lane-worktree sidecar, `spine batch retry <id>`, `spine batch resume`.
- Doctor quota-risk advisory (#251) fires for the `zai` pin; advisory only. Quota fallback profile `allegretto` is provider failover, not escalation.
- Doctor also warned: SP-991 has 10 file-scope entries (max 8); two leftover stale worktree dirs; `main` is 8 commits ahead of `origin/main`.
- GitNexus `impact` on `TEST_COMMAND_MAX_LENGTH` returned `risk: UNKNOWN` with zero resolved callers. Text search found the only uses at `src/tasks/packet/parse-prompt.mjs` lines 41, 483, and 484.

---

## Recovery log

- 2026-12-24: wave 0 batch `20261224T202450-ece1` paused at operator request ("stop development for now"); diagnosis `pending_lane_land` (SP-984, SP-979, SP-977 lane work not on `main`).
- 2026-12-24: #458/#459 added (SP-990, SP-991); M packets split into S (SP-992–SP-996); SP-983 switched to `Closes #470`.
- 2026-12-24: operator added #462 (SP-998) and the `pi-coding-agent` 1.11.0 bump (SP-997); scope re-submitted for approval.
- 2026-12-26: release restarted. GitNexus re-indexed to `a6e9a35`. Operator required #472. Intake refreshed. Scope remains unapproved.
- 2026-12-26: operator retargeted SP-997 from 1.11.0 to 1.12.0. Packet folder is `spine-tasks/SP-997-bump-pi-coding-agent-1-12-0`.
- 2026-12-26: operator approved release scope. Phase 3 authored SP-999, SP-1001, and SP-1000 for #472; SP-991 `fileScopeMustNotChange` no longer bans `spine-tasks/**`.
- 2026-12-27: wave `20261226T205908-09c3` landed after orch-first recovery from `human_base_diverged` (JSDoc overlap on `src/planner/soft-edges.mjs`).
- 2026-12-27: gate evidence for `20261227T005105-824f` failed unstubbed `npm test` (`tests/planner/soft-edges-plan.test.mjs` ENOENT). Fixture keep-alive hotfix `c0bb8ca1`; gate reopened; 3990/3990 pass.
- 2026-12-27: same ENOENT pattern on `tests/planner/external-gates-plan.test.mjs` during `20261227T020846-37a9`; hotfix `bd628b9a`; 4052/4052 pass.
- 2026-12-27: remaining waves landed. Phase 5 `release:check` exit 0 (4084/4084, 92.26%). Operator approved publish. `npm version minor` (`7ac6ce30`), tag `v2.44.0`, `release.yml` 52148837160 success. Staged package `882a2ca7-0c7e-41cb-bc8e-8df9c0b00f49` approved. `scripts/post-publish-smoke.sh 2.44.0` passed; global upgraded to 2.44.0.

## Publish checklist (Phase 5–6)

- [x] Operator approved scope (`approve release scope`, 2026-12-26)
- [x] All release-scoped tasks `.DONE` on `main` (27/27)
- [x] Post-integrate `release:check` green after **each wave** (logs under `/tmp/pi-spine-post-integrate-wave-*.log`)
- [x] `spine preflight` green
- [x] `npm run release:check` green on final pre-bump `HEAD` (`8e2222df`; 4084/4084, line coverage 92.26%; `/tmp/pi-spine-release-check.log`)
- [x] CI green on final pre-bump `HEAD` — https://github.com/beettlle/pi-spine/actions/runs/52062721638
- [x] `git status` clean at bump (`7ac6ce30`); closeout notes in this manifest and `spine-tasks/CONTEXT.md` remain uncommitted
- [x] Every `Closes` issue above is CLOSED (#453, #458, #459, #460, #461, #462, #463, #466, #469, #470, #471, #472)
- [x] Operator approved publish bump type: minor (2026-12-27)
- [x] `npm version minor` (`7ac6ce30`) + `git push && git push --tags` (`v2.44.0`)
- [x] `release.yml` succeeded — https://github.com/beettlle/pi-spine/actions/runs/52148837160
- [x] Staged package `882a2ca7-0c7e-41cb-bc8e-8df9c0b00f49` approved with 2FA (2026-12-27); `npm view pi-spine version` = 2.44.0
- [x] Post-publish smoke `scripts/post-publish-smoke.sh 2.44.0` passed; global upgraded to 2.44.0 (`/tmp/pi-spine-post-publish-smoke-2.44.0.log`)
