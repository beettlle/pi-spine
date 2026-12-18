# SP-955: init module split — Status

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

- [ ] GitNexus impact recorded for runInit / cmdInit / PACKAGE_ROOT / TEMPLATE_PATHS
- [ ] Export list and importers recorded

---

### Step 1: Extract modules
**Status:** ⬜ Not Started

- [ ] `src/init/args.mjs` created
- [ ] `src/init/templates.mjs` created
- [ ] `src/init/gitignore.mjs` created
- [ ] `src/init/scaffold.mjs` created
- [ ] `src/init/output.mjs` with pure `formatInitResult` created
- [ ] No `@ts-nocheck`; typecheck green

---

### Step 2: Compat shim
**Status:** ⬜ Not Started

- [ ] `spine-init-constants.mjs` is re-exports only
- [ ] `PACKAGE_ROOT` resolves correctly
- [ ] `tests/init/init-module-split.test.mjs` added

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

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
