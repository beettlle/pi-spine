# SP-943: bump pi-coding-agent to 1.10.0 — Status

**Current Step:** Complete
**Status:** ✅ Complete — .DONE pending
**Last Updated:** 2026-12-12
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Record current version
- [x] Capture npm audit summary

---

### Step 1: Bump to 1.10.0
**Status:** ✅ Complete

- [x] Resolve 1.10.0 in lockfile
- [x] Re-check audit

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] lint
- [x] typecheck
- [x] Contract testCommand
- [x] doctor pi version supported

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged
- [x] Create `.DONE`

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|
| 0 | Plan | 0 | APPROVE | .reviews/0-20261212T193754.md |

---

## Retry Note (2026-12-12)

First `.DONE` run failed engine contract verify: original `fileScopeMustNotChange: src/**` tripped on SP-941's same-lane commits (`src/doctor/rules-manifest.mjs`), not on SP-943 changes (lockfile-only). Engine synced Amendment 1 into PROMPT.md (parallel-lane product paths: `README.md`, `src/dashboard/**`, `bin/**`) before retry. Post-amendment re-verification: Contract testCommand exit 0; `worker-verify.sh` (SPINE_IS_WORKER unset) exit 0, typecheck clean + 3667/3667 stub tests. Lockfile still resolves 1.10.0; no product changes needed. `.DONE` recreated.

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Version bump 1.9.1 → 1.10.0 achieved via lockfile only; `devDependencies` range `^1.5.2` already admitted 1.10.0 (dist-tags.latest), peer `*` kept. No `package.json` change. PROMPT completion criteria met: lockfile resolves 1.10.0; contract verified; no new high/critical. | Accepted | Execution Log Steps 1–2 |
| Post-bump audit: 0 high/critical, 2 low (unchanged). Low minimatch GHSA-3924-r96c-gp9w persists because pi-coding-agent 1.10.0 still pins minimatch 11.0.9 (vulnerable range 11.0.6–11.0.9); clears upstream. Non-blocking. | Accepted | Execution Log Step 1 |
| doctor reports PATH pi 1.9.1 (global install) vs devDependency 1.10.0 — advisory PATH mismatch, explicitly OK per PROMPT Step 2. | Accepted | Execution Log Step 2 |
| `SPINE_IS_WORKER=1` worker-session env breaks tests that spawn `spine run`/`batch start` (nested-batch guard, SP-482); unset the vars when running those suites locally. | Accepted | Execution Log Step 3 |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-11 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-12 | Step 0 preflight | Lockfile resolves 1.9.1 (dev). `npm ls` empty: node_modules absent in fresh worktree; lockfile is source of truth. |
| 2026-12-12 | Step 0 audit baseline | 0 high/critical, 2 low (minimatch 11.0.6–11.0.9, GHSA-3924-r96c-gp9w, via pi-coding-agent >=1.8.0). |
| 2026-12-12 | Registry check | 1.10.0 = dist-tags.latest; `^1.5.2` range already allows it — no package.json range change expected. |
| 2026-12-12 | Step 1 bump | `npm install` + `npm update @earendil-works/pi-coding-agent` → lockfile 1.9.1 → 1.10.0. `package.json` untouched (range `^1.5.2`, peer `*` kept). Diff is lockfile-only. |
| 2026-12-12 | Step 1 audit delta | Still 0 high/critical, 2 low — unchanged. Low minimatch advisory persists: 1.10.0 (latest) still depends on minimatch 11.0.9 (advisory range 11.0.6–11.0.9); upstream fix pending. `npm audit fix --force` not used. |
| 2026-12-12 | Step 2 verification | `npm run lint` exit 0; `npm run typecheck` exit 0; Contract testCommand (`npm run lint && npm run typecheck && node bin/spine.mjs --version`) exit 0. |
| 2026-12-12 | Step 2 doctor | `node bin/spine.mjs doctor` exit 0: pi installed (1.9.1, PATH — advisory mismatch OK), pi version supported (>= 0.80.0). |
| 2026-12-12 | Step 3 worker-verify | `./scripts/worker-verify.sh` exit 0: typecheck clean + 3667/3667 stub tests pass. First run showed 2 failures in tests/spine-run.test.mjs — caused by session `SPINE_IS_WORKER=1` env triggering the nested-batch-spawn guard (SP-482) in spawned `spine run`/`batch start`; re-run with `SPINE_IS_WORKER`/`SPINE_WORKER_RUNNER` unset passes. Environment artifact, unrelated to bump. |
| 2026-12-12 | Step 3 delivery | `.DONE` created; docs: Must Update = None; README owned by SP-938/SP-939 (untouched). |
| 2026-12-12 | Retry after contract fix | Engine plan review APPROVE (Step 0); contract amended (Amendment 1). Re-ran Contract testCommand (exit 0) + worker-verify.sh (exit 0, 3667/3667) against amended contract; `.DONE` recreated. |

---

## Blockers

*None*

---

## Notes

Phase 1 drift: `@earendil-works/pi-coding-agent` 1.9.1 → 1.10.0.
