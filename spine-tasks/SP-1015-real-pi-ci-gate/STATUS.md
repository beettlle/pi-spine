# SP-1015: Real-Pi workflow runs or skips explicitly — Status

**Current Step:** 0
**Status:** 🔄 In Progress
**Last Updated:** 2026-12-28
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** 🔄 In Progress

- [x] Read `real-pi.yml` and `ci.yml`; record `continue-on-error`, PATH handling, and `--if-present`
- [x] Confirm `scripts/real-pi-adoption-e2e.sh` fails when `pi` is missing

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
| Real-Pi had `continue-on-error: true`, did not add `node_modules/.bin` to PATH, and invoked the failing dry-run script when `pi` was absent. | Correct the run/skip branches and expose failures in Step 1. | `.github/workflows/real-pi.yml` |
| CI coverage used `npm run coverage:check --if-present`. | Remove `--if-present` in Step 1. | `.github/workflows/ci.yml` |
| With a controlled PATH excluding `pi`, the E2E script exited 1 with `FAIL pi missing`. | Keep the script fail-fast; skip before invoking it in CI. | `scripts/real-pi-adoption-e2e.sh` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-28 | Step 0 preflight | Read both workflows; reproduced the missing-`pi` failure with exit 1. |
