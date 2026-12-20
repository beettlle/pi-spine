# SP-961: release notes and repo hygiene — Status

**Current Step:** Step 4
**Status:** 🟡 In Progress
**Last Updated:** 2026-12-18
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] v2.42.0 release body confirmed empty — `gh release view v2.42.0 --json body` → `{"body":"**Full Changelog**: https://github.com/beettlle/pi-spine/compare/v2.41.0...v2.42.0"}` (only a changelog link)
- [x] `test.txt` tracked and unreferenced — `git ls-files test.txt` returns it (contents: `test`); `rg -n 'test\.txt'` matches are all fixture filenames inside `tests/` (e.g. `src/review-tool-test.txt`, temp-repo `test.txt` written by execution-only fixtures), none reference the tracked root file

---

### Step 1: Notes generator
**Status:** ✅ Complete

- [x] Pure `buildReleaseNotes` + git CLI (argv, no shell) — `scripts/release-notes.mjs` exports `buildReleaseNotes(commits, { tag, previousTag })`, `parseCommits(raw)`, `runCli(argv)`; all git calls are `execFileSync("git", [args...])` (argv array, no shell)
- [x] Grouping and task-ID collapse — feat/fix/docs sections; per-section Map collapses each `SP-###` to one bullet using the first subject in `git log` order; non-task commits listed individually; skips merge / `.DONE` / `STATUS` / remediation / non-conventional subjects
- [x] Markdown output; missing tag errors — verified against real repo tags: `node scripts/release-notes.mjs v2.42.0` renders grouped notes from v2.41.0..v2.42.0; `v9.9.9` → stderr `tag "v9.9.9" does not exist in this repository`, exit 1

---

### Step 2: Wire workflow + hygiene
**Status:** ✅ Complete

- [x] `release.yml` uses `--notes-file` — "Create GitHub Release" now runs `node scripts/release-notes.mjs "$TAG" > release-notes.md` then `gh release create "$TAG" --title "pi-spine $TAG" --notes-file release-notes.md --generate-notes`; publish/stage/OIDC steps untouched
- [x] `test.txt` removed — `git rm test.txt` (was tracked, unreferenced; see Step 0)
- [x] `npm-publish.md` updated — tag-triggered flow step 4 documents `scripts/release-notes.mjs` grouped notes + `--notes-file` + `fetch-depth: 0` rationale ([#444](https://github.com/beettlle/pi-spine/issues/444))
- [x] Lint covers new script — `npm run lint` = `eslint --max-warnings 0 src bin tests scripts` and `eslint.config.js` `files:` includes `scripts/**/*.mjs`

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] `tests/release-notes.test.mjs` cases — 10 tests: section grouping + skip rules (chore/merge/`.DONE`/STATUS/remediation/non-conventional), task-ID collapse (first subject wins, non-task individual), empty-section omission, `Closes #N` extraction/dedup/sort, empty-range title-only output, `parseCommits` record/field parsing, empty-tag rejection, CLI missing-tag exit 1 + clear stderr, CLI usage exit 1, CLI happy path against a real temp git repo (two `v*` tags)
- [x] Lint green — `npm run lint` exit 0
- [x] Contract testCommand exit 0 — `npm run lint && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/release-notes.test.mjs` → `..........` (10/10 pass), exit 0

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md — see Discoveries table
- [x] `.DONE` created

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| `release.yml` checkout needed `fetch-depth: 0` — without full history/tags `git log <prev>..<tag>` fails on the default shallow checkout | Added to the Checkout step (not a publish/stage/OIDC step; Do NOT list untouched) | `.github/workflows/release.yml` |
| `fix(SP-951): complete REVISE — …` commits survive the remediation filter when the subject describes real code work without the word "remediation" (e.g. helper extraction); subjects containing "remediation" are skipped | Accepted — those subjects name shipped code changes, not bookkeeping | `scripts/release-notes.mjs` `classifyCommit` |
| `skills/spine-release-operator/SKILL.md` Phase 6 (publish) could mention eyeballing the generated grouped notes after `gh release create` now that they come from `scripts/release-notes.mjs` | Noted only, per PROMPT (Check If Affected) — no skill edit | Discoveries |
| CLI fixture teardown initially used raw `rmSync`, hitting the known git-ai/scanner `ENOTEMPTY` race | Switched to shared `destroyGitRepo` (SP-685 pattern, `tests/helpers/git-fixture.mjs`) | `tests/release-notes.test.mjs` |
| First CLI test tagged the feat commit itself as `v2.41.0`, so the exclusive range `v2.41.0..v2.42.0` excluded it from the notes | Fixed: tag sits on a baseline seed commit before the feature work | `tests/release-notes.test.mjs` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-20 | Step 0 preflight | v2.42.0 body = changelog link only; `test.txt` tracked + unreferenced |
| 2026-12-20 | Step 1 | `scripts/release-notes.mjs` + `tests/release-notes.test.mjs`; smoke-tested against real v2.41.0..v2.42.0 history |
| 2026-12-20 | Step 2 | `release.yml` `--notes-file` wiring (+ `fetch-depth: 0`), `test.txt` removed, `npm-publish.md` updated, lint coverage confirmed |
| 2026-12-20 | Step 3 | Lint exit 0; Contract testCommand exit 0 (10/10 tests) |
| 2026-12-20 | Step 4 | Discoveries logged; `.DONE` created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
