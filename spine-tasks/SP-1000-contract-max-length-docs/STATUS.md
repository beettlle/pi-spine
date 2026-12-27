# SP-1000: Document contract.testCommandMaxLength — Status

**Current Step:** Complete — .DONE created
**Status:** ✅ Task Complete
**Last Updated:** 2026-12-27
**Review Level:** 0
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Confirm SP-999 and SP-1001 landed; record the shipped default and upper bound in STATUS
- [x] `rg -n 'testCommandMaxLength|max 500 chars' docs/adoption/operator-runbook.md skills/create-spine-tasks/references/contract-template.md`

**Preflight findings:** SP-999 landed (commit c8eebcb3): `src/config/contract.mjs` ships `CONTRACT_TEST_COMMAND_MAX_LENGTH_DEFAULT = 500`, bounds 100–4000 (`CONTRACT_TEST_COMMAND_MAX_LENGTH_MIN`/`MAX`), fail-closed validation with suggested command `spine settings set contract.testCommandMaxLength 800`. SP-1001 landed (commit 0ab483ab): configured limit honored at `parse-prompt.mjs`, `worker-host.mjs`, `review-final.mjs`, `spine-preflight-lib.mjs`, `preflight/integrate-plan.mjs`, `matrix-run.mjs`. Preflight grep: runbook has zero `testCommandMaxLength` mentions (contract config table at lines 265–271, `contract.testTimeoutMs` at 268); contract-template.md line 39 `testCommand` claims "max 500 chars", line 47 `runCommand` claims "same 500-char … rules".

---

### Step 1: Runbook and Contract template
**Status:** ✅ Complete

- [x] Runbook documents the key next to the other `contract.*` keys
- [x] Contract template cites the configured limit instead of a hard 500-character cap

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] `rg -l 'operator-runbook.md|contract-template.md' tests/` and run only the hits; if none, record "no tests reference this doc"
- [x] Run Contract `testCommand` — exit 0

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Shipped key shape: default 500, bounds 100–4000, one limit shared by `testCommand`/`runCommand`/`reviewCommand` | Documented verbatim in runbook + template | Step 0 |
| `docs/PRD-v2.0-implementation-handoff.md` historical "max 500 chars" note | Left as-is per PROMPT (historical PRD) | Step 1 |
| Runbook row placed directly beside `contract.testTimeoutMs` (line 269); settings example + bounds + fail-closed error code added in the prose under the config table | Done | Step 1 |
| Template `testCommand` (line 39) and `runCommand` (line 47) now cite `contract.testCommandMaxLength` (default 500); #268 metacharacter rules untouched | Done | Step 1 |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-26 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-27 | Step 0 preflight | SP-999/SP-1001 confirmed landed; default 500, bounds 100–4000 recorded; grep baseline captured |
| 2026-12-27 | Step 1 doc edits | Runbook row + example; template cites configured limit |
| 2026-12-27 | Step 2 verification | Scoped hits: `tests/batch/adoption-doc-merge.test.mjs` 3 pass/0 fail exit 0 (`tests/fixtures/scenarios/registry.json` is a fixture, not runnable); Contract `testCommand` (`true`) exit 0 |
| 2026-12-27 | Step 3 delivery | Completion criteria verified; `.DONE` created |

---

## Blockers

*None*
