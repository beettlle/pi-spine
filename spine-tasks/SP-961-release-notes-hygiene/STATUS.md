# SP-961: release notes and repo hygiene — Status

**Current Step:** Step 3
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
**Status:** ⬜ Not Started

- [ ] `tests/release-notes.test.mjs` cases
- [ ] Lint green
- [ ] Contract testCommand exit 0

---

### Step 4: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged
- [ ] `.DONE` created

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

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
