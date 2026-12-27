# SP-997: bump pi-coding-agent to 1.12.0 — Status

**Current Step:** Complete
**Status:** ✅ Complete — .DONE created
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Record current resolved version (`npm ls @earendil-works/pi-coding-agent`) and `npm audit` summary (expect 0 high/critical)
- [x] Skim the pi-coding-agent 1.11.0 and 1.12.0 changelogs (in `node_modules` after install, or the package README) for breaking changes to APIs this repo imports; record findings in STATUS

---

### Step 1: Bump to 1.12.0
**Status:** ✅ Complete

- [x] Update install so the lockfile resolves `@earendil-works/pi-coding-agent@1.12.0`
- [x] Adjust `package.json` ranges only if needed for a clean install (keep peer `*`)
- [x] Re-run `npm audit`; note the advisory delta in STATUS.md

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Run Contract `testCommand` — exit 0
- [x] `node bin/spine.mjs doctor` still reports a supported pi version (advisory PATH mismatch OK)

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md (before/after versions + audit)
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Bump 1.10.0 → 1.12.0 achieved via `npm install` + `npm update @earendil-works/pi-coding-agent`; lockfile-only diff. `devDependencies` range `^1.5.2` already admitted 1.12.0, peer `*` kept — `package.json` untouched. | Accepted | Execution Log Step 1 |
| Audit delta: baseline 3 vulns (1 low, 2 moderate; 0 high/critical) → **0 vulnerabilities** post-bump. Cleared: minimatch GHSA-3924-r96c-gp9w (low; now 11.0.13) and semver GHSA-rfgr-cjwv-66j6 (moderate ReDoS; now 7.8.6), both via pi-coding-agent — matches PROMPT amendment. | Accepted | Execution Log Step 1 |
| Changelog skim 1.11.0/1.12.0: no breaking changes to APIs this repo imports (`createAgentSession`/`subscribe` in `src/batch/agent-session-worker.mjs`; `defineTool`, types `ExtensionAPI`/`ExtensionCommandContext`/`AgentToolResult` in `extensions/spine/**`; `dist/cli.js` path in `src/doctor/pi-cli-resolution.mjs`). 1.11.0 removed internal `normalizeUnicodeSpaces` option (repo does not use it) and changed extension-path Unicode-space handling (not applicable). 1.12.0 changelog confirms semver 7.8.6 ReDoS fix. No source adaptation needed. | Accepted | Execution Log Step 0 |
| Fresh worktree had no `node_modules`; preflight version baseline taken from lockfile (resolves 1.10.0), same pattern as SP-943. Post-install `npm ls` resolves 1.12.0. | Accepted | Execution Log Step 0 |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-26 | Packet retargeted from 1.11.0 to 1.12.0 at operator request | Not started |
| 2026-12-27 | Step 0 preflight | Lockfile resolves 1.10.0 (`npm ls` empty — node_modules absent in fresh worktree). Audit baseline: 3 vulns (1 low, 2 moderate), **0 high/critical** ✓. Registry: 1.12.0 = dist-tags.latest. |
| 2026-12-27 | Step 0 changelog skim | 1.11.0 (2026-12-21) and 1.12.0 (2026-12-25) contain no breaking changes to imported APIs. Only Breaking Changes entry in shipped changelog belongs to 1.10.0 (codemode `reachesTools`, already in effect). |
| 2026-12-27 | Step 1 bump | `npm install` + `npm update @earendil-works/pi-coding-agent` → lockfile 1.10.0 → 1.12.0. `package.json` untouched (dev `^1.5.2`, peer `*`). minimatch hoisted to 11.0.13, semver 7.8.6. |
| 2026-12-27 | Step 1 audit delta | `npm audit`: **0 vulnerabilities** (was 1 low + 2 moderate). Both advisories cleared by 1.12.0's dep updates. `npm audit fix --force` not used. |
| 2026-12-27 | Step 2 verification | Contract testCommand exit 0: eslint clean (0 warnings), tsc clean (both tsconfigs), `node bin/spine.mjs --version` → pi 1.12.0, node --test 34/34 pass (slash-commands-handlers, spine-orchestrate-slash, slash-commands). |
| 2026-12-27 | Step 2 doctor | `node bin/spine.mjs doctor` exit 0: **pi installed (1.12.0)**, supported. Advisory PATH mismatch (PATH pi vs search-resolved cli.js) — explicitly OK per PROMPT. batch --attached orphan warning is worker-session env noise (exit 0). |
| 2026-12-27 | Step 3 delivery | Discoveries logged; `.DONE` created. Docs: Must Update = None; CONTEXT release note written at publish. |

## Blockers

*None*
