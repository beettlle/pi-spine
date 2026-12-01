# SP-904: dashboard port fallback — Status

**Current Step:** Step 3
**Status:** 🔄 In Progress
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
**Status:** ⬜ Not Started

- [ ] Discoveries logged
- [ ] Create `.DONE`

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-11-30 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-01 | Step 0 preflight | CLI > config > 8109 resolution confirmed; `runSpineDashboard` drops the bound port from the `listenDashboardServer` result (destructures `{ url }` only) so `--port 0` banner prints `:0`; EADDRINUSE rejects into unhandled rejection; Host allowlist already uses `req.socket.localPort` (SP-870) — no server.mjs allowlist change needed |
| 2026-12-01 | Step 1 implemented | `listenDashboardWithFallback` helper in `bin/spine-dashboard.mjs` (reuses server instance for retry; strict wraps EADDRINUSE with remediation hint + `cause`); banner gains `fallbackFromPort` Note line; `runSpineDashboard` passes bound port into banner and returns `exitCode: 1` + clear message on listen failures |
| 2026-12-01 | Step 2 tests + contract | New tests: banner busy→bound note; `listenDashboardWithFallback` ephemeral retry + strict reject (message, code, no residue); `runSpineDashboard` config-port-busy → ephemeral bind with honest banner (Listen == URL, busy note) and `--port <busy>` → exitCode 1 + remediation hint, no banner; `--port 0` banner assertions strengthened (bound port > 0, Listen == URL, no note); server-primitive EADDRINUSE reject test in `tests/dashboard/server.test.mjs`. Contract green: lint ✓, typecheck ✓, 23/23 tests pass. Full `tests/dashboard/` dir: 46/46 ✓. One fix during dev: config portNote is `(dashboard.port in .spine/spine-config.json)`, not `(config)` — test regex updated |

---

## Blockers

*None*

---

## Notes

Release v2.36.0 — Partial #388.
