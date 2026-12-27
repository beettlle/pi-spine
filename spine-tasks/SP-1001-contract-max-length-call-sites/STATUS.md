# SP-1001: Honor configured Contract command length at parse call sites — Status

**Current Step:** 2
**Status:** 🔄 In Progress
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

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
| 2026-12-27 | Step 0 preflight | SP-999 confirmed landed; 10 call sites inventoried; impact MEDIUM |
| 2026-12-27 | Step 1 config-aware limit | 6 files edited; review-gate seam extracted; default preserved |

---

## Blockers

*None*
