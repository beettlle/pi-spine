# SP-937: bump pi-coding-agent to 1.9.1 — Status

**Current Step:** Step 3 — Documentation & Delivery
**Status:** 🟡 In Execution
**Last Updated:** 2026-12-11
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

### Step 1: Bump to 1.9.1
**Status:** ✅ Complete

- [x] Resolve 1.9.1 in lockfile
- [x] Re-check audit

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] lint
- [x] typecheck
- [x] Contract testCommand
- [x] doctor pi version supported (bundled pi 1.9.1; PATH skew eliminated)

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged
- [x] Create .DONE (after all criteria verified)

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Latest published is 1.10.0; task targets 1.9.1 (PATH pi alignment) | Pinned lockfile to 1.9.1; package.json range kept at ^1.5.2 (1.9.1 satisfies it; no tightening needed for clean install) | `package-lock.json` |
| Audit delta: 2 low minimatch (GHSA-3924-r96c-gp9w) persists under 1.9.1 — advisory range >=1.8.0 covers 1.9.1, which pins minimatch exactly at 11.0.9; 0 high/critical before and after | Accepted residual; `npm audit fix` rejected — its plan downgrades @earendil-works/pi-tui and pi-telemetry 1.9.1 → 1.7.0, reintroducing the peer skew this task eliminates | `package-lock.json` |
| Lockfile re-resolve refreshed transitive deps (patch/minor only, same majors; e.g. googleapis 3.972.x→3.972.x+1, 3.1185.0→3.1188.0) | Accepted; no majors touched (typescript 6.0.3, @types/node ^22, typebox 1.3.34 unchanged) | `package-lock.json` |
| Step 2 verification: lint exit 0; typecheck exit 0; Contract `testCommand` (lint && typecheck && spine --version) exit 0; doctor "✅ pi version supported (>= 0.80.0)" with bundled pi 1.9.1 — PATH skew eliminated, no mismatch | All green | — |
| CONTEXT.md "Check If Affected": SP-937 row already exists (Phase 109, status Staged); PROMPT defers the release note to the release flow | No edit made | `spine-tasks/CONTEXT.md` |
| worker-verify.sh failures = SP-482 env artifact: session SPINE_IS_WORKER=1 leaks into spawned test subprocesses; tests/spine-run.test.mjs hits nested_batch_spawn_blocked | Same tests pass 2/2 with `env -u SPINE_IS_WORKER`; full suite then 3649/3649 pass, 0 fail, exit 0 | — |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-11 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-11 | Step 0 preflight | Resolved 1.8.0 (dev); audit baseline 2 low (minimatch GHSA-3924-r96c-gp9w via pi-coding-agent >=1.8.0), 0 high/critical |
| 2026-12-11 | Step 1 bump | Lockfile resolves 1.9.1 (`npm install --save-dev --save-exact` then restored ^1.5.2 range; package.json byte-identical to HEAD); audit re-run: 2 low unchanged, 0 high/critical |
| 2026-12-11 | Step 2 verify | lint/typecheck/Contract testCommand all exit 0; doctor reports pi version supported (bundled pi 1.9.1) |
| 2026-12-11 | Step 3 verify | Full suite SPINE_WORKER_STUB=1 with SPINE_IS_WORKER unset: 3649/3649 pass, 0 fail, exit 0; .DONE created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
