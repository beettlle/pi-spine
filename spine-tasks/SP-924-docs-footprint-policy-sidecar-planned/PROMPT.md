# Task: SP-924 — docs footprint policy sidecar planned

**Created:** 2026-12-09
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** Consumers may copy dogfood colocated layout forever without a clear planned sidecar default.
**Score:** 1/8 — Blast radius: 0, Pattern novelty: 0, Security: 0, Reversibility: 0


## Mission

Partial #395 — Document footprint policy in adoption docs: pi-spine dogfood stays **colocated**; **consumer** default is planned **sidecar** once #392 lands (XDG `~/.local/share/spine/<projectId>/`). Explicitly state that `spine init --mode sidecar` is **not shipped yet**. Cross-link #389/#390/#392. Do not invent CLI flags.

## Dependencies

- **None**

## Context to Read First

- GitHub #395 — docs AC (Partial; init not shipped)
- `docs/adoption/bootstrap-checklist.md` — Tasks root / release hygiene sections
- `docs/adoption/operator-runbook.md` — paths / tasksRoot notes

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `docs/adoption/bootstrap-checklist.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `docs/adoption/bootstrap-checklist.md` |
| fileScopeMustNotChange | `src/**`, `bin/**` |
| artifactsMustExist | `docs/adoption/bootstrap-checklist.md` |

## Steps

### Step 0: Preflight

- [ ] Confirm #392/#393 are still open (sidecar init not shipped)
- [ ] Locate checklist Tasks root decision and release hygiene sections

### Step 1: Footprint policy docs

- [ ] Add a short footprint-modes note: dogfood colocated; consumer sidecar planned (#390/#392)
- [ ] State clearly that `spine init --mode sidecar` is not available yet
- [ ] Cross-link #389 hygiene for colocated consumers today

### Step 2: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/adoption/bootstrap-checklist.md` — footprint policy note

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — optional one-line pointer if a paths section already cross-links the checklist (prefer not editing; SP-928 owns runbook in this release)

## Completion Criteria

- [ ] Checklist states dogfood colocated vs planned consumer sidecar without claiming shipped init flags
- [ ] Contract `testCommand` (`true`) and docs paths in File Scope

## Git Commit Convention

- `fix(SP-924): complete Step N — description`
- `feat(SP-924): complete Step N — description`
- `docs(SP-924): complete Step N — description`
- `test(SP-924): description`

## Do NOT

- Document nonexistent `spine init --mode sidecar` as available
- Implement sidecar engine or init (#392/#393)
- Modify `src/` or `bin/`
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
