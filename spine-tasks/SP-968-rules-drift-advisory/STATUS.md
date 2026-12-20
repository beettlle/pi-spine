# SP-968: rules drift doctor advisory — Status

**Current Step:** Step 1: Advisory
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
**Status:** ⬜ Not Started

- [ ] `buildCursorRulesDriftDoctorChecks` implemented
- [ ] Detail names first drifted rule
- [ ] Registered in run-doctor-checks

---

### Step 2: Tests
**Status:** ⬜ Not Started

- [ ] Identical / edited / missing / no-cursor cases

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Lint and typecheck green
- [ ] Contract testCommand exit 0
- [ ] Related doctor tests covered or noted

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
| SP-957 landed: `PACKAGED_CURSOR_RULES` = 3 entries `{name, templateRelPath, targetRelPath}` (spine-task-authoring.mdc, spine-worker-cursor.mdc, spine-operator-cursor.mdc); packaged dir `templates/cursor-rules/`; target root `CURSOR_RULES_ROOT_REL = .cursor/rules` | Recorded (Step 0) | `src/config/cursor-rules/install.mjs` |
| Agent-template drift check shape: `{label, ok: true, warning?: true, detail, suggestedCommand?}` — always `ok: true` (advisory, never increments issueCount); identical → no `warning`; drift → `warning: true` + `suggestedCommand`; text normalized (CRLF→LF, trimEnd) before compare | Recorded (Step 0) | `src/doctor/agent-template-drift.mjs` |
| pi-spine's own `.cursor/rules/` has all three spine rules, byte-identical to `templates/cursor-rules/` — repo self-check test is viable (mirrors agent-template test's `projectRoot: PACKAGE_ROOT` case) | Recorded (Step 0) | `.cursor/rules/` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | Split from SP-957 (drift advisory half) |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
