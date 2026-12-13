# SP-948: runbook quota-risk signal — Status

**Current Step:** 1 (Align the leftover sentence)
**Status:** 🔄 In Progress — Step 1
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
**Status:** ⬜ Not Started

- [ ] Release-cycle subsection names the live doctor advisory
- [ ] One-pin rule remains
- [ ] Advisory is not a preflight failure or pin-change trigger
- [ ] No doctor code changes

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Leftover sentence gone
- [ ] rg -l hits recorded or "no tests reference this doc"
- [ ] Contract testCommand (`true`) — exit 0

---

### Step 3: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Must Update docs modified
- [ ] Check If Affected docs reviewed
- [ ] Discoveries logged

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-12 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-13 | Step 0 preflight | Leftover sentence found (runbook release-cycle subsection); live advisory paragraph confirmed (runbook quota-fallback section + SKILL.md + post-mortem v2.13.0, SP-700 / #251) |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
