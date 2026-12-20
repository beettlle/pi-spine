# SP-968: rules drift doctor advisory — Status

**Current Step:** Complete
**Status:** 🟡 In Progress
**Last Updated:** 2026-12-20
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] SP-957 landed; `PACKAGED_CURSOR_RULES` shape recorded
- [x] Agent-template drift check shape recorded

---

### Step 1: Advisory
**Status:** ✅ Complete

- [x] `buildCursorRulesDriftDoctorChecks` implemented
- [x] Detail names first drifted rule
- [x] Registered in run-doctor-checks

---

### Step 2: Tests
**Status:** ✅ Complete

- [x] Identical / edited / missing / no-cursor cases

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] Lint and typecheck green
- [x] Contract testCommand exit 0
- [x] Related doctor tests covered or noted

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
| SP-957 landed: `PACKAGED_CURSOR_RULES` = 3 entries `{name, templateRelPath, targetRelPath}` (spine-task-authoring.mdc, spine-worker-cursor.mdc, spine-operator-cursor.mdc); packaged dir `templates/cursor-rules/`; target root `CURSOR_RULES_ROOT_REL = .cursor/rules` | Recorded (Step 0) | `src/config/cursor-rules/install.mjs` |
| Agent-template drift check shape: `{label, ok: true, warning?: true, detail, suggestedCommand?}` — always `ok: true` (advisory, never increments issueCount); identical → no `warning`; drift → `warning: true` + `suggestedCommand`; text normalized (CRLF→LF, trimEnd) before compare | Recorded (Step 0) | `src/doctor/agent-template-drift.mjs` |
| pi-spine's own `.cursor/rules/` has all three spine rules, byte-identical to `templates/cursor-rules/` — repo self-check test is viable (mirrors agent-template test's `projectRoot: PACKAGE_ROOT` case) | Recorded (Step 0) | `.cursor/rules/` |
| Advisory is per-rule: identical → ok check naming the rule; differing → `ok: true, warning: true` + `suggestedCommand: "spine rules install --force"` with detail naming the drifted file and its packaged path; absent rule → no check; nothing installed → zero checks. CRLF/trimEnd normalization prevents checkout line-ending false positives | Implemented (Step 1) | `src/doctor/cursor-rules-drift.mjs` |
| Step 3 `rg -l 'run-doctor-checks\|buildAgentTemplateDriftDoctorCheck' tests/`: 6 hits — `tests/doctor/agent-template-drift.test.mjs` is in the Contract command; the other 5 (doctor-attached-orphan-warn, list-models-timeout, pi-extension-hooks, duplicate-install, stale-worktrees) exercise `runDoctorChecks` and were run locally green (59 tests, exit 0); noted for post-integrate `release:check` | Verified green (Step 3) | `tests/` |
| `docs/design/cursor-rules-discovery.md`: no must-update docs for SP-968; onboarding doc mention of the advisory is owned by SP-966 per Documentation Requirements — nothing needed from this task | Deferred to SP-966 (Step 4) | `docs/design/cursor-rules-discovery.md` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | Split from SP-957 (drift advisory half) |
| 2026-12-20 | Steps 0–4 executed | lint ✅ · typecheck ✅ · Contract testCommand exit 0 ✅ · `.DONE` |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
