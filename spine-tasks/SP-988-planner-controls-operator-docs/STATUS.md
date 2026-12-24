# SP-988: Operator docs for planner controls and external gates — Status

**Current Step:** Step 0
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-24
**Review Level:** 0
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] Read the shipped code paths above; note in STATUS any behavior that differs from this Mission (document the code, not the Mission)

---

### Step 1: Runbook subsection
**Status:** ⬜ Not Started

- [ ] "Planner controls (v2.44.0)" covers all four features with config keys, defaults, an example, and a plan excerpt

---

### Step 2: Pointers
**Status:** ⬜ Not Started

- [ ] `docs/adoption/agent-orchestrated-waves.md` links the new subsection
- [ ] `docs/QUICK-REFERENCE.md` lists the new keys and `spine tasks hold|release|holds`

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `rg -l 'operator-runbook.md|QUICK-REFERENCE.md|agent-orchestrated-waves.md' tests/` — run each hit with `node --test --test-reporter=dot <files>`; exit 0 (none → note "no tests reference these docs")
- [ ] If any new block is a `dependencies.json` example: `node --test --test-reporter=dot tests/arch/docs-dependencies-json-examples.test.mjs` exits 0

---

### Step 4: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
