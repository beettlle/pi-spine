# Task: SP-949 — docs CheckResult unknown

**Created:** 2026-12-12
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** After SP-951/SP-952, operators may still treat a failed git probe as a confident no unless the runbook names `unknown` / `check.unknown` as fail-closed.
**Score:** 1/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Partial #361 — Document the landed CheckResult `unknown` behavior for contract change-lists and reconcile git helpers. Operators should see that a check that could not run is neither pass nor fail, that diagnosis uses `git_unavailable` / "could not verify", and that gate auto-approve stays blocked. Keep the existing SP-930 `gate.check_unknown` evidence note. Do not change product code.

## Dependencies

- **Task:** SP-948 (runbook quota-risk leftover already corrected)
- **Task:** SP-951 (contract change-list CheckResult landed)
- **Task:** SP-952 (reconcile CheckResult landed)

## Context to Read First

- Parent split: SP-929 / SP-930 — CheckResult type and gate posture
- `src/batch/check-result.mjs` — pass/fail/unknown
- `docs/adoption/operator-runbook.md` — existing gate auto-approve unknown paragraph
- SP-951 / SP-952 STATUS Discoveries — actual journal event names after those tasks land

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `docs/adoption/operator-runbook.md`
- `docs/QUICK-REFERENCE.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `docs/adoption/operator-runbook.md` |
| fileScopeMustNotChange | `src/**`, `bin/**` |
| artifactsMustExist | `docs/adoption/operator-runbook.md` |

## Steps

### Step 0: Preflight

- [ ] Confirm SP-951 and SP-952 are `.DONE` on this lane baseline
- [ ] Read the landed journal names and diagnose headline for unknown git checks

### Step 1: Document fail-closed unknown

- [ ] Runbook explains contract change-list `unknown` after a failed/timed-out git diff
- [ ] Runbook explains reconcile `unknown` vs definitive git "no"
- [ ] Existing `gate.check_unknown` evidence note stays accurate
- [ ] QUICK-REFERENCE points at the runbook section if it lists gate/diagnose recovery

### Step 2: Testing & Verification

- [ ] `rg -n 'unknown|check.unknown|git_unavailable' docs/adoption/operator-runbook.md` finds the new operator language
- [ ] `rg -l 'operator-runbook.md|QUICK-REFERENCE.md' tests/` — run only hits that assert these docs; if none, record "no tests reference this doc"
- [ ] Run Contract `testCommand` (`true`) — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/adoption/operator-runbook.md` — CheckResult unknown for contract and reconcile *(also in File Scope)*

**Check If Affected:**
- `docs/QUICK-REFERENCE.md` — add a one-line pointer if diagnose/gate recovery is listed *(also in File Scope)*
- `docs/PRD.md` — only if it still says unknown checks coerce to pass

## Completion Criteria

- [ ] Operator docs match landed SP-951/SP-952 unknown semantics
- [ ] SP-930 gate auto-approve unknown note remains correct
- [ ] Contract verified

## Git Commit Convention

- `docs(SP-949): complete Step N — description`

## Do NOT

- Change `src/` or `bin/`
- Reopen #309 or #310 as new bugs
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
