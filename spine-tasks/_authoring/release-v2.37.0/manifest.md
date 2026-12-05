# Release manifest — v2.37.0

**Created:** 2026-12-04
**Current version:** 2.36.2 (`package.json`; HEAD at packet commit `0884534e`)
**Target version:** v2.37.0
**Bump type:** minor
**Profile:** minor
**Operator approved scope:** yes (2026-12-04 initial SP-906–SP-911; **amended** 2026-12-04 for second-pass SP-906–SP-914). Bug-bucket FAIL overridden by operator. Optional #361 contract-exec packet not selected (SP-912 ID reused for advisory salvage).
**Worker model pin:** `zai/glm-5.3-flash` (set 2026-12-04 Phase 4 start; matches `.spine/spine-config.json` `agents.worker.model`) — do not change mid-release ([#248](https://github.com/beettlle/pi-spine/issues/248))
**Agent pin override:** none
**Quota fallback profile:** `allegretto` (provider failover only; not escalation)

---

## Operator request

Release v2.37 containing [#399](https://github.com/beettlle/pi-spine/issues/399) (`lanes.fileScopeMode: "advisory"`).

#399 is one L/XL issue. Its touch set is about 5,300 LOC across 14 files, so it must split before inclusion (minor profile: S/M only).

---

## Composition audit

| Bucket | Selected | Profile limit | Status |
|--------|----------|---------------|--------|
| Documentation | 2 (SP-911 #389 docs slice; SP-914 #399 docs) | 2–4 | PASS (#395 still blocked on #390 children) |
| Bug fixes | 1 selected + 1 candidate | 3–5 | **FAIL** without operator override or a third bug |
| Enhancements | 1 issue (#399, 6 packets) | 1–2 | PASS |
| **Total tasks** | 9 | 10–15 | Under floor (no cap breach) |

**Profile audit:** FAIL (bug bucket) — do not proceed to Phase 3 without operator override.

Why bugs are short: no open issue carries the `bug` label. The only bug-class items are the dependency security findings and one candidate verified in code (below).

---

## Dependency drift

| Check | Result |
|-------|--------|
| `npm outdated` | `@earendil-works/pi-coding-agent` 1.5.2 → 1.8.0 (latest); `@types/node` 22.20.4 → 22.20.7 (wanted) / 26.6.11 (latest); `eslint` 10.15.0 → 10.16.0; `globals` 17.14.0 → 17.15.0; `typebox` 1.3.34 → 1.4.8; `typescript` 6.0.3 → 7.0.2 |
| `npm audit` | 4 total: **3 critical, 1 high** |
| Critical/high detail | `@earendil-works/pi-coding-agent` 0.75.4–1.7.0 (critical, via `pi-mcp`/`cross-spawn`); `@earendil-works/pi-mcp` 0.99.0–1.7.0 (critical); `cross-spawn` 7.0.0–7.1.0 (critical); `minimatch` 7.4.0–11.0.7 (high) |
| Action | **include** — SP-910 (security fix; required even on patch by intake rule). Fix path is `npm audit fix`; expected pi-coding-agent target 1.8.0 (confirm in packet). TypeScript 7 and `@types/node` 26 major drift: **defer** (toolchain majors are minor-profile only and would consume the enh slot) |

---

## Selected tasks

| SP-ID | Issue | Bucket | Size | Title | Notes |
|-------|-------|--------|------|-------|-------|
| SP-906 | #399 | enh | S | `lanes.fileScopeMode` defaults + strict/advisory validation (fail closed) | Partial #399 |
| SP-907 | #399 | enh | S | Characterize advisory-compatible parse, size, and rule matching (tests only) | Partial #399 |
| SP-908 | #399 | enh | S | Analyzer `parallel_file_scope_overlap` → warning in advisory | Partial #399 |
| SP-909 | #399 | enh | S | Worker and reviewer prompts; merge guidance; fail-closed conflict gate | Partial #399 |
| SP-912 | #399 | enh | S | Advisory salvage: bounded WIP auto-commit (Review Level 2, raised on plan review) | Partial #399 |
| SP-913 | #399 | enh | S | Advisory single-lane multi-task start | Partial #399 |
| SP-914 | #399 | docs | S | `create-spine-tasks` advisory docs (runs last, after SP-909) | Closes #399 |
| SP-910 | — (dep security) | bug/hygiene | S | `npm audit fix` to clear 3 critical + 1 high; full `release:check` | No issue exists; create packet only |
| SP-911 | #389 | doc | S | Adoption docs: `export-ignore` + npm `files` allowlist for colocated installs (docs slice only) | Partial #389 |

**Release scope ID:** `SP-906,SP-907,SP-908,SP-909,SP-910,SP-911,SP-912,SP-913,SP-914`

**Second pass (2026-12-04):** M-sized SP-907, SP-908, and SP-909 split and narrowed. SP-907 became test-only because parse and size already accept an empty File Scope. Salvage moved to SP-912 at Review Level 2 because an empty File Scope could commit unrelated WIP. Next Task ID → SP-915. **Amended scope approved** 2026-12-04; packet commit on `main`; Phase 4 execute started.

**Deferred bug candidate (not in scope):** #361 Partial — `contract-exec.mjs` fail-open on failed `git diff` (would have been a new SP-915+). ID SP-912 is advisory salvage in this release.

---

## Gaps requiring new packets

All 882 discovered task packets already have `.DONE`. `spine plan pending` returns 0 tasks. Every SP-906–SP-912 is a new authoring gap (Phase 3). Next Task ID: SP-906 (`spine-tasks/CONTEXT.md`).

---

## Deferred backlog

| Item | Type | Rationale |
|------|------|-----------|
| #395 | doc | Blocked: needs #390 children #392–#394 (sidecar init/engine/Contract) |
| #390 / #391 / #392 / #393 / #394 / #396 | epic/enh | Sidecar footprint epic; out of minor budget |
| #361 | enh (P1) | Only P1 enh; enh slot taken by #399. Partial via SP-912 if approved |
| #324 | epic (P1) | Brutal audit remediation epic; too large |
| #360, #363, #362, #364, #365, #366 | enh | Enh budget (1 issue) used by #399 |
| #339, #341, #317, #318, #320–#323, #312, #326 | enh | Enh budget; P2/P3 |
| #348, #347, #135, #127, #124, #43, #209, #211, #212, #225, #231 | enh | P3 or out of scope |
| TypeScript 7 / `@types/node` 26 | dep | Toolchain major; minor-profile only, enh slot full |

---

## Risks and blockers

- **Bug bucket below floor.** Operator must approve an override or name a third bug.
- **#399 is a behavior-adjacent change.** Default `strict` preserves current behavior. Advisory must keep `fileScopeMustNotChange`, Contract `testCommand`, and fail-closed `MergeConflict` gates.
- **#399 split count.** Four packets make the enh bucket count 1 issue but 4 SP-*. Total stays under the 15-task cap.
- **Dep security bump touches a peer dependency.** `@earendil-works/pi-coding-agent` is a peer and dev dependency. Moving 1.5.2 → 1.8.0 may change runtime behavior. Verify in SP-910 with `release:check`.
- **Pre-existing `main` state.** HEAD is `9107c3d` (`2.36.2`). Working tree clean. GitNexus index refreshed to `9107c3d` (up-to-date).

---

## Publish checklist (Phase 5–6)

- [x] Operator approved scope (this manifest: `Operator approved scope: yes`; amended 2026-12-04)
- [x] All release-scoped tasks `.DONE` on `main` (SP-906–SP-914)
- [x] Post-integrate `npm run release:check` green after each wave (exit code verified; wave2 needed agent-template rebase commit)
- [x] `spine preflight` green (0 pending)
- [x] `npm run release:check` green on pre-tag `HEAD` `549bfe6b` — exit 0; 3570 pass; 91.52% coverage
- [x] CI workflow green on `549bfe6b` ([47470472899](https://github.com/beettlle/pi-spine/actions/runs/47470472899))
- [x] Operator approved publish with bump type `minor` (2026-12-05)
- [x] `npm version minor` + `git push && git push --tags` → tag `v2.37.0` @ `920cf95c`
- [x] `release.yml` succeeded ([47472588797](https://github.com/beettlle/pi-spine/actions/runs/47472588797)); GitHub Release created
- [x] Staged package approved (2FA): stage id `12986ada-fbf3-4b1d-839e-a842a19f90d6`; `npm view pi-spine version` = 2.37.0
- [x] Post-publish smoke OK; `npm install -g pi-spine@2.37.0` — global `spine` prints 2.37.0

**Issues:** #399 CLOSED after SP-914 land. #389 remains OPEN (Partial via SP-911).

**Pre-publish fix:** `fix(batch): unquote git porcelain paths for Linux CI quotepath` (`549bfe6b`) — SP-912 advisory salvage parity failed under `core.quotepath` octal escapes.

**Published:** 2026-12-05 — tag `v2.37.0` @ `920cf95c`; Release [47472588797](https://github.com/beettlle/pi-spine/actions/runs/47472588797); GitHub [v2.37.0](https://github.com/beettlle/pi-spine/releases/tag/v2.37.0); smoke log `/tmp/pi-spine-v237-post-publish-smoke.log`.
