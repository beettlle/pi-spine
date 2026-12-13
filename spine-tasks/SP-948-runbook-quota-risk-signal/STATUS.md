# SP-948: runbook quota-risk signal — Status

**Current Step:** Complete
**Status:** ✅ Complete — all steps done
**Last Updated:** 2026-12-13
**Review Level:** 0
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Leftover unimplemented quota-risk sentence found — `docs/adoption/operator-runbook.md` release-cycle subsection ("Release cycles: scope approval, one pin, push after land loop"): "**Out of scope (deferred):** a `spine doctor`/preflight quota-risk escalate signal (#248 optional AC) is intentionally not implemented this release; the one-pin policy above is the policy-level mitigation until then."
- [x] Later live-warning paragraph confirmed — runbook quota-fallback section: "`spine doctor` includes the fallback profile's worker in its quota-risk targets and warns (advisory — never fails preflight) when the fallback worker resolves to the **same pool** as the active worker". Corroborated by `skills/spine-release-operator/SKILL.md` ("advisory only — never fails preflight") and `docs/release/post-mortem-v2.13.0.md` (SP-700 shipped the warning, closed #251, commit `a33fceba`).

---

### Step 1: Align the leftover sentence
**Status:** ✅ Complete

- [x] Release-cycle subsection names the live doctor advisory — replaced the "intentionally not implemented this release" sentence with a "Quota-risk advisory (shipped)" paragraph citing #251 / SP-700 and the `ok: true, warning: true` surfaces (escalate/hard pins on quota-constrained pools without headroom evidence; launch-storm/quota-abort run-metric patterns)
- [x] One-pin rule remains — #248 one-pin bullet above untouched; new paragraph states the one-pin rule remains the governing policy
- [x] Advisory is not a preflight failure or pin-change trigger — paragraph says "advisory only — it never fails preflight and is not a reason to change pins mid-release"
- [x] No doctor code changes — docs-only edit; `src/**` and `bin/**` untouched (deny-list respected)

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Leftover sentence gone — `rg -n 'not implemented this release' docs/adoption/operator-runbook.md` returned no matches (exit 1)
- [x] rg -l hits recorded — `rg -l 'quota-risk|quota risk' tests/` hits `tests/doctor/quota-risk.test.mjs`, `tests/batch/worker-quota-classification.test.mjs`, `tests/batch/run-metrics.test.mjs`, `tests/arch/ts-nocheck-guard.test.mjs`; none references `operator-runbook` (rg for 'operator-runbook' in those files: no matches) → **no tests reference this doc**
- [x] Contract testCommand (`true`) — exit 0, run in foreground

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Must Update docs modified — `docs/adoption/operator-runbook.md` (Step 1)
- [x] Check If Affected docs reviewed — `docs/QUICK-REFERENCE.md`: doctor/quota mentions are generic; nothing says the quota-risk signal is unimplemented → not affected, no edit. `skills/spine-release-operator/SKILL.md`: read only (deny-listed); line 76 already documents the live advisory — see Discoveries for the line-300 stale sentence
- [x] Discoveries logged — see Discoveries table and Blockers

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| `skills/spine-release-operator/SKILL.md` line 300 still says "A doctor/preflight quota-risk escalate signal is intentionally **out of scope** for this release — deferred to a later release" — same leftover pattern as the runbook sentence fixed here; line 76 of the same file correctly documents the live advisory | Out of scope — deny-listed (`fileScopeMustNotChange`), not edited; flagged for a follow-up docs task | `skills/spine-release-operator/SKILL.md:300` |
| `docs/QUICK-REFERENCE.md` makes no unimplemented-signal claim (doctor references are generic; quota section covers `spine metrics quota` snapshots) | No action needed | `docs/QUICK-REFERENCE.md` |
| Runbook quota-fallback section (line ~2154) already documents the doctor quota-risk warning as "advisory — never fails preflight"; new release-cycle paragraph was worded to match it and SKILL.md line 76 | Consistency confirmed | `docs/adoption/operator-runbook.md` |
---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-12 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-13 | Step 0 preflight | Leftover sentence found (runbook release-cycle subsection); live advisory paragraph confirmed (runbook quota-fallback section + SKILL.md + post-mortem v2.13.0, SP-700 / #251) |
| 2026-12-13 | Step 1 runbook edit | `docs/adoption/operator-runbook.md` release-cycle subsection now documents the shipped #251 doctor quota-risk advisory; one-pin rule and advisory-only framing kept |
| 2026-12-13 | Step 2 verification | Leftover rg check: no matches; tests/ quota-risk hits (4 files) none assert runbook text → "no tests reference this doc"; contract `true` exit 0 |
| 2026-12-13 | Step 3 delivery | Check-If-Affected reviewed (QUICK-REFERENCE not affected; SKILL.md line-300 stale sentence logged as deny-listed discovery/blocker); `.DONE` created |

---

## Blockers

None blocking this task. Follow-up flagged: stale "out of scope for this release" quota-risk sentence in `skills/spine-release-operator/SKILL.md:300` (deny-listed for SP-948; needs its own docs task).

---

## Notes

*Reserved for execution notes*
