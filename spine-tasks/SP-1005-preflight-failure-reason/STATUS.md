# SP-1005: Preflight names the failing check — Status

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

- [ ] Reproduce `spine preflight` with an active batch fixture; record whether any failed check is printed
- [ ] GitNexus impact on `formatPreflightHuman` (upstream); record callers and risk

---

### Step 1: Name every failing check
**Status:** ⬜ Not Started

- [ ] Non-zero preflight always lists each failed check id and message
- [ ] Active-batch failure names the batch and diagnosis

---

### Step 2: Testing & Verification
**Status:** ⬜ Not Started

- [ ] Test: active batch → output includes the failed check, not only `Preflight failed.`
- [ ] Test: a passing preflight still prints the success line
- [ ] Run Contract `testCommand` — exit 0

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
