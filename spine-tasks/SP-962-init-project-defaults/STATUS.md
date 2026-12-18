# SP-962: init project-aware defaults — Status

**Current Step:** Not Started
**Status:** 🔵 Ready for Execution
**Last Updated:** 2026-12-18
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** M

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact recorded for buildSpineConfig / applySpineInitDefaults
- [ ] Empty `testing.*` validation and gate behavior recorded

---

### Step 1: Detection module
**Status:** ⬜ Not Started

- [ ] `detectProject` and `detectBaseBranch` exported
- [ ] Git calls safe with fallback
- [ ] Commands pass `parseEvidenceCommandChain`

---

### Step 2: Wire into init
**Status:** ⬜ Not Started

- [ ] Detected testing commands and baseBranch used
- [ ] Flutter hook only with `pubspec.yaml`
- [ ] No `TP-` prefix for greenfield; kept for Taskplane paths
- [ ] Hints returned in init result

---

### Step 3: Tests
**Status:** ⬜ Not Started

- [ ] Detection tests per ecosystem, branch, non-git
- [ ] Init tests updated for new defaults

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
