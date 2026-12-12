# SP-941: doctor stale rules-manifest detail — Status

**Current Step:** Complete — all steps done
**Status:** ✅ Complete
**Last Updated:** 2026-12-11
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Count-preserving stale case reproduced
- [x] Current count-only detail confirmed

---

### Step 1: Name the drift
**Status:** ✅ Complete

- [x] Stale detail names drifted relPath/field
- [x] Warning code and suggested command unchanged
- [x] Unit test added

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] lint — exit 0
- [x] typecheck — exit 0 (fixed 4 TS errors introduced by drift helper JSDoc types)
- [x] `rg -l` hits recorded — only `tests/doctor/rules-manifest.test.mjs` (this task's doctor test, counts-differ assertion)
- [x] Contract testCommand — exit 0 (7/7 tests)
- [x] Failures fixed — fixture spineClass mismatch and typecheck errors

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
| `docs/adoption/operator-runbook.md` not affected: its only `on disk:` hit (line 2917) is the atomic-write section, not the stale-count sentence | Checked per PROMPT "Check If Affected" | grep of docs/adoption |
| New count-preserving detail format: `stale (first drift: <relPath>: <field>)`; count-changing format keeps counts and appends drift. Field order mirrors `fingerprintRulesManifest` payload (rulesRoot → rules → excluded → warnings) | Implemented | `src/doctor/rules-manifest.mjs` |
| `gitnexus_detect_changes` returned `partial: true` (test file unmapped by index); 0 affected processes; all changed symbols confined to `buildRulesManifestDoctorCheck` detail branch — consistent with LOW upstream impact | Reviewed, no action | Step 1 commit |
| First drift reports the first differing field in payload order — e.g. a rule with both `spineClass` and `alwaysApply` drift names `spineClass` first | Behavior note, covered by tests | `tests/doctor/rules-manifest.test.mjs` |
| Full-suite `scripts/worker-verify.sh` shows 60 failures (3607 pass) — all batch-engine integration tests (startBatch/adoption/detached). Verified pre-existing: `tests/adoption/fixture-batch.test.mjs` and `tests/batch/batch-start-superseded-guard.test.mjs` fail identically at lane base `9d0abb69`. Scoped Contract testCommand exits 0; full suite runs post-integrate `release:check` per PROMPT | Pre-existing, out of scope | worker-verify + base-commit A/B run |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-11 | Task staged | PROMPT.md and STATUS.md created |

---

## Blockers

*None*

---

## Notes

Impact (authoring): `buildRulesManifestDoctorCheck` upstream risk LOW; direct caller `runDoctorChecks`.
