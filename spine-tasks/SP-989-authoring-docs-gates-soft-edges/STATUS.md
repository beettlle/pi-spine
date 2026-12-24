# SP-989: Authoring docs for `Blocked Until Closed` and soft edges — Status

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

- [ ] Read the shipped code paths above; note in STATUS any behavior that differs from this Mission (document the code)

---

### Step 1: Skill and template
**Status:** ⬜ Not Started

- [ ] SKILL.md documents `prefer` and `**Blocked Until Closed:**` in the sections named above
- [ ] prompt-template.md shows the optional header line

---

### Step 2: Rule files
**Status:** ⬜ Not Started

- [ ] Both `spine-task-authoring.mdc` copies gain the same additions; `cmp templates/cursor-rules/spine-task-authoring.mdc .cursor/rules/spine-task-authoring.mdc` exits 0

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `rg -l 'create-spine-tasks/SKILL.md|prompt-template.md|spine-task-authoring.mdc' tests/` — run each hit with `node --test --test-reporter=dot <files>`; exit 0
- [ ] `node --test --test-reporter=dot tests/arch/docs-dependencies-json-examples.test.mjs` exits 0 (new `prefer` examples must pass the guard)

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
