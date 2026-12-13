# Task: SP-953 — contract enforce File Scope

**Created:** 2026-12-12
**Size:** S
**Type:** llm

## Review Level: 2 (Plan and Code)

**Risk:** Contract verification currently checks deny-lists and required paths. A newly added file outside `## File Scope` can still land. Turning enforcement on by default would fail this repo's advisory File Scope dogfood.
**Score:** 5/8 — Blast radius: 2, Pattern novelty: 1, Security: 1, Reversibility: 1

## Mission

Partial #360 — Add optional `contract.enforceFileScope` with values `warn` or `fail`. When set, contract verification flags lane-commit paths that were **added** outside the task's declared File Scope. `warn` records the extras without failing the contract; `fail` fails verification. Unset stays today's behavior. Invalid values fail config load. Do not enable the option in `.spine/spine-config.json`.

## Dependencies

- **Task:** SP-951 (contract change-list CheckResult landed in `src/batch/contract-exec.mjs`)

## Context to Read First

- GitHub #360
- `src/config/contract.mjs` — `validateContractConfig` / `contract.reviewPolicy` pattern
- `src/config/defaults.mjs` — `CONTRACT_DEFAULTS`
- `src/config/settings-fields.mjs` — settings enum pattern
- `src/batch/contract-exec.mjs` — change-list used by File Scope checks
- `tests/config/contract-mode.test.mjs`
- `tests/config/settings-fields.test.mjs`
- Parent serial: SP-951 — do not regress unknown change-list handling

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/config/contract.mjs`
- `src/config/defaults.mjs`
- `src/config/settings-fields.mjs`
- `src/batch/contract-file-scope.mjs`
- `src/batch/contract-exec.mjs`
- `tests/config/contract-mode.test.mjs`
- `tests/config/settings-fields.test.mjs`
- `tests/batch/contract-file-scope-enforce.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/config/contract-mode.test.mjs tests/config/settings-fields.test.mjs tests/batch/contract-file-scope-enforce.test.mjs` |
| fileScopeMustChange | `src/config/contract.mjs`, `src/config/settings-fields.mjs`, `src/batch/contract-exec.mjs`, `tests/batch/contract-file-scope-enforce.test.mjs` |
| fileScopeMustNotChange | `src/batch/contract-verify.mjs`, `src/batch/reconcile-classify.mjs`, `.spine/spine-config.json` |
| artifactsMustExist | `src/batch/contract-file-scope.mjs`, `tests/batch/contract-file-scope-enforce.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Confirm `contract.enforceFileScope` is absent from config validation and settings fields
- [ ] Confirm contract verification does not fail on added files outside File Scope
- [ ] Confirm SP-951 unknown change-list handling is present on this baseline

### Step 1: Config option and enforcement

- [ ] `contract.enforceFileScope` accepts only `warn` or `fail`; other values fail config load
- [ ] Settings expose the new enum field
- [ ] Unset keeps current verification behavior; `CONTRACT_DEFAULTS` does not turn enforcement on
- [ ] `warn` records added out-of-scope paths and still passes; `fail` fails the contract
- [ ] Modified existing files are not treated as newly added paths
- [ ] Existing deny-list and must-change checks still run
- [ ] Unknown/failed change-list collection still fail-closes; enforcement does not treat unknown as an empty added-file list

### Step 2: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] `rg -l 'enforceFileScope|contract.reviewPolicy|CONTRACT_DEFAULTS' tests/config/contract-mode.test.mjs tests/config/settings-fields.test.mjs tests/batch/contract-file-scope-enforce.test.mjs` — run every hit in the scoped command
- [ ] Run Contract `testCommand` — exit 0
- [ ] Fix all failures

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — only if settings docs already list `contract.*` keys and omit the new option
- `docs/QUICK-REFERENCE.md` — only if it lists contract settings

## Completion Criteria

- [ ] Optional `warn` / `fail` File Scope allow-list exists and defaults off
- [ ] Invalid values fail closed at config load
- [ ] Advisory dogfood remains valid while the option is unset
- [ ] Scoped tests green; Contract verified

## Git Commit Convention

- `feat(SP-953): complete Step N — description`
- `test(SP-953): description`

## Do NOT

- Enable `contract.enforceFileScope` in `.spine/spine-config.json`
- Edit `src/batch/contract-verify.mjs` — GitNexus impact for that wrapper is HIGH
- Change `lanes.fileScopeMode` semantics from v2.37 / #399
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
