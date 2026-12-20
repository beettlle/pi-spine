# SP-969: init baseBranch, Flutter hook, and TP- prefix — Status

**Current Step:** Step 3 — Tests
**Status:** 🟡 In Progress (Step 3)
**Last Updated:** 2026-12-18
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
**Status:** ⬜ Not Started

- [ ] detect-git cases
- [ ] Init/preset/hook tests updated

---

### Step 4: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Lint and typecheck green
- [ ] Contract testCommand exit 0
- [ ] Related tests covered or noted

---

### Step 5: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged
- [ ] `.DONE` created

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

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | Split from SP-962 (branch/hook/prefix half) |
| 2026-12-20 | Step 0 preflight complete | Impact LOW ×2; TP- source = template + CONTRACT_DEFAULTS; no Blocker (no defaults change needed) |
| 2026-12-20 | Step 1 complete | `src/init/detect-git.mjs`: origin/HEAD → current branch → `main`; execFileSync argv arrays, 5s timeout, stderr ignored, no throw |
| 2026-12-20 | Step 2 complete | `buildSpineConfig` sets `baseBranch`; hook copy gated on `pubspec.yaml`; greenfield TP- key deleted post-merge (Taskplane root/preset keeps it); non-git hint appended to `result.hints` |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
