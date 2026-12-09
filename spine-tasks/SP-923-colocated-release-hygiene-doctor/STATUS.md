# SP-923: Status

**Current Step:** 3
**Status:** ✅ Complete
**Last Updated:** 2026-12-09
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Read #389 remaining AC and SP-911 docs section (read-only)
- [x] Find how other advisory doctor checks register in `run-doctor-checks.mjs`
- [x] Decide detection: tracked paths + missing root-anchored `export-ignore` (warn, never fail)

---

### Step 1: Doctor advisory
**Status:** ✅ Complete

- [x] Implement `buildColocatedReleaseHygieneDoctorCheck` returning `ok: true` with `warning: true` when tracked spine surfaces lack matching `export-ignore`
- [x] Include `suggestedCommand` or detail with sample `.gitattributes` lines and checklist link
- [x] Register in `run-doctor-checks.mjs`; skip when no colocated spine surfaces are tracked
- [x] Add unit tests for warn / no-warn cases

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Run lint: `npm run lint`
- [x] Run typecheck: `npm run typecheck`
- [x] Run Contract `testCommand` and confirm exit 0
- [x] Fix all failures

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Detection uses `git ls-files` against literal colocated surface paths; no tracked surfaces, external tasks roots, or failed Git queries produce no advisory. Root-anchored directory, no-trailing-slash, and recursive `/**` `export-ignore` forms are accepted; unanchored rules still warn. | Implemented and covered by focused tests | `src/doctor/colocated-release-hygiene.mjs` |
| The existing checklist anchor already contains the required sample rules and npm `files` guidance. The advisory links to it directly; no documentation edit or apply command was needed. | No docs change | `docs/adoption/bootstrap-checklist.md#release-hygiene-for-colocated-installs` |
| GitNexus rated the initial `runDoctorChecks` impact LOW and the Step 1 registration diff MEDIUM (four doctor-resolution flows). The final JSDoc-only diff remained `partial` because the new module was not yet indexed; exact symbol search plus the Contract testCommand resolved the unknown impact. | Non-blocking advisory verified; no high-risk impact | `src/doctor/run-doctor-checks.mjs` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-09 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-09 | Step 0 preflight | Read #389 and SP-911 checklist guidance; selected tracked-surface + root-anchored attribute detection; GitNexus `runDoctorChecks` impact LOW |
| 2026-12-09 | Step 1 doctor advisory | Added and registered the advisory with sample remediation lines and checklist link; 7/7 focused tests passed |
| 2026-12-09 | Step 2 verification | `npm run lint` passed; initial typecheck found one config JSDoc error, fixed it; full Contract `testCommand` then exited 0 |
| 2026-12-09 | Step 3 delivery | Discoveries logged; existing checklist anchor reused without docs changes; completion criteria confirmed and `.DONE` prepared |

---

## Blockers

*None*

---

## Notes

Release v2.39.0.
