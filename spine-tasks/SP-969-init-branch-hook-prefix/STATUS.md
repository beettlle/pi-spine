# SP-969: init baseBranch, Flutter hook, and TP- prefix — Status

**Current Step:** Complete
**Status:** ✅ All Steps Complete
**Last Updated:** 2026-12-20
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact recorded
- [x] Source of `TP-` legacy prefix recorded

---

### Step 1: Git detection module
**Status:** ✅ Complete

- [x] `detectBaseBranch` exported
- [x] Safe git calls with fallback

---

### Step 2: Wire into init
**Status:** ✅ Complete

- [x] baseBranch detected
- [x] Flutter hook conditional on `pubspec.yaml`
- [x] No greenfield `TP-` prefix; Taskplane paths keep it
- [x] Not-a-git-repo hint

---

### Step 3: Tests
**Status:** ✅ Complete

- [x] detect-git cases
- [x] Init/preset/hook tests updated

---

### Step 4: Testing & Verification
**Status:** ✅ Complete

- [x] Lint and typecheck green
- [x] Contract testCommand exit 0
- [x] Related tests covered or noted

---

### Step 5: Documentation & Delivery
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
| `legacyTaskIdPrefixes: ["TP-"]` comes from BOTH `templates/spine-config.json` (contract section) and `CONTRACT_DEFAULTS` (`src/config/defaults.mjs`). Removing it from greenfield does NOT require changing `CONTRACT_DEFAULTS`: `applyConfigDefaults` fills missing keys only, so init deletes the merged key post-merge for greenfield; runtime fallback stays via `CONTRACT_DEFAULTS`. | Resolved | Step 0 |
| Template key is load-bearing for `spine migrate-from-taskplane`: `bin/spine-migrate-from-taskplane.mjs` writes the raw `mapTaskplaneToSpine` template clone without `applyConfigDefaults`, so removing it from the template would change migrate output. Template left unchanged; strip happens in `buildSpineConfig` for greenfield only (Taskplane tasks-root/preset keep it). `templates/spine-config.json` edit therefore unused. | Resolved | Step 0 |
| GitNexus impact (main repo index; 20 commits behind main, epistemic exact): `buildSpineConfig` and `copyFlutterWorktreeSetupHookTemplate` both risk LOW — sole upstream chain is `runInit` (d1) → `cmdInit` in `src/init/output.mjs` (d2, deny-listed; `runInit` result interface unchanged). | Resolved | Step 0 |
| Step 4 rg sweep: `spine-worktree-setup-flutter\|legacyTaskIdPrefixes\|baseBranch` hits 192 files under `tests/` — dominated by batch fixtures/helpers using `baseBranch` as a config key (unrelated to init defaults). In-contract hits: `tests/spine-init.test.mjs`, `tests/spine-init-preset.test.mjs`; hook/init contract files (`tests/init/worktree-setup-hook-template.test.mjs`, `tests/cli/spine-init-rules.test.mjs`, `tests/config/spine-init-gitignore.test.mjs`, `tests/init/detect-git.test.mjs`) match via init flows. Init-adjacent + pattern-relevant suites explicitly run green in-lane: `tests/init/*`, `tests/migrate/taskplane-config`, `tests/config/{config-defaults-v2,contract-mode,load,env-overrides,worker-context}`, `tests/batch/{worktree-setup-hook,contract-verify}`, `tests/cli/mutating-help`, `tests/doctor/taskplane-coexistence`, `tests/planner/prompt-validation`, `tests/tasks/phase20-fixtures`. Remaining ~160 batch/fixture files noted for post-integrate `release:check` (full suite). | Noted | Step 4 |
| `docs/adoption/flutter-worktree-guide.md` has no "init always copies the hook" claim (hook appears only in the SP-459 history table) — no doc change needed; SP-966 owns onboarding docs. | Resolved | Step 5 |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | Split from SP-962 (branch/hook/prefix half) |
| 2026-12-20 | Step 0 preflight complete | Impact LOW ×2; TP- source = template + CONTRACT_DEFAULTS; no Blocker (no defaults change needed) |
| 2026-12-20 | Step 1 complete | `src/init/detect-git.mjs`: origin/HEAD → current branch → `main`; execFileSync argv arrays, 5s timeout, stderr ignored, no throw |
| 2026-12-20 | Step 2 complete | `buildSpineConfig` sets `baseBranch`; hook copy gated on `pubspec.yaml`; greenfield TP- key deleted post-merge (Taskplane root/preset keeps it); non-git hint appended to `result.hints` |
| 2026-12-20 | Step 3 complete | `tests/init/detect-git.test.mjs` (originHead/current/detached/non-git); fresh-init asserts fallback baseBranch + no TP- key + hint; taskplane paths assert TP- kept; hook copy requires `pubspec.yaml` |
| 2026-12-20 | Step 4 complete | lint exit 0; typecheck exit 0; Contract testCommand exit 0 (38 tests); rg sweep categorized (see Discoveries) |
| 2026-12-20 | Step 5 complete | Graph change analysis: main-index detect_changes affected_count 0, risk low (lane not separately indexed; pre-edit impact LOW ×2); .DONE created |

---

## Blockers

*None*

---

## Notes

- Lane worktree is not a registered GitNexus repo; impact/detect-changes were run against the main repo index (`/Users/cdelgado/Documents/github/pi-spine`, 20 commits behind main, epistemic exact for both target symbols). Pre-edit impact: LOW ×2. detect_changes: affected_count 0, risk low.
- `templates/spine-config.json` was left unchanged deliberately (see Discoveries): the contract `legacyTaskIdPrefixes` key is load-bearing for `spine migrate-from-taskplane` output, so the greenfield strip happens in `buildSpineConfig` instead.
