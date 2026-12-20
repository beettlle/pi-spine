# SP-966: onboarding docs refresh — Status

**Current Step:** Complete
**Status:** ✅ Done — .DONE created
**Last Updated:** 2026-12-18
**Review Level:** 0
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Actual CLI flags recorded from `node bin/spine.mjs help`
- [x] Doc follow-ups collected from dependency tasks

---

### Step 1: Bootstrap checklist
**Status:** ✅ Complete

- [x] Init description current; commit step before doctor
- [x] Existing-project subsection (`--repair`, deps repair)
- [x] Rules install note; quick table rows; stale count removed

---

### Step 2: Quick reference + runbook
**Status:** ✅ Complete

- [x] QUICK-REFERENCE lists new commands
- [x] Runbook lists `contract.enforceFileScope`; preflight messages current

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] Doc-referencing tests run (or none noted)
- [x] No "567" in checklist
- [x] SP-960 guard test green (if present)

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged
- [x] `.DONE` created

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| CLI flags (Step 0; `node bin/spine.mjs help` is the only help surface — `spine help <cmd>` prints the same main help): init `--tasks-root PATH`, `--preset NAME` (deprecated), `--dry-run`, `--repair` (add missing scaffold files/config keys, never overwrites), `--force` (overwrite config + agent stubs); deps `all`, `<id> [--json]`, `init` (refuses when present), `repair` (dry run), `repair --write [--json]`; rules `discover`, `install` (copy packaged rules into `.cursor/rules/`, skip existing), `select --task`, `sync` | Recorded — docs will match exactly | bin/spine.mjs help output |
| `spine rules install --force` (overwrites existing rules) is not in the help examples but is real: `installCursorRules({force})` in src/config/cursor-rules/install.mjs skips existing files unless force; doctor's SP-968 drift advisory and init's own next-steps output both suggest `spine rules install` / `spine rules install --force` | Verified in source — safe to document (PROMPT also mandates `[--force]`) | src/config/cursor-rules/install.mjs, src/init/output.mjs |
| Current greenfield init writes: `.spine/spine-config.json` (detected `testing.*` from project markers — npm/cargo validated via parseEvidenceCommandChain, else empty + `spine settings set testing.test "…"` hint; detected top-level `baseBranch`; greenfield drops `contract.legacyTaskIdPrefixes`), `.spine/rules-profile.json`, `.spine/agents/*`, `<tasksRoot>/` + `CONTEXT.md` + empty `dependencies.json` (never overwritten, even by `--force`), `docs/constitution.md`, `.gitignore` entries, Flutter hook copy **only when `pubspec.yaml` exists**, `.spine/rules-manifest.json` when `.cursor/rules/` exists. Then prints numbered next steps ending in: commit scaffold (`git add .spine <tasksRoot> docs/constitution.md .gitignore` → `git commit -m "chore: spine init"`) → doctor → (`.cursor/` present) `spine rules install` → author first task → preflight | Source of truth for checklist step 3 rewrite | src/init/scaffold.mjs, src/init/output.mjs |
| SP-964: on a project without `.spine/spine-config.json`, `--repair` delegates to plain init; on an initialized project it adds missing files/keys and never overwrites; `--tasks-root` is rejected with `--repair` (existing config authoritative); second repair run is a no-op (`upToDate`) | Documented in new "Existing project or upgrade" subsection | src/init/args.mjs, src/init/repair.mjs |
| SP-959 wording (docs must match): missing dependencies.json → ⚠️ warning `dependencies.json missing — planner treats as no dependencies` + `→ spine deps init` (non-blocking); legacy edges / bare map / wrong version / invalid IDs / unknown folders → failing check + `→ spine deps repair`; SP-967 notes runbook line ~233 requires "valid dependencies.json" with no recovery pointer — add one | Applied in Steps 1–2 | src/config/preflight/discovery.mjs |
| `contract.enforceFileScope` (SP-953 partial, #360): enum `warn\|fail`, default unset = off. Inspects **added** lane paths (git status A) vs declared `## File Scope`; `warn` records extras without failing, `fail` fails the contract; fail-closed when inspection is unknown (SP-951/#361). Editable via `spine settings set contract.enforceFileScope warn\|fail`; invalid values rejected at config load | Documented in runbook contract table | src/config/contract.mjs, src/batch/contract-file-scope.mjs, src/config/settings-fields.mjs |
| Doc follow-ups collected: SP-957 (checklist Cursor note should mention `spine rules install`; packaged rules = 3 spine-*.mdc files), SP-958 (init scaffolds empty v1 dependencies.json), SP-962 (testing detection + hints), SP-963 (init prints commit-the-scaffold next steps), SP-964 (`--repair` semantics; QUICK-REFERENCE untouched for SP-966), SP-967 (QUICK-REFERENCE already lists deps init/repair — dedupe, don't duplicate), SP-968 (doctor rules-drift advisory suggests `spine rules install --force`), SP-969 (detected baseBranch, conditional Flutter hook; flutter-worktree-guide has no stale "init always copies hook" claim), SP-956/959/963 (deps-file repair semantics) | Collected | Dependency task STATUS.md files |
| No old preflight dependency message quotes found in the runbook (grep "spine deps\|planner treats\|edges format\|bare task map" — only planner matrix prose hits); the QUICK-REFERENCE preflight "Dependencies" check row still describes the old always-fail behavior and will be updated to SP-959 warning wording | Applied in Step 2 | docs/QUICK-REFERENCE.md line 85 |
| README quick start ("Check If Affected"): step 1 is `spine init && spine doctor` — abbreviated, omits the commit-after-init step but does not contradict the checklist (commit is required before preflight, which README step 2 introduces). Link to bootstrap-checklist intact. Outside File Scope — **not edited**; flagged for a future README task | Noted, no action | README.md lines 34–48 |
| All documented flags verified against `node bin/spine.mjs help` (the only help surface) plus source where the help omits them (`rules install --force` ← installCursorRules; repair semantics ← src/init/{args,repair}.mjs). Nothing documented that the CLI does not support — "Do NOT" constraint satisfied | Verified | bin/spine.mjs, src/init/, src/config/cursor-rules/install.mjs |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-20 | Step 0 complete | CLI flags + init output verified against source; doc follow-ups from SP-956/957/958/959/962/963/964/967/968/969 collected into Discoveries |
| 2026-12-20 | Step 1 complete | bootstrap-checklist.md: step 3 rewritten (detected testing.*/baseBranch, dependencies.json, conditional Flutter hook), new step 4 "Commit the scaffold", steps renumbered 5–8, new "Existing project or upgrade" subsection (--repair, deps init/repair), packaged-rules `spine rules install` note, quick-reference rows added, "567" removed |
| 2026-12-20 | Step 2 complete | QUICK-REFERENCE: `spine init --repair` added to Setup, new "Cursor Rules" subsection (discover/install/--force/select/sync — the file had no rules commands before), Setup category row + preflight Dependencies row updated to SP-959 warning wording; SP-967's deps init/repair entries kept verbatim (no dedupe needed). Runbook: `contract.enforceFileScope` row + opt-in/fail-closed prose in §2.3, "Tasks + deps" check row updated, new "Dependencies-file recovery (SP-959/SP-967, #442)" paragraph closing the SP-967 recovery-pointer gap |
| 2026-12-20 | Step 3 complete | Verification evidence: `rg -l 'bootstrap-checklist\|QUICK-REFERENCE\|operator-runbook' tests/` → 5 hits; 3 executable test files (`tests/spine-init.test.mjs`, `tests/doctor/colocated-release-hygiene.test.mjs`, `tests/batch/adoption-doc-merge.test.mjs`) ran together with `node --test --test-reporter=dot` → **exit 0**; the other 2 hits (`tests/fixtures/scenarios/registry.json`, `tests/fixtures/adoption-repo/README.md`) are fixtures, not tests. SP-960 guard test `tests/arch/docs-dependencies-json-examples.test.mjs` → **exit 0**. `rg -n '567' docs/adoption/bootstrap-checklist.md` → no matches (exit 1) |
| 2026-12-20 | Step 4 complete | Contract `testCommand` (`true`) run in foreground → exit 0. Discoveries logged; `.DONE` created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
