# Task: SP-932 — docs #395 Partial sidecar STATUS location

**Created:** 2026-12-11
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** Operators may not know where STATUS/packets live under planned sidecar or how absolute path overrides work.
**Score:** 1/8 — Blast radius: 0, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Partial #395 — Finish remaining docs AC after SP-924: document where packets and `STATUS.md` live under the planned sidecar XDG layout (`~/.local/share/spine/<projectId>/`), and how absolute `paths.tasksRoot` / `paths.dataRoot` overrides work. Stay honest: `spine init --mode sidecar` is **not shipped**. Cross-link #389/#390/#392. Prefer `docs/adoption/operator-runbook.md`; touch checklist only if a one-line cross-link is missing.

## Dependencies

- **None**

## Context to Read First

- GitHub #395 — remaining AC (STATUS/packet location + absolute overrides)
- `docs/adoption/bootstrap-checklist.md` — footprint modes note from SP-924 (read-only unless cross-link needed)
- `docs/adoption/operator-runbook.md` — paths / tasksRoot sections to extend

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `docs/adoption/operator-runbook.md`
- `docs/adoption/bootstrap-checklist.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `docs/adoption/operator-runbook.md` |
| fileScopeMustNotChange | `src/**`, `bin/**` |
| artifactsMustExist | `docs/adoption/operator-runbook.md` |

## Steps

### Step 0: Preflight

- [ ] Confirm #392 still open (sidecar init not shipped)
- [ ] Locate operator-runbook paths / tasksRoot guidance

### Step 1: Sidecar STATUS and override docs

- [ ] Document planned sidecar packet/`STATUS.md` location under XDG `~/.local/share/spine/<projectId>/`
- [ ] Document absolute `paths.tasksRoot` / `paths.dataRoot` overrides
- [ ] Reaffirm `spine init --mode sidecar` is not available yet; link #390/#392/#389
- [ ] Add a one-line checklist cross-link only if missing

### Step 2: Testing & Verification

- [ ] `rg -l 'sidecar|tasksRoot|STATUS' tests/` — run hits if any; else note no tests reference these docs
- [ ] Run Contract `testCommand` (`true`) — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/adoption/operator-runbook.md` — sidecar STATUS/packet location + absolute path overrides *(also in File Scope)*

**Check If Affected:**
- `docs/adoption/bootstrap-checklist.md` — optional one-line pointer to runbook (edit only if needed; listed in File Scope)

## Completion Criteria

- [ ] Runbook states planned sidecar STATUS/packet location and absolute overrides without claiming shipped init flags
- [ ] Contract verified

## Git Commit Convention

- `docs(SP-932): complete Step N — description`

## Do NOT

- Document nonexistent `spine init --mode sidecar` as available
- Implement sidecar engine or init (#392/#393)
- Modify `src/` or `bin/`
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))
