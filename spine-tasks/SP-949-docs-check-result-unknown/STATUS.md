# SP-949: docs CheckResult unknown — Status

**Current Step:** Done
**Status:** ✅ Complete
**Last Updated:** 2026-12-13
**Review Level:** 0
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] SP-951 and SP-952 DONE confirmed
- [x] Landed journal names and diagnose headline read

---

### Step 1: Document fail-closed unknown
**Status:** ✅ Complete
- [x] Contract change-list unknown documented
- [x] Reconcile unknown vs definitive no documented
- [x] gate.check_unknown note still accurate
- [x] QUICK-REFERENCE pointer added if needed

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Runbook contains unknown operator language
- [x] rg -l hits recorded or "no tests reference this doc"
- [x] Contract testCommand (`true`) — exit 0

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
| Landed journal names taken verbatim from SP-951/SP-952 STATUS: `check.unknown` payloads `{ check: "contract.change_list", site, error }` (sites `uncommitted`/`committed`, timeout copy "timed out after 30s") and `{ check: "reconcile.git_probe", site, error }`; diagnose headline `git_unavailable` (`reconcile-diagnosis.mjs`, #310 ordering ahead of limbo/`needs_integrate`) | documented | runbook §2.3 + §3 diagnosis section |
| Pre-SP-951 runbook §2.3 said a failed/timed-out diff made `fileScopeMustNotChange` "fail" — rewritten to landed tri-state: probe is `unknown` (neither pass nor fail), only explicit `pass` counts, check still fails closed | corrected | `docs/adoption/operator-runbook.md` (Fail-closed contract checks) |
| SP-930 `gate.check_unknown` evidence note (§5 "Unknown required evidence") reviewed and left intact — still accurate; new §2.3 paragraph cross-links it via anchor `#unknown-required-evidence-361--sp-930` | kept | runbook §5 |
| QUICK-REFERENCE: one-line pointer added under diagnosis taxonomy (unknown = `check.unknown` / `git_unavailable`, link to runbook §2.3/§3/§5) + one comment in Gate Management (unknown blocks auto-approve, not human approval) | delivered | `docs/QUICK-REFERENCE.md` |
| `docs/PRD.md` checked for stale "unknown coerces to pass" claims — none (only a `Record<string, unknown>` type mention); no change needed | verified | `docs/PRD.md` |
| Test hits for `rg -l 'operator-runbook\.md\|QUICK-REFERENCE\.md' tests/`: `tests/batch/adoption-doc-merge.test.mjs` (uses runbook path as merge fixture, no unknown-language assertions — run green 3/3) and `tests/fixtures/scenarios/registry.json` (fixture path list). No tests assert this doc's unknown/check.unknown content | recorded | tests/ |
| Docs-only change: GitNexus impact not required (docs exempt); `detect_changes --scope all`: 3 changed files (both docs + this STATUS), risk low, 0 affected processes | noted | — |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-12 | Task staged | PROMPT.md and STATUS.md created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
