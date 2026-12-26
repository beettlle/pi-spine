# SP-1001: Honor configured Contract command length at parse call sites — Status

**Current Step:** Not Started
**Status:** 🔵 Ready for Execution
**Last Updated:** 2026-12-26
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] Confirm SP-999 landed: `contract.testCommandMaxLength` exists and `parseContract` accepts options
- [ ] `rg -n 'parseContract\\(' src` and record every caller plus whether that caller has loaded config

---

### Step 1: Pass the configured limit
**Status:** ⬜ Not Started

- [ ] Each config-aware `parseContract` caller listed in the Mission passes the configured limit
- [ ] Config-less callers still use the default 500

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `tests/batch/contract-command-max-length-call-sites.test.mjs`: with a raised limit, a command longer than 500 is accepted by at least contract review parse and preflight validate; default still rejects 501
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
