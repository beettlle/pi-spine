# SP-962: init testing-command detection — Status

**Current Step:** 4
**Status:** 🟡 In Progress
**Last Updated:** 2026-12-18
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact recorded for buildSpineConfig / applySpineInitDefaults
- [x] Empty `testing.*` validation and gate behavior recorded

---

### Step 1: Detection module
**Status:** ✅ Complete

- [x] `detectProject` exported
- [x] Marker-file reads only; parse errors fall back with hint
- [x] Commands pass `parseEvidenceCommandChain`

---

### Step 2: Wire into init
**Status:** ✅ Complete

- [x] Detected testing commands used; compat constants kept
- [x] `result.hints` exposed
- [x] Init tests updated; detection tests per ecosystem

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] Lint and typecheck green
- [x] Contract testCommand exit 0
- [x] Related tests covered or noted

---

### Step 4: Documentation & Delivery
**Status:** 🟡 In Progress

- [x] Discoveries logged
- [ ] `.DONE` created

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Step 0 impact (GitNexus, repo main index): `buildSpineConfig` upstream LOW — callers `runInit` → `cmdInit` (src/init/output.mjs, SP-963-owned, untouched). `applySpineInitDefaults` upstream LOW — callers `applyTaskplaneCompatPreset` (deprecated alias, no src callers) + `buildSpineConfig`. `migrate-from-taskplane` does NOT flow through them. | Recorded | GitNexus impact output, session log |
| Empty `testing.*` values are VALID: `validateSpineConfig` (src/config/spine-config-load.mjs) only requires the `testing` top-level key to exist (REQUIRED_TOP_LEVEL), no value checks; `collectExtendedEvidenceBundle` (src/batch/gate-evidence-collect.mjs) skips falsy commands (`if (collectTest && testing.test)`), and `runEvidenceCommand` returns `{ok:false, skipped:true}` for empty. Doctor warns (buildTestingEvidenceDoctorChecks) but does not fail. → Empty + hint is safe to write. | Recorded | src/config/spine-config-load.mjs, src/batch/gate-evidence-collect.mjs, src/batch/evidence-command.mjs |
| Evidence allowlist conflict: Mission lists flutter/go/swift/pytest commands, but `ALLOWED_EVIDENCE_EXECUTABLES` (deny-listed src/batch/evidence-command.mjs) contains only npm/node/pnpm/yarn/npx/cargo/task/python3. Writing `flutter test` etc. would make every integrate gate fail with `[rejected] evidence executable not allowed` — the exact failure mode #445 wants removed. Resolution: detection produces per-ecosystem candidates and validates each through `parseEvidenceCommandChain`; only passing commands are emitted (npm/cargo today); failing candidates become empty + `spine settings set testing.test "<cmd>"` hint. Satisfies "Every detected command must pass parseEvidenceCommandChain" and the Completion Criteria "or leaves them empty with a hint". Extending the allowlist is the follow-up that auto-enables flutter/go/swift/pytest emission with no detection changes. | Recorded | src/batch/evidence-command.mjs (untouched), src/init/detect-project.mjs |
| Template `testing` also carries `review: ""` — detection only overwrites build/test/testWithCoverage, `review` preserved. | Recorded | templates/spine-config.json (deny-listed, untouched) |
| `tests/config/spine-config-testing.test.mjs` (outside File Scope; advisory mode) runs `runInit` in an empty temp dir and asserts fixed npm commands — updated to new behavior alongside the in-scope init tests. `tests/init/init-module-split.test.mjs` asserts scaffold.mjs exports incl. `SPINE_INIT_*` — exports kept, test unaffected. Both named for post-integrate `release:check`. | Accepted (advisory scope) | tests/config/spine-config-testing.test.mjs |
| Step 3 rg hits: `tests/init/init-module-split.test.mjs` and `tests/config/spine-config-testing.test.mjs` — neither is in the Contract command; both were run directly in-session and pass (15 tests, exit 0). Noted for post-integrate `release:check`. | Recorded | session log |
| Step 3 verification evidence: `npm run lint` clean (—max-warnings 0), `npm run typecheck` clean (both tsconfigs), Contract `testCommand` exit 0 (34 dot-reporter tests). | Recorded | session log |
| detect-changes (post-edit, worktree index 1.6.12/48.5k nodes) reports **risk: high** — 11 CmdInit/BuildSpineConfig/RunInit execution flows touch the 4 changed scaffold functions. Pre-edit upstream impact was LOW with exact epistemic (caller set: runInit → cmdInit; applyTaskplaneCompatPreset). HIGH is flow-count-driven; mitigations: behavior confined to `testing.*` values + additive optional `hints` result field; no deny-listed files touched; contract suite + both adjacent suites green. Warning recorded, not waived. | Recorded (HIGH-risk warning surfaced) | src/init/scaffold.mjs |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-18 | Split | Narrowed to testing detection; branch/hook/prefix moved to SP-969 |
| 2026-12-20 | Step 0 | Impact + empty-testing validation recorded; allowlist conflict resolved (see Discoveries) |
| 2026-12-20 | Steps 1-2 | detect-project.mjs written; scaffold wired; detection suite + init tests updated |
| 2026-12-20 | Step 3 | lint + typecheck green; Contract testCommand exit 0; rg hits verified green in-session |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
