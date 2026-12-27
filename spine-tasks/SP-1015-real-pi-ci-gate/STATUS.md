# SP-1015: Real-Pi workflow runs or skips explicitly — Status

**Current Step:** Not Started
**Status:** ⬜ Not Started
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ⬜ Not Started

- [ ] Read `real-pi.yml` and `ci.yml`; record `continue-on-error`, PATH handling, and `--if-present`
- [ ] Confirm `scripts/real-pi-adoption-e2e.sh` fails when `pi` is missing

---

### Step 1: Workflow and CI gate
**Status:** ⬜ Not Started

- [ ] Real-Pi job puts local `pi` on PATH or installs it, then runs a real batch
- [ ] Missing `pi` is an explicit skip with a job summary
- [ ] `continue-on-error` is gone
- [ ] `ci.yml` runs `npm run coverage:check` without `--if-present`

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Arch test reads both workflows and asserts the PATH/skip/`continue-on-error`/`--if-present` outcomes
- [ ] Run Contract `testCommand` — exit 0
- [ ] `git ls-files coverage` returns nothing

---

### Step 3: Documentation & Delivery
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
