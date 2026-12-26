# SP-1000: Document contract.testCommandMaxLength — Status

**Current Step:** Not Started
**Status:** 🔵 Ready for Execution
**Last Updated:** 2026-12-26
**Review Level:** 0
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] Confirm SP-999 and SP-1001 landed; record the shipped default and upper bound in STATUS
- [ ] `rg -n 'testCommandMaxLength|max 500 chars' docs/adoption/operator-runbook.md skills/create-spine-tasks/references/contract-template.md`

---

### Step 1: Runbook and Contract template
**Status:** ⬜ Not Started

- [ ] Runbook documents the key next to the other `contract.*` keys
- [ ] Contract template cites the configured limit instead of a hard 500-character cap

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `rg -l 'operator-runbook.md|contract-template.md' tests/` and run only the hits; if none, record "no tests reference this doc"
- [ ] Run Contract `testCommand` — exit 0

---

### Step 3: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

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
| 2026-12-26 | Task staged | PROMPT.md and STATUS.md created |

---

## Blockers

*None*
