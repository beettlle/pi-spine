# Release manifest — v2.37.0 (DRAFT)

**Created:** 2026-12-04
**Current version:** 2.36.2 (`package.json`; HEAD `9107c3d`)
**Target version:** v2.37.0
**Bump type:** minor
**Profile:** minor
**Operator approved scope:** yes (2026-12-04) — approved draft composition SP-906–SP-911. Bug-bucket FAIL was shown; SP-912 not selected.
**Worker model pin:** TBD — set once at Phase 4 start; do not change mid-release ([#248](https://github.com/beettlle/pi-spine/issues/248))
**Agent pin override:** none

---

## Operator request

Release v2.37 containing [#399](https://github.com/beettlle/pi-spine/issues/399) (`lanes.fileScopeMode: "advisory"`).

#399 is one L/XL issue. Its touch set is about 5,300 LOC across 14 files, so it must split before inclusion (minor profile: S/M only).

---

## Composition audit

| Bucket | Selected | Profile limit | Status |
|--------|----------|---------------|--------|
| Documentation | 1 (#389 docs slice) | 2–4 | WARN (below floor; #395 blocked on #390 children) |
| Bug fixes | 1 selected + 1 candidate | 3–5 | **FAIL** without operator override or a third bug |
| Enhancements | 1 issue (#399, 4 packets) | 1–2 | PASS |
| **Total tasks** | 6 | 10–15 | Under target (no cap breach) |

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
| SP-907 | #399 | enh | M | Advisory File Scope: accept coarse globs / empty section in parse, size doctor, rule matching, salvage | Partial #399 |
| SP-908 | #399 | enh | M | Advisory: analyzer `parallel_file_scope_overlap` → warning; `canStartMultiTaskBatch` allows single-lane; keep overlap packing | Partial #399 |
| SP-909 | #399 | enh | M | Mode-aware worker/reviewer prompts; `create-spine-tasks` docs; tests that merge conflict and `fileScopeMustNotChange` gates stay fail-closed | Closes #399 |
| SP-910 | — (dep security) | bug/hygiene | S | `npm audit fix` to clear 3 critical + 1 high; full `release:check` | No issue exists; create packet only |
| SP-911 | #389 | doc | S | Adoption docs: `export-ignore` + npm `files` allowlist for colocated installs (docs slice only) | Partial #389 |

**Release scope ID:** `SP-906,SP-907,SP-908,SP-909,SP-910,SP-911`

**Optional bug (operator choice):**

| SP-ID | Issue | Bucket | Size | Title | Notes |
|-------|-------|--------|------|-------|-------|
| SP-912 (proposed) | #361 (Partial) | bug | S | `src/batch/contract-exec.mjs:259`: failed `git diff` yields `[]`, so `fileScopeMustNotChange` silently passes; fail closed as `unknown` | Verified in code on `main`. Tracked under P1 enh #361 — needs operator OK to treat as bug slot |

Adding SP-912 brings bugs to 2 of the 3 required. A third bug still needs an operator override or a new candidate.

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

- [ ] Operator approved scope (this manifest: `Operator approved scope: yes`)
- [ ] All release-scoped tasks `.DONE` on `main`
- [ ] Post-integrate `npm run release:check` green after each wave (exit code verified)
- [ ] `spine preflight` green
- [ ] `npm run release:check` green on final `HEAD`
- [ ] CI workflow green on `HEAD` (`gh run list`)
- [ ] `git status` clean
- [ ] Operator approved publish with bump type `minor`
- [ ] `npm version minor` + `git push && git push --tags`
- [ ] `release.yml` succeeded; staged package approved (2FA); `npm view pi-spine version` = 2.37.0
- [ ] Post-publish smoke; `npm install -g pi-spine@2.37.0`
