# SP-951: contract change-list unknown — Status

**Current Step:** Done (REVISE fixed — awaiting re-review)
**Status:** 🔁 REVISE remediated — LOC cap fix delivered, full verification green
**Last Updated:** 2026-12-13
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Failed git diff still maps to empty uncommitted file list — confirmed: `contract-exec.mjs` sets `indexAndWorktreeFiles = diffResult.exitCode === 0 ? … : []`
- [x] #309 must-not-change fail-closed checks confirmed — `mustNotChangePatterns.length > 0 && (diffFailed || committedLookupFailed)` block emits ok:false with #309 messages
- [x] CheckResult helpers and gate.check_unknown confirmed — `src/batch/check-result.mjs` exports `unknown()`/`isPassing()`/`blocksGate()`; `gate-auto-approve-checks.mjs:93` journals `gate.check_unknown` (payload pattern to mirror)

---

### Step 1: Type the failed change list
**Status:** ✅ Complete

- [x] Failed or timed-out change-list probe is CheckResult unknown — `uncommittedListResult` / `committedListResult` built with `check-result.mjs` `pass()`/`unknown()`; timeout vs exit-code distinguished in the error message
- [x] File Scope checks cannot pass on that unknown list — `fileScopeMustChange` entries fail closed with `status: "unknown"` + #361 message before any matched/prelanded evaluation; `fileScopeMustNotChange` keeps its #309 fail-closed block (now also carries `status: "unknown"`)
- [x] Existing #309 fail-closed tests remain green — all contract-exec.test.mjs #309 tests pass unchanged (messages preserved verbatim)
- [x] check.unknown journaled when batch context exists — journaled per unknown probe site when `config.projectRoot` && `config.batchId`

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] npm run lint — exit 0
- [x] npm run typecheck — exit 0 (after widening the `checks` JSDoc array type for the additive `status` field)
- [x] Scoped contract tests run — `rg -l` hit-check matched both scoped test files; both ran in the scoped command
- [x] New failing-diff tests assert unknown — 3 new tests in check-result-contract.test.mjs (uncommitted unknown + journal, committed unknown + #309 alongside, healthy path journals nothing)
- [x] Contract testCommand — exit 0 (20 tests, foreground)
- [x] Failures fixed — one fixture fix (missing `git init` in no-main fixture), one typecheck fix (JSDoc array type)

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Journal event name recorded in Discoveries
- [x] Check If Affected docs reviewed — `docs/adoption/operator-runbook.md` deferred to SP-949 per PROMPT; no doc updates required
- [x] Discoveries logged

---

## Completion Criteria

- [x] Failed contract git change-list collection is `unknown`, not `[]`
- [x] File Scope checks fail closed on that unknown
- [x] `check.unknown` is journaled when batch context exists
- [x] #309 tests remain green; Contract verified (lint + typecheck + scoped tests, exit 0, foreground). REVISE re-verification: full `npm test` 3680/3680 + `coverage:check` 91.74% + LOC policy all green (foreground, clean env)

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|
| 0 | plan | 0 | APPROVE | `.reviews/0-20261213T065706.md` |
| 1 | code | 3 | REVISE → fixed this session | `.reviews/3-20261213T065722.md` |

### REVISE findings (code review #1) — remediation

1. **BLOCKING — `src/batch/contract-exec.mjs` at 558 LOC > 500 cap** (`BATCH_MODULE_LOC_LIMIT`, broke `tests/cli/phase23-exit-verify.test.mjs`, `npm test`, `npm run coverage:check`): extracted the spawn-adjacent helpers into `src/batch/contract-spawn.mjs` per the review's remediation — `refusedBeforeSpawnResult`, `formatMaxBufferLabel`, `writeContractFailureLog`, `isRefusedNpmTestDashDashCommand`, `formatRefusedNpmTestDashDashMessage` (private; combined into new exported `refusedNpmTestDashDashResult` so the formatter stays encapsulated). Public surface preserved: `contract-exec.mjs` re-exports `CONTRACT_TEST_WORKER_ENV_KEYS`, `buildContractTestEnv`, `isRefusedNpmTestDashDashCommand`, `writeContractFailureLog` — the deny-listed `contract-verify.mjs` wrapper is untouched and needs no edit. `contract-exec.mjs` is now 493 wc-l / 494 policy-basis (cap 500); `contract-spawn.mjs` 352.
2. **Non-blocking — stale duplicate JSDoc `@type` above `checks` (old 249–250): removed; the single `status?: "unknown"` annotation remains.

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Journal event written is `check.unknown` with payload `{ check: "contract.change_list", site, error }`; `taskId` rides entry-level like `contract.test_retry` | delivered | `src/batch/contract-exec.mjs` (verifyContract probe block) |
| The committed probe only arms when must-not-change patterns are declared, so the committed site is unknown only in that case; when unprobed it is `null`, not unknown (no invented failure) | by design | `committedListResult` gating |
| `checks` entries gained an optional additive `status: "unknown"` field; all consumers (review-step.mjs rendering, diagnosis-primary-failure.mjs timeout scan) read only `ok`/`field`/`message` — verified safe | delivered | `contract-exec.mjs` JSDoc array type |
| MCP detect-changes cannot resolve this lane worktree (not a registered repo; no `.gitnexus/run.cjs` in worktree; `.gitnexus/` is Do-NOT-modify) — pre-edit MCP impact ran against parent repo: `verifyContract` (contract-exec.mjs) LOW risk, 3 impacted upstream; diff confined to File Scope allowlist, deny-list files untouched | documented, not silently skipped | this STATUS row |
| Timeout copy: probes run with `timeoutMs: 30s` (`contract-exec.mjs:256/277`), so unknown messages say "timed out after 30s" — mirrors #305 testCommand wording | by design | probe unknown messages |
| First delivery failed `worker_done_missing`: `.DONE` was created/committed at the worktree root, but the engine checks `existsSync(<worktree>/spine-tasks/<TASK-ID>/.DONE)` (`engine-lanes.mjs:305`, `agent-session-worker.mjs:184`) — root marker is invisible, lane died "pi exited but .DONE was not created" despite all work being committed | fixed this session | `.DONE` moved to task folder; root marker removed in `chore(SP-951)` commit |
| Full suite in a worker shell fails ~121 tests with `nested_batch_spawn_blocked` — the engine sets `SPINE_IS_WORKER=1` in the worker shell env and every `npm test` subprocess inherits it (SP-482 guard). Not a code regression; run `env -u SPINE_IS_WORKER -u SPINE_BATCH_ID -u SPINE_PARENT_BATCH_ID npm test` (operator outside worker-host posture, SP-491). Clean-env run: 3680/3680 pass, exit 0 | root-caused, documented | REVISE session execution log |
| `tests/batch/check-result-contract.test.mjs` had a teardown flake: `ENOTEMPTY` removing fixture `.git/ai` — the machine's global gitconfig routes `trace2.eventtarget` to a git-ai daemon that writes `.git/ai` into every repo git touches (incl. temp fixtures) asynchronously. Hardened all 4 fixture teardowns via `rmFixture()` helper (`maxRetries: 5, retryDelay: 50`); CI (no daemon) unaffected | root-caused, hardened | test file fixture teardowns |
| File scope expansion: `src/batch/contract-spawn.mjs` was created/modified outside the original `## File Scope` allowlist — sanctioned by advisory fileScopeMode and the review remediation's named extraction target; deny-list files verified untouched by git diff | documented | REVISE session |
| GitNexus `detect_changes` on parent repo returns `partial: true` (test file unmapped; lane worktree not a registered repo) — compensated by pre-edit `impact` on both moved public symbols (LOW risk, d3 consumers all via re-exported surface) + git-diff deny-list scan + full suite green | documented, fail-closed posture kept | this STATUS row |
---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-12 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-13 | Retry session (engine: pi exited without task-folder `.DONE`) | Root `.DONE` removed; marker created at `spine-tasks/SP-951-contract-changelist-unknown/.DONE`; Contract testCommand re-run foreground, exit 0 (21 tests) |
| 2026-12-13 | REVISE session (code review verdict) | LOC cap fix: helpers extracted to `contract-spawn.mjs`, stale JSDoc removed, teardown flake hardened. Foreground verification: lint ✓, typecheck ✓, scoped contract tests 21/21 ✓ (4× consecutive), `verify phase23-exit --skip-test` ✓ (LOC policy ok, 0 grandfathered >500), full `npm test` (clean env) 3680/3680 ✓, `npm run coverage:check` 91.74% ≥ 77% ✓ |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
