# SP-904: dashboard port fallback — Status

**Current Step:** Complete
**Status:** ✅ Complete
**Last Updated:** 2026-12-01
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Port resolution + banner path traced
- [x] Host allowlist confirmed

---

### Step 1: Fallback listen + honest banner
**Status:** ✅ Complete

- [x] Preferred-busy → ephemeral
- [x] Strict `--port N>0`
- [x] Bound port in banner

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Fallback + strict tests
- [x] Contract testCommand

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged
- [x] Create `.DONE`

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| reviewCommand failed (exit 1): stet: rule budget of 1000 tokens dropped 207 rule section(s) from review prompts (e.g. ["critical-rules-quick-reference.mdc: 10.  | advisory — noted, not blocking | contract review step |
| `formatDashboardNotifyMessage` (used by `/spine-dashboard` in `extensions/spine/slash-commands.ts`) prints the preferred port pre-bind; after a fallback the bound port differs. File out of scope; follow-up candidate alongside SP-905 docs wording. | Noted (out of scope) | `extensions/spine/slash-commands.ts:916-925` |
| Config portSource note is verbose but truthful — `(dashboard.port in .spine/spine-config.json)` refers to the preferred port; the busy→bound Note line names the actual bound port. | Test regex matched actual wording | `bin/spine-dashboard.mjs` `formatPortSourceNote` |
| Preferred `port: 0` binds get no busy note (guard `preferredPort > 0`) — a "preferred port 0 busy" line would be nonsensical. | By design | `listenDashboardWithFallback` |
| Default 8109 path and config path share the same non-strict fallback (`strict` only when `portSource === "cli" && port > 0`); covered by `listenDashboardWithFallback` unit tests with arbitrary busy ports + config-port integration test for the full banner. | Covered by tests | `tests/dashboard/cli-startup.test.mjs` |
| PRE-EXISTING failure (not SP-904): `tests/spine-run.test.mjs` — "spine run pending is alias for batch start pending" and "spine run all dry-run matches pending-filtered batch start" fail with exit 1 vs 0; reproduced at base commit `191a24fd` before any SP-904 change. Out of file scope; flag for follow-up. | Pre-existing, unrelated | `tests/spine-run.test.mjs` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-11-30 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-01 | Step 0 preflight | CLI > config > 8109 resolution confirmed; `runSpineDashboard` drops the bound port from the `listenDashboardServer` result (destructures `{ url }` only) so `--port 0` banner prints `:0`; EADDRINUSE rejects into unhandled rejection; Host allowlist already uses `req.socket.localPort` (SP-870) — no server.mjs allowlist change needed |
| 2026-12-01 | Step 1 implemented | `listenDashboardWithFallback` helper in `bin/spine-dashboard.mjs` (reuses server instance for retry; strict wraps EADDRINUSE with remediation hint + `cause`); banner gains `fallbackFromPort` Note line; `runSpineDashboard` passes bound port into banner and returns `exitCode: 1` + clear message on listen failures |
| 2026-12-01 | Step 3 delivery | Discoveries logged (notify-message staleness out-of-scope follow-up; pre-existing spine-run.test.mjs failures reproduced at base `191a24fd`); completion criteria met; `.DONE` created |
| 2026-12-01 | Step 2 tests + contract | New tests: banner busy→bound note; `listenDashboardWithFallback` ephemeral retry + strict reject (message, code, no residue); `runSpineDashboard` config-port-busy → ephemeral bind with honest banner (Listen == URL, busy note) and `--port <busy>` → exitCode 1 + remediation hint, no banner; `--port 0` banner assertions strengthened (bound port > 0, Listen == URL, no note); server-primitive EADDRINUSE reject test in `tests/dashboard/server.test.mjs`. Contract green: lint ✓, typecheck ✓, 23/23 tests pass. Full `tests/dashboard/` dir: 46/46 ✓. One fix during dev: config portNote is `(dashboard.port in .spine/spine-config.json)`, not `(config)` — test regex updated |

---

## Blockers

*None*

---

## Notes

Release v2.36.0 — Partial #388.
