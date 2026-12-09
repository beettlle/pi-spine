# Task: SP-923 — colocated release hygiene doctor

**Created:** 2026-12-09
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Advisory-only doctor miss leaves colocated consumers shipping spine control-plane paths in archives.
**Score:** 1/8 — Blast radius: 0, Pattern novelty: 1, Security: 0, Reversibility: 0


## Mission

Closes #389 — Add a non-blocking `spine doctor` advisory when tracked colocated spine surfaces (`.spine/`, configured `{tasksRoot}/`, `.worktrees/`, `.review/`) exist without matching root-anchored `.gitattributes` `export-ignore` entries (or equivalent documented hygiene). Suggest a concrete remediation (sample `.gitattributes` lines and/or pointer to bootstrap checklist). Docs already shipped in SP-911; do not re-implement the checklist section. Optional apply command is out of scope unless trivial.

## Dependencies

- **None**

## Context to Read First

- GitHub #389 — remaining doctor advisory AC (docs done in SP-911)
- `docs/adoption/bootstrap-checklist.md` — Release hygiene for colocated installs (reference only)
- `src/doctor/evidence-config-warn.mjs` — pattern for `ok: true, warning: true` advisories
- `src/doctor/run-doctor-checks.mjs` — where to register the new check

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/doctor/colocated-release-hygiene.mjs`
- `src/doctor/run-doctor-checks.mjs`
- `tests/doctor/colocated-release-hygiene.test.mjs`
- `docs/adoption/bootstrap-checklist.md` — only if the doctor remediation text must cross-link an anchor

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/doctor/colocated-release-hygiene.test.mjs` |
| fileScopeMustChange | `src/doctor/colocated-release-hygiene.mjs`, `tests/doctor/colocated-release-hygiene.test.mjs` |
| fileScopeMustNotChange | `src/batch/**` |
| artifactsMustExist | `src/doctor/colocated-release-hygiene.mjs`, `tests/doctor/colocated-release-hygiene.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Read #389 remaining AC and SP-911 docs section (read-only)
- [ ] Find how other advisory doctor checks register in `run-doctor-checks.mjs`
- [ ] Decide detection: tracked paths + missing root-anchored `export-ignore` (warn, never fail)

### Step 1: Doctor advisory

- [ ] Implement `buildColocatedReleaseHygieneDoctorCheck` returning `ok: true` with `warning: true` when tracked spine surfaces lack matching `export-ignore`
- [ ] Include `suggestedCommand` or detail with sample `.gitattributes` lines and checklist link
- [ ] Register in `run-doctor-checks.mjs`; skip when no colocated spine surfaces are tracked
- [ ] Add unit tests for warn / no-warn cases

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
- None (code advisory; checklist already documents patterns)

**Check If Affected:**
- `docs/adoption/bootstrap-checklist.md` — only if new doctor text needs an anchor

## Completion Criteria

- [ ] Doctor warns when tracked colocated surfaces lack `export-ignore`, never fails preflight
- [ ] Clean repos / npm `files` allowlist-only layouts do not false-warn without evidence
- [ ] Lint, typecheck, and Contract `testCommand` pass

## Git Commit Convention

- `fix(SP-923): complete Step N — description`
- `feat(SP-923): complete Step N — description`
- `docs(SP-923): complete Step N — description`
- `test(SP-923): description`

## Do NOT

- Implement `spine init --release-hygiene` apply command (defer unless trivial one-liner)
- Change sidecar footprint engine paths (#390–#396)
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/`
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
