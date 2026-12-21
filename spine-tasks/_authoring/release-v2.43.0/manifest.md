# Release manifest — v2.43.0

**Created:** 2026-12-19
**Current version:** 2.42.0
**Target version:** v2.43.0
**Bump type:** minor
**Profile:** minor
**Operator approved scope:** yes (2026-12-19)
**Worker model pin:** zai/glm-5.3-flash (`.spine/spine-config.json` `agents.worker.model`, set once) — do not change mid-release ([#248](https://github.com/beettlle/pi-spine/issues/248))
**Agent pin override:** none

Theme: onboarding overhaul (init / deps / rules / preflight dead ends) plus the core of [#436](https://github.com/beettlle/pi-spine/issues/436) planner packing.

---

## Composition audit

| Bucket | Selected | Profile limit | Status |
|--------|----------|---------------|--------|
| Documentation | 2 (SP-954, SP-966) | 2–4 | PASS |
| Bug fixes | 6 (SP-958, SP-959, SP-962, SP-963, SP-969, SP-970) | 3–5 | WARN (+1) |
| Enhancements | 4 features (deps commands SP-956+SP-967; rules install SP-957+SP-968; `init --repair` SP-964; planner packing SP-971–SP-974) | 1–2 | WARN (override) |
| Quality | 4 (SP-955, SP-960, SP-961, SP-965) | — | — |
| **Total tasks** | 21 | 10–15 | WARN (override) |

**Profile audit:** PASS with operator override (4 enhancement features, 21 tasks vs cap 15). All tasks are Size S except SP-964 (M). The #436 core was added at operator request (2026-12-19) and runs as a separate, final scope.

---

## Dependency drift

| Check | Result |
|-------|--------|
| `npm outdated` | `@types/node` 22.20.4 → 26.6.12 (major), `eslint` 10.15.0 → 10.17.0, `globals` 17.14.0 → 17.15.0, `typebox` 1.3.34 → 1.4.10, `typescript` 6.0.3 → 7.1.2 (major) |
| `npm audit` highs/criticals | 0 (1 low, 2 moderate; transitive `semver` under `@earendil-works/pi-coding-agent`, fix is a breaking peer bump) |
| Action | deferred: no security high; toolchain majors (TypeScript 7, `@types/node` 26) and the peer bump exceed the onboarding theme and the enhancement slot is already over cap |

---

## Selected tasks

| SP-ID | Issue | Bucket | Size | Title | Notes |
|-------|-------|--------|------|-------|-------|
| SP-954 | [#437](https://github.com/beettlle/pi-spine/issues/437) | doc | S | dependencies.json v1 format in authoring rule + skill | Closes |
| SP-955 | [#438](https://github.com/beettlle/pi-spine/issues/438) | quality | S | Split init into `src/init/*` | Closes |
| SP-956 | [#439](https://github.com/beettlle/pi-spine/issues/439) | enh | S | Pure `deps-file.mjs` module | Closes |
| SP-957 | [#440](https://github.com/beettlle/pi-spine/issues/440) | enh | S | Package spine rules + `spine rules install` | Closes |
| SP-958 | [#441](https://github.com/beettlle/pi-spine/issues/441) | bug | S | Init scaffolds `dependencies.json` | Closes |
| SP-959 | [#442](https://github.com/beettlle/pi-spine/issues/442) | bug | S | Preflight dependencies.json dead end | Closes |
| SP-960 | [#443](https://github.com/beettlle/pi-spine/issues/443) | quality | S | Guard test for documented dependencies.json examples | Closes |
| SP-961 | [#444](https://github.com/beettlle/pi-spine/issues/444) | quality | S | Commit-based release notes + remove stray `test.txt` | Closes |
| SP-962 | [#445](https://github.com/beettlle/pi-spine/issues/445) | bug | S | Init testing-command detection | Closes |
| SP-963 | [#446](https://github.com/beettlle/pi-spine/issues/446) | bug | S | Init next-steps output | Closes |
| SP-964 | [#447](https://github.com/beettlle/pi-spine/issues/447) | enh | M | `spine init --repair` | Closes |
| SP-965 | [#448](https://github.com/beettlle/pi-spine/issues/448) | quality | S | Greenfield onboarding E2E test | Closes |
| SP-966 | [#449](https://github.com/beettlle/pi-spine/issues/449) | doc | S | Onboarding docs refresh | Closes |
| SP-967 | [#450](https://github.com/beettlle/pi-spine/issues/450) | enh | S | `spine deps init` / `spine deps repair` CLI | Closes |
| SP-968 | [#451](https://github.com/beettlle/pi-spine/issues/451) | enh | S | Doctor advisory for drifted spine rules | Closes |
| SP-969 | [#452](https://github.com/beettlle/pi-spine/issues/452) | bug | S | Init `baseBranch`, Flutter hook, `TP-` prefix defaults | Closes |
| SP-970 | [#436](https://github.com/beettlle/pi-spine/issues/436) | bug | S | Merge lanes when a task overlaps several lanes | Refs |
| SP-971 | [#436](https://github.com/beettlle/pi-spine/issues/436) | enh | S | Critical-path ordering of ready tasks | Refs |
| SP-972 | [#436](https://github.com/beettlle/pi-spine/issues/436) | enh | S | Overlap components module (union-find) | Refs |
| SP-973 | [#436](https://github.com/beettlle/pi-spine/issues/436) | enh | S | Overlap-aware ready-set chunking | Refs |
| SP-974 | [#436](https://github.com/beettlle/pi-spine/issues/436) | enh | S | Richer plan output (weights, profile, split reason) | Refs |

**Onboarding scope ID:** `SP-954,SP-955,SP-956,SP-957,SP-958,SP-959,SP-960,SP-961,SP-962,SP-963,SP-964,SP-965,SP-966,SP-967,SP-968,SP-969`

**Planner scope ID (runs after onboarding):** `SP-970,SP-971,SP-972,SP-973,SP-974`

#436 closes only after SP-970–SP-974 land, with a comment linking the deferred follow-ups #453–#457.

---

## Sequence runner (Phase 4)

```bash
node bin/spine.mjs tasks validate <scope>
node bin/spine.mjs plan <scope>
node bin/spine.mjs batch start <scope> --wave N    # detached
node bin/spine.mjs wait --until completed,failed,needs_integrate,needs_retry,aborted --timeout 4h --interval 60
node bin/spine.mjs gate approve && node bin/spine.mjs integrate && npm install && node bin/spine.mjs batch complete
npm run release:check 2>&1 | tee /tmp/pi-spine-post-integrate-wave-${WAVE}.log; test "${PIPESTATUS[0]}" -eq 0
git push origin main
```

Run the onboarding scope to completion first, then the planner scope. A planner change must not repack onboarding waves mid-release.

---

## Gaps requiring new packets

| Issue | Bucket | Proposed SP-ID | Author with |
|-------|--------|----------------|-------------|
| #436 (proposal 2) | bug | SP-970 | create-spine-tasks (lean) |
| #436 (proposal 4) | enh | SP-971 | create-spine-tasks (lean) |
| #436 (proposal 1) | enh | SP-972, SP-973 | create-spine-tasks (lean) |
| #436 (proposal 6) | enh | SP-974 | create-spine-tasks (lean) |

---

## Wave plan snapshot

Onboarding (`spine plan`, 2026-12-18): W0 SP-954/955/956/961 · W1 SP-957→SP-967 (serial lane)/958/960 · W2 SP-959/962/963/968 · W3 SP-969 · W4 SP-964/965 · W5 SP-966.

Planner (expected): P0 SP-970/SP-972 · P1 SP-971 · P2 SP-973 · P3 SP-974. Replaced with real `spine plan` output after Phase 3 authoring.

---

## Deferred backlog

| Item | Type | Rationale |
|------|------|-----------|
| [#453](https://github.com/beettlle/pi-spine/issues/453) | enh | #436 policy caps — split out; release over enhancement cap |
| [#454](https://github.com/beettlle/pi-spine/issues/454) | enh | #436 saved plans — split out |
| [#455](https://github.com/beettlle/pi-spine/issues/455) | enh | #436 plan pending excludes active batch — split out |
| [#456](https://github.com/beettlle/pi-spine/issues/456) | enh | #436 default `waves.mode split` guidance — split out |
| [#457](https://github.com/beettlle/pi-spine/issues/457) | enh | #436 plain `spine status` lane list — split out |
| #390–#396 | epic | Sidecar footprint modes — separate minor |
| #413–#421 | epic | Wave-room / OpsSink / Delta — separate minor |
| #427–#435 | enh | Uber Vibe lessons — separate release |
| #366, #362–#365 | epic | Harness² lessons — separate release |
| #324, #317–#323, #312 | epic | Brutal-audit remediation — separate quality release |
| #400, #135 | enh | Dashboard — out of theme |
| #408–#412 | epic | Staged review experiment — out of theme |

Close-out audit: [#360](https://github.com/beettlle/pi-spine/issues/360) and [#361](https://github.com/beettlle/pi-spine/issues/361) closed 2026-12-19 (acceptance criteria met by SP-951–SP-953 in v2.42.0).

---

## Risks and blockers

- SP-970 and SP-973 change the lane layout `src/batch/engine.mjs` and `src/batch/sequence-plan.mjs` consume. Mitigations: Review Level 2 on SP-970, planner scope runs last, `release:check` after every wave.
- SP-973 may change expectations in `tests/planner/ready-set-chunking.test.mjs` / `ready-set-weight-packing.test.mjs`; each change must be justified in the task STATUS.
- Doctor quota-risk advisory (#251) fires for the `zai` pin; advisory only.
- Another spine batch (global install, different repo) may compete for local swap during reviews.

---

## Recovery log

- Wave 1: post-integrate fix `d949046b` — removed new `@ts-nocheck` in `src/config/cursor-rules/install.mjs` (SP-957); `spine deps` missing-file tests now delete the `dependencies.json` SP-958 scaffolds. One coverage-run flake in `reviewer-artifact-early-honor.test.mjs` (passed in isolation and on re-run).
- Wave 3: post-integrate fix `f5c50ada` — `spine-config-testing` test ignores the SP-969 non-git `baseBranch` hint.
- Wave 5: SP-966 failed `GitignoredDirtyWorktree` on the engine-written `worker-usage.json` in the lane worktree; diagnose suggested `git rm --cached` (file was never tracked). Deleted the file, `spine batch retry SP-966`, resumed.
- Planner wave 2: SP-973 `contract_failed` on type-only JSDoc edits to `src/planner/overlap-components.mjs`; amended PROMPT (`f396eea5`), retried.

## Publish checklist (Phase 5–6)

- [x] All release-scoped tasks `.DONE` on `main` (21/21)
- [x] Post-integrate `release:check` green after **each wave** — onboarding `/tmp/pi-spine-post-integrate-wave-{0..5}.log`, planner `/tmp/pi-spine-post-integrate-planner-{0..2}.log`
- [x] `spine preflight` green
- [x] `npm run release:check` green on `d756b1ca` — exit 0, 3862/3862 tests, line coverage 91.97% (`/tmp/pi-spine-release-check.log`)
- [x] CI green on `d756b1ca` — https://github.com/beettlle/pi-spine/actions/runs/50705901015
- [x] `git status` clean
- [x] Issues closed on land: #436–#452
- [x] Operator approved publish bump type: minor (2026-12-20)
- [x] `release:check` re-run on `3c46194b` (exit 0, 3862/3862) + CI green on `3c46194b`
- [x] `npm version minor` (`d4230043`) + `git push && git push --tags` (`v2.43.0`)
- [x] `release.yml` succeeded — https://github.com/beettlle/pi-spine/actions/runs/50722134193
- [x] Staged package `41ac5c0c-0ba7-418a-8740-b9f2101ff3ae` approved with 2FA (2026-12-21); `npm view pi-spine version` = 2.43.0
- [x] Post-publish smoke `scripts/post-publish-smoke.sh 2.43.0` passed; global upgraded to 2.43.0
- [x] Lessons filed: #460–#466
