# SP-1015: Real-Pi workflow runs or skips explicitly — Status

**Current Step:** 3
**Status:** ✅ Complete
**Last Updated:** 2026-12-28
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Read `real-pi.yml` and `ci.yml`; record `continue-on-error`, PATH handling, and `--if-present`
- [x] Confirm `scripts/real-pi-adoption-e2e.sh` fails when `pi` is missing

---

### Step 1: Workflow and CI gate
**Status:** ✅ Complete

- [x] Real-Pi job puts local `pi` on PATH or installs it, then runs a real batch
- [x] Missing `pi` is an explicit skip with a job summary
- [x] `continue-on-error` is gone
- [x] `ci.yml` runs `npm run coverage:check` without `--if-present`

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Arch test reads both workflows and asserts the PATH/skip/`continue-on-error`/`--if-present` outcomes
- [x] Run Contract `testCommand` — exit 0
- [x] `git ls-files coverage` returns nothing

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Real-Pi had `continue-on-error: true`, did not add `node_modules/.bin` to PATH, and invoked the failing dry-run script when `pi` was absent. | Resolved: local binaries are on PATH, missing `pi` exits 0 with notice and summary, and batch failures are visible. | `.github/workflows/real-pi.yml` |
| CI coverage used `npm run coverage:check --if-present`. | Resolved: CI invokes `npm run coverage:check` directly. | `.github/workflows/ci.yml` |
| With a controlled PATH excluding `pi`, the E2E script exited 1 with `FAIL pi missing`. | Keep the script fail-fast; skip before invoking it in CI. | `scripts/real-pi-adoption-e2e.sh` |
| The adoption guide documents manual script usage, not the CI skip gate. | No documentation change needed; operator docs are assigned to SP-1016. | `docs/adoption/real-pi-e2e.md` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-28 | Step 0 preflight | Read both workflows; reproduced the missing-`pi` failure with exit 1. |
| 2026-12-28 | Step 1 workflow updates | Added local binaries to PATH, made missing `pi` an explicit summarized skip, removed `continue-on-error`, and made coverage mandatory. |
| 2026-12-28 | Step 2 verification | Added four architecture tests; Contract lint, typecheck, and scoped tests exited 0; no tracked coverage files. |
| 2026-12-28 | Step 3 delivery | Confirmed discoveries and documentation disposition; all completion criteria satisfied. |
