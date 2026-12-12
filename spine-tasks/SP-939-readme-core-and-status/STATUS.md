# SP-939: README core ideas, tables, status, and license — Status

**Current Step:** Complete
**Status:** ✅ Complete
**Last Updated:** 2026-12-12
**Review Level:** 0
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] SP-938 first-screen content present
- [x] Stale remainder sections located

---

### Step 1: Remainder rewrite
**Status:** ✅ Complete

- [x] Core ideas in plain language
- [x] Short command tables + quick-reference link
- [x] Honest limits after the explanation
- [x] Short Taskplane migration
- [x] Audience documentation map
- [x] Current status; no v1.1.0
- [x] MIT license link; no "MIT (intended)"
- [x] Best-of-N note or dropped
- [x] No invented metrics

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] No `v1.1.0` / `MIT (intended)`
- [x] README relative links resolve
- [x] Scoped README tests or "no tests assert product README content"
- [x] Contract `testCommand` exit 0 (Node check: no `v1.1.0` / `MIT (intended)` in README.md)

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
| Old README's honest-limits framing ("no autonomous monitor agent") is outdated: supervisor is now an opt-in read-only monitor (`agents.supervisor.enabled`, default `false`) that journals events but never approves gates, integrates, or retries (PRD FR-SHIP-11; operator-runbook §Supervisor opt-in) | Limits table written to current behavior | README.md §Honest limits |
| No tests assert product README content — all `README.md` hits in `tests/` are fixtures, file-scope pattern tests, or temp-project setup | Step 2 checkbox resolved with recorded phrase | tests/ (verified 2026-12-12) |
| `docs/INDEX.md`, `docs/README.md` (SP-940 scope) and `docs/adoption/why-pi-spine.md` not touched — no README link targets are wrong | Per PROMPT Do NOT | — |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-11 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-12 | Operator amendment | After SP-938 landed, `testCommand` now fails while stale status/license text remains so Level 0 cannot pass on a pre-landed README |
| 2026-12-12 | Step 1 complete | Remainder rewritten: core-ideas list, honest-limits table, audience doc map, badge-based status, MIT license link (commit 12c944cf) |
| 2026-12-12 | Step 2 complete | No stale text, 11/11 relative links resolve, no tests assert product README content, contract exit 0 (commit 167598db) |
| 2026-12-12 | Step 3 complete | Discoveries logged, `.DONE` created |

---

## Blockers

*None*

---

## Notes

Parent split: SP-938 owns the first screen. This task owns the remainder of the same `README.md`.
