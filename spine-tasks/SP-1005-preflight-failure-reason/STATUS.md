# SP-1005: Preflight names the failing check — Status

**Current Step:** Complete
**Status:** ✅ Complete
**Last Updated:** 2026-12-28
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Reproduce `spine preflight` with an active batch fixture; record whether any failed check is printed
- [x] GitNexus impact on `formatPreflightHuman` (upstream); record callers and risk

---

### Step 1: Name every failing check
**Status:** ✅ Complete

- [x] Non-zero preflight always lists each failed check id and message
- [x] Active-batch failure names the batch and diagnosis

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Test: active batch → output includes the failed check, not only `Preflight failed.`
- [x] Test: a passing preflight still prints the success line
- [x] Run Contract `testCommand` — exit 0

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Active-batch CLI fixture exited 1 and printed `no-active-batch: Batch 20260601T120000 is running` before `Preflight failed.`; the general table already names failed checks, but a custom reconciliation headline can omit batch id/diagnosis. | Make active-batch messages self-contained and add human-output regressions. | `src/config/preflight/git-batch.mjs`, `src/config/spine-preflight-lib.mjs` |
| GitNexus upstream impact for `formatPreflightHuman`: LOW risk; direct caller `runSequence`, indirect caller `runSpineSequence`. Current lane is not separately indexed, so the main `pi-spine` index (one commit behind) was used. | Keep formatter output compatible and run scoped CLI/preflight tests. | `src/batch/sequence-run.mjs`, `src/cli/sequence.mjs` |
| `docs/adoption/operator-runbook.md` already covers failed-check remediation generically; no SP-1005-specific operator edit is required. | No documentation change; consolidated operator docs remain in SP-1011. | `docs/adoption/operator-runbook.md` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-28T01:00:44Z | Step 0 reproduction and impact analysis | Failed checks printed; active-batch headline hardening identified; LOW risk. |
| 2026-12-28T01:00:44Z | Step 1 implementation | Failure summary lists failed check ids; batch failures include id and diagnosis. Scoped tests passed. |
| 2026-12-28T01:00:44Z | Step 2 Contract verification | `npm run lint && npm run typecheck && node --test --test-reporter=dot tests/spine-preflight.test.mjs` exited 0. Post-fix CLI named batch `20260601T120000`, diagnosis `running`, and all failed check ids. `tests/batch/sequence-preflight.test.mjs` passed with the worker-only env guard unset for its stub fixture. |
| 2026-12-28T01:07:43Z | Step 3 delivery review | Completion criteria satisfied; runbook checked; final diff and whitespace checks clean. |
