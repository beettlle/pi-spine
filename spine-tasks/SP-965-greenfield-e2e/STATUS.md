# SP-965: greenfield onboarding E2E test — Status

**Current Step:** Step 3
**Status:** 🟡 In Progress
**Last Updated:** 2026-12-20
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Preflight check functions and ids recorded; pi/network checks excluded
- [x] SP-958, SP-959, SP-962, SP-969 landed (all four have `.DONE`; STATUS checklist was missing SP-969 — corrected)

---

### Step 1: Fixture packet
**Status:** ✅ Complete

- [x] `SP-001-hello/PROMPT.md` passes `validatePrompt`

---

### Step 2: E2E test
**Status:** ✅ Complete

- [x] Temp repo helper (init, packet, deps, commit)
- [x] Six checks pass for npm and Flutter repos
- [x] Negative git-clean case
- [x] Teardown via `destroyGitRepo`

---

### Step 3: Testing & Verification
**Status:** 🟡 In Progress

- [ ] Lint green
- [ ] Contract testCommand exit 0 three times

---

### Step 4: Documentation & Delivery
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
| Check ids confirmed: `tasks-root`/`dependencies-json`/`tasks-validate` (src/config/preflight/discovery.mjs), `git-clean` (preflight/git-batch.mjs), `worktree-setup-hook` (preflight/discovery.mjs) — all local-only (fs+git). No dedicated `config` check function exists; asserted via `loadSpineConfig` + `validateSpineConfig`. | Recorded | Step 0 |
| Excluded checks (need pi/environment, not among the six): `checkDoctor` (probes `pi` binary + model provider), `checkStalePathSpine` (PATH binary), `checkPiSpineRoot`, batch/reconciliation/plan checks. | Recorded | Step 0 |
| `flutter` is not in `ALLOWED_EVIDENCE_EXECUTABLES` (src/batch/evidence-command.mjs), so SP-962's shipped detection degrades flutter `testing.*` to `""` + `spine settings set` hints — PROMPT's "Flutter repo got flutter commands" is asserted as the shipped contract (empty commands + detection hints), matching SP-962's own test. Extending the allowlist is SP-962's recorded follow-up; not patched here per Do NOT. | Recorded | tests/init/greenfield-e2e.test.mjs |
| SP-958/959/962/969 all have `.DONE`. Init writes `dependencies.json` `{version:1,tasks:{}}` (SP-958); Flutter hook copied only when `pubspec.yaml` exists, as `scripts/spine-worktree-setup-flutter.sh`, without setting `config.worktreeSetupHook` (stays `""`); npm detection needs package.json scripts `typecheck`/`test` → `npm run typecheck`/`npm test`. | Recorded | Step 0 |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
