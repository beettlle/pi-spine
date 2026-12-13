# SP-950: doctor PATH checkout CLI — Status

**Current Step:** Complete
**Status:** ✅ Complete
**Last Updated:** 2026-12-12
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Doctor missing/stale suggestions currently include npm link
- [x] Preflight stale-path suggestion currently includes npm link

---

### Step 1: Prefer the checkout CLI
**Status:** ✅ Complete

- [x] Missing, unstatable, and stale PATH checks suggest node bin/spine.mjs
- [x] Preflight stale-path suggestedCommand matches checkout CLI
- [x] Warning, stale label, and version-mismatch preflight block stay the same
- [x] Tests assert the checkout CLI suggestion

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] npm run lint — exit 0
- [x] npm run typecheck — exit 0
- [x] Scoped test hits recorded
- [x] Contract testCommand — exit 0
- [x] Failures fixed

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Must Update docs modified
- [x] Check If Affected docs reviewed
- [x] Discoveries logged

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Preflight `checkStalePathSpine` fallback (`check.suggestedCommand ?? npm link`) updated to checkout CLI; blocking cases always carry the doctor suggestedCommand so fallback is a safety net | Applied | `src/config/spine-preflight-lib.mjs:234` |
| Missing-path detail reordered to prefer checkout CLI; `npm link` retained as consumer alternative in detail text only (Mission permits) | Applied | `src/doctor/stale-path.mjs:99` |
| `docs/adoption/operator-runbook.md` stale-PATH recovery step quoted old `npm link`-first remediation; reordered to checkout CLI first (advisory file scope, Documentation Requirements "Check If Affected" hit) | Applied, out-of-scope noted | `docs/adoption/operator-runbook.md:2289` |
| GitNexus impact pre-edit: LOW risk, 35 impacted upstream, advisory strings only; detect_changes post-edit: 9 symbols, medium, all within `buildStalePathDoctorCheck`/`checkStalePathSpine` + scoped tests, no control-flow change | Informational | GitNexus |
| Lane worktree has no `.gitnexus/run.cjs`; impact/detect-changes run against main repo index (`/Users/cdelgado/Documents/github/pi-spine`) | Informational | GitNexus |
| Verification: lint exit 0, typecheck exit 0, Contract testCommand exit 0 (31 tests, dot reporter) | Verified | Contract |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-12 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-12 | Step 0 | Confirmed `npm link` suggestions in doctor (3 sites) and preflight fallback |
| 2026-12-12 | Step 1 | Doctor 3 sites + preflight fallback → `node bin/spine.mjs`; tests assert checkout CLI |
| 2026-12-12 | Step 2 | lint/typecheck/Contract exit 0; scoped rg hits = both test files (Contract file list) |
| 2026-12-12 | Step 3 | Runbook aligned; STATUS current; .DONE created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
