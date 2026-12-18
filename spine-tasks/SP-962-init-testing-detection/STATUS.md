# SP-962: init testing-command detection — Status

**Current Step:** Not Started
**Status:** 🔵 Ready for Execution
**Last Updated:** 2026-12-18
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] GitNexus impact recorded for buildSpineConfig / applySpineInitDefaults
- [ ] Empty `testing.*` validation and gate behavior recorded

---

### Step 1: Detection module
**Status:** ⬜ Not Started

- [ ] `detectProject` exported
- [ ] Marker-file reads only; parse errors fall back with hint
- [ ] Commands pass `parseEvidenceCommandChain`

---

### Step 2: Wire into init
**Status:** ⬜ Not Started

- [ ] Detected testing commands used; compat constants kept
- [ ] `result.hints` exposed
- [ ] Init tests updated; detection tests per ecosystem

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Lint and typecheck green
- [ ] Contract testCommand exit 0
- [ ] Related tests covered or noted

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

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-18 | Split | Narrowed to testing detection; branch/hook/prefix moved to SP-969 |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
