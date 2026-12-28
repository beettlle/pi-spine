# Release manifest — v2.45.0

**Created:** 2026-12-27
**Updated:** 2026-12-28
**Current version:** 2.45.0 (shipped; was 2.44.0 at intake)
**Target version:** v2.45.0
**Bump type:** minor
**Profile:** minor
**Operator approved scope:** yes (2026-12-27)
**Worker model pin:** zai/glm-5.3-flash (`.spine/spine-config.json` `agents.worker.model`) — do not change mid-release ([#248](https://github.com/beettlle/pi-spine/issues/248))
**Agent pin override:** yes (2026-12-27, per-task `**Profile:** allegretto` / `kimi-coding/k3.1-pro` on SP-1002, SP-1003, SP-1004, SP-1005, SP-1011, SP-1012, SP-1013, SP-1015, SP-1016, SP-1024, SP-1025, SP-1026; flash pin unchanged; SP-1021 and SP-1023 stayed on flash because wave 0 was already running)

Theme: remaining v2.43.0 diagnostics bugs, then the oldest open P2 issues that still reproduce at HEAD. Operator instruction (2026-12-27): close stale epic [#324](https://github.com/beettlle/pi-spine/issues/324); besides bug fixes, implement/close P2 issues from oldest to newest. Later the same day: add [#323](https://github.com/beettlle/pi-spine/issues/323), approve release scope, and pause after creating the spine tasks.

Intake: `spine plan pending` reported 0 pending tasks (978 `.DONE`). Every selected issue was a Phase 3 authoring gap. Next Task ID at intake: **SP-1002**. After authoring: **SP-1017**. After 2026-12-27 M→S split: **SP-1027**.

Phase 4 completed 2026-12-28. Operator approved publish; `pi-spine@2.45.0` is live.

---

## Composition audit

| Bucket | Selected | Profile limit | Status |
|--------|----------|---------------|--------|
| Documentation | 3 tasks (SP-1011 / #465; SP-1012 / #312 #317 #318; SP-1016 / #323) | 2–4 | PASS |
| Bug fixes | 1 issue, 6 tasks (#465 → SP-1002–SP-1005, SP-1013, SP-1011 docs counted separately) | 3–5 | WARN (only one open `bug` issue; operator override) |
| Enhancements | 4 oldest closable P2 issues (#312, #317, #318, #323) | 1–2 | WARN (operator override: P2 oldest-to-newest plus #323) |
| **Total tasks** | 21 | 10–15 | WARN (M→S split override) |

**Profile audit:** PASS with operator override (approved 2026-12-27). Bug-issue count is 1 because the only open labeled bug is #465. Enhancement-issue count is 4 because the operator asked to close P2s oldest-to-newest and then add #323. Original authoring sat at the 15-task cap. 2026-12-27 split of SP-1007/SP-1009/SP-1010/SP-1014 into SP-1017–SP-1026 raises the live scope to 21 tasks for the flash worker pin (same override pattern as v2.43.0).

---

## Dependency drift

| Check | Result |
|-------|--------|
| `npm outdated` | `@types/node` 22.20.4 → 26.6.12 (major), `eslint` 10.15.0 → 10.17.0, `globals` 17.14.0 → 17.15.1, `typebox` 1.3.34 → 1.4.13, `typescript` 6.0.3 → 7.1.2 (major). `@earendil-works/pi-coding-agent` is current at 1.12.0. |
| `npm audit` highs/criticals | 0 |
| Action | deferred: no audit high/critical; peer `pi-coding-agent` is not ≥1 minor behind; toolchain majors and same-major drift wait. No open dep-bump issue. |

---

## Selected tasks

| SP-ID | Issue | Bucket | Size | Review | Title | Notes |
|-------|-------|--------|------|--------|-------|-------|
| SP-1002 | [#465](https://github.com/beettlle/pi-spine/issues/465) | bug | S | L1 | Evidence summary matches live gate and integrate state | Partial; Kimi `allegretto` |
| SP-1003 | [#465](https://github.com/beettlle/pi-spine/issues/465) | bug | S | L1 | Gate stays closed when required test evidence is missing | Partial; after SP-1002; Kimi `allegretto` |
| SP-1004 | [#465](https://github.com/beettlle/pi-spine/issues/465) | bug | S | L1 | Quiet `stale_engine_pid` on healthy diagnose | Partial; Kimi `allegretto` |
| SP-1005 | [#465](https://github.com/beettlle/pi-spine/issues/465) | bug | S | L1 | Preflight names the failing check | Partial; Kimi `allegretto` |
| SP-1013 | [#465](https://github.com/beettlle/pi-spine/issues/465) | bug | S | L1 | Pre-landed warning ignores declared dependency paths | Partial; Kimi `allegretto` |
| SP-1011 | [#465](https://github.com/beettlle/pi-spine/issues/465) | doc | S | L0 | Document the diagnostics fixes | Closes; after SP-1002–1005 and SP-1013; Kimi `allegretto` |
| SP-1006 | [#312](https://github.com/beettlle/pi-spine/issues/312) | enh | S | L1 | Supervisor observations only on change plus heartbeat | Partial; oldest open P2 (2026-09-27) |
| SP-1007 | [#312](https://github.com/beettlle/pi-spine/issues/312) | enh | M | L2 | Incremental journal reader for reconcile ticks | **Superseded** by SP-1017, SP-1018 |
| SP-1017 | [#312](https://github.com/beettlle/pi-spine/issues/312) | enh | S | L2 | Incremental journal reader leaf | Partial; after SP-1006; `readJournalEvents` impact **HIGH** |
| SP-1018 | [#312](https://github.com/beettlle/pi-spine/issues/312) | enh | S | L2 | Reconcile and supervisor use incremental journal | Closes after SP-1017 |
| SP-1008 | [#317](https://github.com/beettlle/pi-spine/issues/317) | enh | S | L1 | Fail fast when `agentSession` cannot isolate lanes | Partial |
| SP-1009 | [#317](https://github.com/beettlle/pi-spine/issues/317) | enh | M | L2 | Per-lane tool context for `agentSession` workers | **Superseded** by SP-1019, SP-1020 |
| SP-1019 | [#317](https://github.com/beettlle/pi-spine/issues/317) | enh | S | L1 | Pass `agentSession` env and timeouts | Partial; after SP-1008 |
| SP-1020 | [#317](https://github.com/beettlle/pi-spine/issues/317) | enh | S | L2 | Per-lane tool context for `agentSession` workers | Closes after SP-1019 |
| SP-1010 | [#318](https://github.com/beettlle/pi-spine/issues/318) | enh | M | L2 | Replace `SPINE_TEST_*` production hooks with injection | **Superseded** by SP-1021–SP-1024 |
| SP-1021 | [#318](https://github.com/beettlle/pi-spine/issues/318) | enh | S | L2 | Inject `gitPorcelain` failure seam | Partial; `gitPorcelain` MEDIUM; flash (wave 0 running) |
| SP-1022 | [#318](https://github.com/beettlle/pi-spine/issues/318) | enh | S | L1 | Inject git inspection failure seam | Partial |
| SP-1023 | [#318](https://github.com/beettlle/pi-spine/issues/318) | enh | S | L2 | Inject strip-DONE failure seam | Partial; flash (wave 0 running) |
| SP-1024 | [#318](https://github.com/beettlle/pi-spine/issues/318) | enh | S | L1 | Arch guard against `SPINE_TEST_*` hooks | Closes after SP-1021–SP-1023; Kimi `allegretto` |
| SP-1012 | [#312](https://github.com/beettlle/pi-spine/issues/312) [#317](https://github.com/beettlle/pi-spine/issues/317) [#318](https://github.com/beettlle/pi-spine/issues/318) | doc | S | L0 | Document supervisor, agentSession, and test-hook changes | after SP-1018, SP-1020, SP-1024, SP-1011; Kimi `allegretto` |
| SP-1014 | [#323](https://github.com/beettlle/pi-spine/issues/323) | enh | M | L1 | Branch coverage threshold and recovery-module floors | **Superseded** by SP-1025, SP-1026 |
| SP-1025 | [#323](https://github.com/beettlle/pi-spine/issues/323) | enh | S | L1 | Aggregate branch coverage threshold | Partial; Kimi `allegretto` |
| SP-1026 | [#323](https://github.com/beettlle/pi-spine/issues/323) | enh | S | L1 | Recovery-module coverage floors | Partial; after SP-1025; Kimi `allegretto` |
| SP-1015 | [#323](https://github.com/beettlle/pi-spine/issues/323) | enh | S | L1 | Real-Pi workflow runs or skips explicitly | Closes; Kimi `allegretto` |
| SP-1016 | [#323](https://github.com/beettlle/pi-spine/issues/323) | doc | S | L0 | Document CI branch coverage and real-Pi gate | after SP-1026, SP-1015, SP-1012; Kimi `allegretto` |

**Release scope ID:** `SP-1002,SP-1003,SP-1004,SP-1005,SP-1006,SP-1008,SP-1011,SP-1012,SP-1013,SP-1015,SP-1016,SP-1017,SP-1018,SP-1019,SP-1020,SP-1021,SP-1022,SP-1023,SP-1024,SP-1025,SP-1026`

`integrations.issues.syncOnLand` is **true** in this checkout, so `Closes` issues close on integrate when the packet path is readable.

HEAD checks used for selection:

- `#312`: `src/batch/supervisor-spawn.mjs` still appends `supervisor.observation` every tick.
- `#317`: `spawnWorker` still omits `extraEnv` / timeouts on the `agentSession` branch (`src/batch/worker-spawn.mjs`).
- `#318`: `SPINE_TEST_*` still present in `lane-commit.mjs`, `reconcile-classify.mjs`, and `engine-lanes.mjs`.
- `#323`: artifact half is done (`git ls-files coverage` empty; `coverage/` gitignored). Branch floors, real-Pi job, and `--if-present` remain.
- `#400` occupancy, wait-reason, and subprocess phase already exist on `main`; leave OPEN for a later close-or-remainder check. Not selected.

LOC caps at authoring: `journal.mjs` 499, `gate.mjs` 498, `engine-lanes.mjs` 498, `reconcile-classify.mjs` 493, `integrate-plan.mjs` 492, `reconcile-batch.mjs` 489. Packets require leaf modules rather than growing those files past 500.

---

## Sequence runner (Phase 4)

Scope is approved. Operator asked to **pause after creating the spine tasks**. Do **not** start Phase 4 in this session.

```bash
node bin/spine.mjs tasks validate SP-1002 SP-1003 SP-1004 SP-1005 SP-1006 SP-1008 SP-1011 SP-1012 SP-1013 SP-1015 SP-1016 SP-1017 SP-1018 SP-1019 SP-1020 SP-1021 SP-1022 SP-1023 SP-1024 SP-1025 SP-1026
node bin/spine.mjs plan SP-1002,SP-1003,SP-1004,SP-1005,SP-1006,SP-1008,SP-1011,SP-1012,SP-1013,SP-1015,SP-1016,SP-1017,SP-1018,SP-1019,SP-1020,SP-1021,SP-1022,SP-1023,SP-1024,SP-1025,SP-1026
node bin/spine.mjs run sequence SP-1002,SP-1003,SP-1004,SP-1005,SP-1006,SP-1008,SP-1011,SP-1012,SP-1013,SP-1015,SP-1016,SP-1017,SP-1018,SP-1019,SP-1020,SP-1021,SP-1022,SP-1023,SP-1024,SP-1025,SP-1026 --dry-run
```

**Regression gate** after each integrate:

```bash
npm run release:check 2>&1 | tee /tmp/pi-spine-post-integrate-wave-${WAVE:-main}.log
test "${PIPESTATUS[0]}" -eq 0
```

---

## Gaps requiring new packets

| Issue | Bucket | Proposed SP-ID | Author with |
|-------|--------|----------------|-------------|
| #465 | bug + doc | SP-1002–SP-1005, SP-1013, SP-1011 | create-spine-tasks (lean); split the five diagnostic items |
| #312 | enh + doc | SP-1006, SP-1017, SP-1018, SP-1012 | create-spine-tasks (lean); SP-1007 superseded |
| #317 | enh | SP-1008, SP-1019, SP-1020 | create-spine-tasks (lean); short-term guard then env then per-lane context; SP-1009 superseded |
| #318 | enh | SP-1021–SP-1024 | create-spine-tasks (lean); one seam per packet plus arch guard; SP-1010 superseded |
| #323 | enh + doc | SP-1025, SP-1026, SP-1015, SP-1016 | create-spine-tasks (lean); artifact cleanup already on `main`; SP-1014 superseded |

---

## Wave plan snapshot

`spine plan` on the 21-task live scope at 2026-12-27 after the M→S split: **12 waves**, `maxParallel` 2. Original 15-task snapshot was 10 waves with `SP-1007 || SP-1009`.

- Wave 0: `SP-1021` || `SP-1023` (weight 4, L2 2)
- Wave 1: `SP-1002` || `SP-1006`
- Wave 2: `SP-1008` || `SP-1004`
- Wave 3: `SP-1005` || `SP-1013`
- Wave 4: `SP-1022` || `SP-1025`
- Wave 5: `SP-1015`
- Wave 6: `SP-1017` || `SP-1003`
- Wave 7: `SP-1019` || `SP-1024`
- Wave 8: `SP-1026`
- Wave 9: `SP-1011` || `SP-1018`, then `SP-1020`
- Wave 10: `SP-1012`
- Wave 11: `SP-1016`

`spine tasks validate` passed 21/21. `spine tasks analyze` reported 0 blocking, 3 warnings (ready-set size vs `waves.maxTasks=4`, plus a pre-existing missing `_explore/engine-lanes-split/findings.md`). `spine preflight` failed `git-clean` because the authoring tree is uncommitted; Phase 4 was not started.

Do not start wave 0 in this session.

---

## Deferred backlog

| Item | Type | Rationale |
|------|------|-----------|
| [#395](https://github.com/beettlle/pi-spine/issues/395) | doc (P2) | Only open documentation issue; remaining AC depends on sidecar init [#392](https://github.com/beettlle/pi-spine/issues/392). Partial docs already on `main` via SP-924 / SP-932. |
| [#320](https://github.com/beettlle/pi-spine/issues/320) | enh (P2) | `@ts-nocheck` burn-down of core modules is L-sized; next oldest P2 after #323 |
| [#321](https://github.com/beettlle/pi-spine/issues/321) | enh (P2) | Structure-policy enforcement; prerequisite for #322; large lint surface |
| [#322](https://github.com/beettlle/pi-spine/issues/322) | enh (P2) | Oversized-module split; L; depends on #321 |
| [#326](https://github.com/beettlle/pi-spine/issues/326) | enh (P2) | Investigation plus rubric/canary; not a single closeable S/M packet |
| [#339](https://github.com/beettlle/pi-spine/issues/339) | enh (P2) | Worker extension isolation; next after the selected P2s if a later release expands scope |
| [#362](https://github.com/beettlle/pi-spine/issues/362), [#363](https://github.com/beettlle/pi-spine/issues/363) | enh (P2) | Newer than #339; later in oldest-first order |
| [#390](https://github.com/beettlle/pi-spine/issues/390)–[#396](https://github.com/beettlle/pi-spine/issues/396) | epic | Sidecar footprint modes — separate minor |
| [#400](https://github.com/beettlle/pi-spine/issues/400) | enh (P2) | Occupancy / wait-reason / subprocess phase already on `main`; confirm remaining AC later |
| [#413](https://github.com/beettlle/pi-spine/issues/413)–[#418](https://github.com/beettlle/pi-spine/issues/418) | epic | Wave-room / OpsSink — separate minor |
| [#427](https://github.com/beettlle/pi-spine/issues/427)–[#435](https://github.com/beettlle/pi-spine/issues/435) | enh | Uber Vibe lessons — later P2s |
| [#454](https://github.com/beettlle/pi-spine/issues/454)–[#457](https://github.com/beettlle/pi-spine/issues/457), [#464](https://github.com/beettlle/pi-spine/issues/464), [#467](https://github.com/beettlle/pi-spine/issues/467) | enh | Newer P2s |
| Remaining P3s | P3 | Defer unless trivial |
| Toolchain majors | deps | TypeScript 7, `@types/node` 26 deferred |

Open issue count at intake: 64, then 63 after closing #324.

---

## Risks and blockers

- Profile bug budget cannot be filled from labeled bugs. Operator override recorded with scope approval.
- Enhancement count exceeds 1–2 because of the P2-oldest override plus #323.
- `#312` incremental journal reader: GitNexus `readJournalEvents` upstream **HIGH** (32 direct callers, 116 impacted, lower-bound). SP-1017 (leaf reader) and SP-1018 (reconcile/supervisor wiring) are Review Level 2.
- `#317` per-lane context is Review Level 2 on SP-1020; SP-1019 owns env/timeout pass-through. Keep File Scope on spawn, session worker, worker tools, and `bin/spine-report-progress.mjs`.
- 2026-12-27: live scope is 21 S tasks after splitting the four M packets. Minor cap 10–15 needs the recorded override.
- 2026-12-27: per-task Kimi routing on 12 S/L0–L1 packets (`**Profile:** allegretto`). Release pin stays `zai/glm-5.3-flash`. SP-1021 and SP-1023 stayed on flash because wave 0 was already running. L2 and engine-seam packets stay on flash.
- Doctor quota-risk advisory (#251) fires for the `zai` pin; advisory only.
- `main` was 1 commit ahead of `origin/main` at intake (`b5c2e916`).
- GitNexus index was refreshed to `b5c2e91` before intake. Packet files added after that do not change source symbols.
- Phase 4 paused by operator after packet creation.

---

## Intake notes

Closed during intake: [#324](https://github.com/beettlle/pi-spine/issues/324) at 2026-12-27T19:03:44Z. Remaining epic children stay OPEN as standalone P2s.

Operator 2026-12-27: “Add #323 and then release scope approved but pause after creating the spine tasks.”

---

## Publish checklist (Phase 5–6)

- [x] Operator approved scope (2026-12-27)
- [x] All release-scoped tasks `.DONE` on `main`
- [x] Post-integrate `release:check` green after **each wave**
- [x] `spine preflight` green
- [x] `npm run release:check` green on final `HEAD`
- [x] `git status` clean
- [x] Operator approved publish bump type: minor
- [x] `npm version minor` + `git push && git push --tags`
- [x] `release.yml` succeeded
- [x] Post-publish smoke per `docs/release/npm-publish.md`

- 2026-12-28: remaining waves landed. Coverage isolation `b9e6e4e6` after the 78% `resume.mjs` floor flaked. Operator approved publish. `npm version minor` (`794551cf`), tag `v2.45.0`, `release.yml` 52248073038 success. Staged package `4f02a9eb-7714-447b-a097-8ecc1b06fe6d` approved. `scripts/post-publish-smoke.sh 2.45.0` passed; global upgraded to 2.45.0.
