# SP-1001: Honor configured Contract command length at parse call sites — Status

**Current Step:** Complete (REVISE remediation landed)
**Status:** ✅ Complete
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 1
**Iteration:** 1
**Size:** S

---

### REVISE Remediation (final review `final-20261227T042351.md`)
**Status:** ✅ Complete

Finding: `src/batch/worker-host.mjs` exceeded `BATCH_MODULE_LOC_LIMIT` (500), failing `tests/cli/phase23-exit-verify.test.mjs` (2 tests) and aborting `npm run coverage:check`.

Fix: condensed the 2-line SP-1001 comment (262–263) to 1 line and the adjacent 3-line SP-877 comment to 2 lines → file is now 499 raw lines (500 by the verifier's `split(/\r?\n/).length` basis, which counts one more than `wc -l`). Comment-only condense; no semantic change.

Verification:
- `tests/cli/phase23-exit-verify.test.mjs`: 5/5 pass
- Contract `testCommand` re-run in foreground: lint ✓, typecheck ✓, 16 scoped tests ✓, exit 0
- Regression sweep (worker-host-contract, matrix-run, lane-commit, spine-preflight, spine-preflight-prelanded, contract-exec): 50/50 pass

Note on `npm run coverage:check` inside this worker session: full suite reports 67 failures, all traced to `Nested batch start blocked: SPINE_IS_WORKER=1 is set` — the SP-482 nested-batch guard fires because tests spawning `bin/spine.mjs batch start` inherit `SPINE_IS_WORKER=1` from the worker session env (30 files: tests/adoption, tests/batch integration, tests/cli). Proven environmental: re-running representative failing files with `SPINE_IS_WORKER` unset passes (15/15). Not caused by SP-1001 changes; the parent engine runs the full suite post-integrate in a clean env.

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Confirm SP-999 landed: `contract.testCommandMaxLength` exists and `parseContract` accepts options
- [x] `rg -n 'parseContract\\(' src` and record every caller plus whether that caller has loaded config

**SP-999 confirmation:** `parseContract(markdown, options = {})` at `src/tasks/packet/parse-prompt.mjs:452` resolves the cap via `resolveContractCommandMaxLength(options.contract)`; `contract.testCommandMaxLength` validated fail-closed in `src/config/contract.mjs` (`validateContractConfig`), editable via `src/config/settings-fields.mjs`.

**Caller inventory (rg 2026-12-27):**

| Caller | Config available? | Action |
|--------|-------------------|--------|
| `src/tasks/packet/validate-prompt.mjs:189` | forwards `options.contract` | none — already honors configured limit |
| `src/tasks/packet/parse-prompt.mjs:389` (`validatePrompt(markdown)` structure validator) | no config (structure-only; production packet load goes through validate-prompt.mjs) | none — config-less, keeps default 500 |
| `src/tasks/packet/parse-prompt.mjs:452` | definition | n/a |
| `src/batch/engine-lanes/review-final.mjs:282` (`runContractVerifyGate`) | yes — `config` param | pass `{ contract: config?.contract }` |
| `src/batch/worker-host.mjs:262` (`runWorker`) | yes — `config = {}` param | pass `{ contract: config?.contract }` |
| `src/batch/engine-lanes/matrix-run.mjs:56` (`readParentContract`) | no — but both callers (`runMatrixSubLane`:311, `runMatrixTaskOnLane`:671) have `config` | add `options` param, pass through at both call sites |
| `src/batch/lane-commit.mjs:297` (`commitLaneWorktree`) | loads config ad hoc for keepPaths (line 260) | hoist `loadSpineConfig(identityRoot)` result, pass `{ contract }` |
| `src/config/preflight/integrate-plan.mjs:290` (`listPrelandedFileScopeStaleTasks`) | yes — `configResult` | pass `{ contract: configResult?.config?.contract }` |
| `src/config/spine-preflight-lib.mjs:305` (`checkStubReleaseCritical`) | yes — `configResult` | pass `{ contract: configResult?.config?.contract }` |
| `src/config/preflight/discovery.mjs:438` (`checkTasksValidate`) | yes — already passes `contract: config.contract` into `validatePrompt` | none — SP-999 path confirmed |

**GitNexus impact (parseContract upstream):** MEDIUM risk — 8 direct callers, 23 processes affected, 10 modules (Batch, Engine-lanes, Preflight, Packet). Changes are additive option-forwarding only; no signature breaks.

---

### Step 1: Pass the configured limit
**Status:** ✅ Complete

- [x] Each config-aware `parseContract` caller listed in the Mission passes the configured limit
- [x] Config-less callers still use the default 500

**Edits:**
- `src/batch/engine-lanes/review-final.mjs` — new exported `parseContractForReviewGate(promptMarkdown, config)` seam; `runContractVerifyGate` uses it (passes `config?.contract`).
- `src/batch/worker-host.mjs` — `runWorker` passes `{ contract: config?.contract }`.
- `src/batch/engine-lanes/matrix-run.mjs` — `readParentContract(parentTaskFolderAbs, options)` forwards options; both callers (`runMatrixSubLane`, `runMatrixTaskOnLane`) pass `{ contract: config?.contract }`.
- `src/batch/lane-commit.mjs` — hoisted `loadSpineConfig(identityRoot)` into `spineConfig`; lane-commit stub gate passes `{ contract: spineConfig?.contract }`.
- `src/config/preflight/integrate-plan.mjs` — `listPrelandedFileScopeStaleTasks` passes `{ contract: configResult?.config?.contract }`.
- `src/config/spine-preflight-lib.mjs` — `checkStubReleaseCritical` passes `{ contract: configResult?.config?.contract }`.
- Config-less callers unchanged (default 500): `parse-prompt.mjs:389` structure validator; omitted/null `{ contract }` keeps default via `resolveContractCommandMaxLength`.

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] `tests/batch/contract-command-max-length-call-sites.test.mjs`: with a raised limit, a command longer than 500 is accepted by at least contract review parse and preflight validate; default still rejects 501
- [x] Run Contract `testCommand` — exit 0

**Verification evidence:**
- `npm run lint` ✓ (eslint --max-warnings 0)
- `npm run typecheck` ✓ (tsc tsconfig.json + tsconfig.batch.json)
- Scoped tests: 16 passing (5 new call-sites tests + 11 SP-999 tests), EXIT=0
- Regression sweep: worker-host-contract, matrix-run, spine-preflight (config + root), spine-preflight-prelanded, contract-exec — 61 checks, EXIT=0

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|
| 0 | Plan | 0 | APPROVE | `.reviews/0-20261227T042321.md` |
| final | Final | — | REVISE | `.reviews/final-20261227T042351.md` — `src/batch/worker-host.mjs` at 502 LOC violated `BATCH_MODULE_LOC_LIMIT` (500), failing `tests/cli/phase23-exit-verify.test.mjs` (2 tests) |

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Two call sites beyond the Mission list: `src/tasks/packet/validate-prompt.mjs:189` already forwards `options.contract` (SP-999 path, no change needed); `src/tasks/packet/parse-prompt.mjs:389` is a config-less structure validator whose only callers are tests — production packet load routes through `tasks/packet/index.mjs` → `validate-prompt.mjs` | No change; keeps default 500 per Mission | `src/tasks/packet/parse-prompt.mjs`, `src/tasks/packet/validate-prompt.mjs` |
| `readParentContract` had no config access; both callers (`runMatrixSubLane`, `runMatrixTaskOnLane`) have `config` | Added optional `options` param forwarded to `parseContract`; callers pass `{ contract: config?.contract }` | `src/batch/engine-lanes/matrix-run.mjs` |
| `commitLaneWorktree` already loaded spine config ad hoc for keepPaths | Hoisted into `spineConfig` const; reused for the stub-gate parse | `src/batch/lane-commit.mjs` |
| `runContractVerifyGate` is a closure inside `runFinalReviewPhase` — not directly testable | Extracted exported `parseContractForReviewGate(promptMarkdown, config)` seam (identical behavior) | `src/batch/engine-lanes/review-final.mjs` |
| `runWorker` JSDoc typed `config` as `object`, breaking `config?.contract` under tsc | Widened to `Record<string, any>` (matches sibling engine-lane signatures) | `src/batch/worker-host.mjs` |
| GitNexus impact (parseContract upstream, main-repo index): MEDIUM risk — 8 direct callers, 23 processes, 10 modules | Additive option-forwarding only; no signature breaks; regression sweep green | GitNexus CLI impact |
| `listBatchModuleLineCounts` counts `content.split(/\r?\n/).length` — one more than `wc -l` for newline-terminated files | Remediation targeted `wc -l` ≤ 499 (≤ 500 on the verifier's basis) | `src/config/preflight/loc-capstone.mjs` |
| Full-suite `coverage:check` from inside a worker session fails 67 tests via the SP-482 nested-batch guard (`SPINE_IS_WORKER=1` inherited by `batch start` test subprocesses) | Environmental, not a regression — verified by unsetting the env var; full suite belongs to post-integrate release:check | `tests/adoption`, `tests/batch`, `tests/cli` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-26 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-27 | Step 0 preflight | SP-999 confirmed landed; 10 call sites inventoried; impact MEDIUM |
| 2026-12-27 | Step 1 config-aware limit | 6 files edited; review-gate seam extracted; default preserved |
| 2026-12-27 | Step 2 verification | Contract testCommand EXIT=0 (lint + typecheck + 16 tests); 61-check regression sweep green |
| 2026-12-27 | Step 3 delivery | Discoveries logged; .DONE created |

---

## Blockers

*None*
