# Task: SP-957 — spine rules install and drift advisory

**Created:** 2026-12-18
**Size:** M
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** The npm package ships `skills/` and `templates/` but not `.cursor/rules/`. Consumers cannot get the spine authoring, worker, and operator rules from the package, and hand copies go stale (that is how a wrong `dependencies.json` format reached a consumer).
**Score:** 4/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Ship the three spine Cursor rules with the package and let users install them. Package `spine-task-authoring.mdc`, `spine-worker-cursor.mdc`, and `spine-operator-cursor.mdc` under `templates/cursor-rules/`. Add `spine rules install [--force] [--dry-run]` that copies them into the project's `.cursor/rules/` (skip existing files unless `--force`), then refreshes the rules manifest. Add a non-blocking doctor advisory when installed copies differ from the packaged versions. A parity test keeps this repo's `.cursor/rules/` copies identical to the packaged templates.

## Dependencies

- **Task:** SP-954 (corrected `spine-task-authoring.mdc` must be the copy that gets packaged)

## Context to Read First

- `src/cli/rules.mjs` — existing `discover | select | sync`
- `bin/spine-rules.mjs`, `bin/spine.mjs` help text
- `src/doctor/agent-template-drift.mjs` + `tests/doctor/agent-template-drift.test.mjs` — drift advisory pattern to copy
- `src/doctor/run-doctor-checks.mjs` — where advisories are registered
- `.cursor/rules/spine-task-authoring.mdc`, `.cursor/rules/spine-worker-cursor.mdc`, `.cursor/rules/spine-operator-cursor.mdc`
- `package.json` `files` (already includes `templates/`)

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `templates/cursor-rules/spine-task-authoring.mdc`
- `templates/cursor-rules/spine-worker-cursor.mdc`
- `templates/cursor-rules/spine-operator-cursor.mdc`
- `src/config/cursor-rules/install.mjs`
- `src/cli/rules.mjs`
- `bin/spine.mjs`
- `src/doctor/cursor-rules-drift.mjs`
- `src/doctor/run-doctor-checks.mjs`
- `tests/cli/spine-rules-install.test.mjs`
- `tests/doctor/cursor-rules-drift.test.mjs`
- `docs/design/cursor-rules-discovery.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/cli/spine-rules-install.test.mjs tests/doctor/cursor-rules-drift.test.mjs tests/cli/spine-rules.test.mjs tests/doctor/agent-template-drift.test.mjs` |
| fileScopeMustChange | `templates/cursor-rules/spine-task-authoring.mdc`, `src/config/cursor-rules/install.mjs`, `src/doctor/cursor-rules-drift.mjs`, `tests/cli/spine-rules-install.test.mjs`, `docs/design/cursor-rules-discovery.md` |
| fileScopeMustNotChange | `.cursor/rules/**`, `src/config/spine-init-constants.mjs` |
| artifactsMustExist | `templates/cursor-rules/spine-worker-cursor.mdc`, `templates/cursor-rules/spine-operator-cursor.mdc`, `tests/doctor/cursor-rules-drift.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] List repo-relative links inside the three rules (for example `.cursor/rules/taskplane/` templates, `general-llm-*` files) that will not resolve in a consumer repo; record them in STATUS Discoveries as a follow-up (do not rewrite them here)
- [ ] Confirm SP-954 landed (no `"edges"` example in `.cursor/rules/spine-task-authoring.mdc`)

### Step 1: Package templates

- [ ] Copy the three rules byte-for-byte into `templates/cursor-rules/`
- [ ] `src/config/cursor-rules/install.mjs` exports `PACKAGED_CURSOR_RULES` (names + template paths) and `installCursorRules({ projectRoot, force, dryRun })` returning per-file `create | skip | overwrite`

### Step 2: CLI + doctor

- [ ] `spine rules install [--force] [--dry-run] [--json]` wired in `src/cli/rules.mjs`; after a write, runs the existing discover/sync path so `.spine/rules-manifest.json` includes the new rules
- [ ] `src/doctor/cursor-rules-drift.mjs`: for each packaged rule present in `.cursor/rules/`, warn (`ok: true, warning: true`) when content differs; suggestedCommand `spine rules install --force`; silent when absent
- [ ] Registered in `run-doctor-checks.mjs`; `bin/spine.mjs` help lists `rules install`

### Step 3: Tests

- [ ] Install into a temp project: creates 3 files; second run skips; `--force` overwrites; `--dry-run` writes nothing
- [ ] Drift advisory: identical → no warning; edited → warning; missing → no check
- [ ] Parity test: this repo's `.cursor/rules/<name>` equals `templates/cursor-rules/<name>` for all three (fails when they drift)

### Step 4: Testing & Verification

- [ ] Run lint and typecheck
- [ ] Run Contract `testCommand` — exit 0

### Step 5: Documentation & Delivery

- [ ] `docs/design/cursor-rules-discovery.md` documents `spine rules install`, the packaged rule list, and the drift advisory
- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/design/cursor-rules-discovery.md`

**Check If Affected:**
- `docs/adoption/bootstrap-checklist.md` — SP-966 owns; note in Discoveries

## Completion Criteria

- [ ] Three rules ship under `templates/cursor-rules/`
- [ ] `spine rules install` creates/skips/overwrites correctly and refreshes the manifest
- [ ] Doctor drift advisory is non-blocking
- [ ] Parity test guards repo copies vs packaged templates

## Git Commit Convention

- `feat(SP-957): complete Step N — description`
- `test(SP-957): description`

## Do NOT

- Edit `.cursor/rules/**` in this repo (parity test reads them; operator syncs if needed)
- Make the drift check fail doctor or preflight
- Package other `.cursor/rules/` files (language packs stay user-managed)
- Touch init code — SP-964 may call install later
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
