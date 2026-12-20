# Task: SP-961 — release notes and repo hygiene

**Created:** 2026-12-18
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Every GitHub release since at least v2.35.0 contains only a "Full Changelog" link. `release.yml` uses `gh release create --generate-notes`, which lists merged PRs, but pi-spine lands work on `main` through spine integrate (no PRs), so users cannot see what changed. A stray tracked `test.txt` sits in the repo root.
**Score:** 2/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 0

## Mission

Closes #444 — Generate useful release notes from commit history. Add `scripts/release-notes.mjs <tag>` that finds the previous `v*` tag and groups conventional commits in the range into Features (`feat`), Fixes (`fix`), and Docs (`docs`). It skips `chore`, `merge`, `.DONE`, STATUS, and remediation-only commits, collapses entries per task ID (`SP-###`), and lists `Closes #N` issue links found in commit bodies. `release.yml` writes this to a file and passes `--notes-file` alongside `--generate-notes`. Also remove the tracked stray `test.txt`.

## Dependencies

- **None**

## Context to Read First

- `.github/workflows/release.yml` — "Create GitHub Release" step (~line 151)
- `git log --oneline v2.41.0..v2.42.0` — real commit subjects to design grouping
- `docs/release/npm-publish.md`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `scripts/release-notes.mjs`
- `tests/release-notes.test.mjs`
- `.github/workflows/release.yml`
- `docs/release/npm-publish.md`
- `test.txt`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/release-notes.test.mjs` |
| fileScopeMustChange | `scripts/release-notes.mjs`, `tests/release-notes.test.mjs`, `.github/workflows/release.yml`, `docs/release/npm-publish.md` |
| fileScopeMustNotChange | `src/**`, `package.json` |
| artifactsMustExist | `scripts/release-notes.mjs` |

## Steps

### Step 0: Preflight

- [ ] Confirm `gh release view v2.42.0 --json body` is only a changelog link (record in STATUS)
- [ ] Confirm `test.txt` is tracked and unreferenced: `rg -n 'test\.txt' --glob '!node_modules'`

### Step 1: Notes generator

- [ ] `scripts/release-notes.mjs` exports a pure `buildReleaseNotes(commits, { tag, previousTag })` and a CLI that reads `git log` with `execFileSync` (argv array, no shell)
- [ ] Groups by type; one bullet per task ID using the first `feat`/`fix` subject; non-task commits listed individually
- [ ] Output is markdown; empty sections omitted; exit 1 with a clear error when the tag does not exist

### Step 2: Wire workflow + hygiene

- [ ] `release.yml` runs `node scripts/release-notes.mjs "$TAG" > release-notes.md` and passes `--notes-file release-notes.md` with `--generate-notes`
- [ ] `git rm test.txt`
- [ ] `docs/release/npm-publish.md` notes that release notes come from `scripts/release-notes.mjs`
- [ ] Confirm `scripts/` lint covers the new file (`npm run lint` includes `scripts`)

### Step 3: Testing & Verification

- [ ] `tests/release-notes.test.mjs` covers grouping, task-ID collapse, skipped chore/merge/.DONE commits, `Closes #N` extraction, empty-range output
- [ ] Run lint
- [ ] Run Contract `testCommand` — exit 0

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/release/npm-publish.md`

**Check If Affected:**
- `skills/spine-release-operator/SKILL.md` — note in Discoveries if Phase 6 should mention reviewing generated notes

## Completion Criteria

- [ ] Release workflow publishes grouped notes from commits
- [ ] `test.txt` removed
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-961): complete Step N — description`
- `chore(SP-961): remove stray test.txt`

## Do NOT

- Change publish/stage/OIDC steps in `release.yml`
- Edit `package.json`
- Rewrite existing GitHub releases
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
