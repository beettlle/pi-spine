# Task: SP-939 — README core ideas, tables, status, and license

**Created:** 2026-12-11
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** After the new opener, the rest of the README still reads like an internal feature dump with a frozen v1.1.0 status and "MIT (intended)".
**Score:** 1/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Finish the `README.md` rewrite below the SP-938 landing block. Explain wave, lane/worktree, packet, review, gate, journal, and dashboard in plain language. Keep command tables short and point at `docs/QUICK-REFERENCE.md`. Put honest limits after the pitch. Fix Project status and License so they match `package.json` / `LICENSE` (no `v1.1.0`, no `MIT (intended)`). Follow `spine-tasks/_authoring/release-v2.41.0/readme-research.md`. Do not invent metrics.

## Dependencies

- **Task:** SP-938 (first-screen README must land first; same file)

## Context to Read First

- `Parent split: SP-938 — original M README rewrite; this task owns the remainder after the first screen`
- `spine-tasks/_authoring/release-v2.41.0/readme-research.md` — remainder outline
- `README.md` — post-SP-938 file
- `package.json` — current version and license
- `LICENSE`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `README.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `node -e "const s=require('fs').readFileSync('README.md','utf8'); if (s.includes('v1.1.0')) { console.error('README still has stale status text'); process.exit(1); } if (s.includes('MIT (intended)')) { console.error('README still has stale license text'); process.exit(1); }"` |
| fileScopeMustChange | `README.md` |
| fileScopeMustNotChange | `src/**`, `bin/**`, `docs/**` |
| artifactsMustExist | `README.md` |

## Steps

### Step 0: Preflight

- [ ] Confirm SP-938 first-screen content is present
- [ ] Locate remaining stale sections: Feature summary, How it works, Commands, Honest limits, Migrating, Project status, License

### Step 1: Remainder rewrite

- [ ] Explain core ideas in plain language: task packet, wave, lane/worktree, review, gate, journal, dashboard
- [ ] Keep CLI and slash-command tables as lookup, not the full manual; link `docs/QUICK-REFERENCE.md`
- [ ] Keep honest limits after the product explanation
- [ ] Keep Taskplane migration short; link bootstrap checklist
- [ ] Documentation map by audience (new user, operator, contributor)
- [ ] Replace Project status **v1.1.0** with current npm/git-tag status (badges preferred over a frozen sentence)
- [ ] License is MIT and links `LICENSE`; remove `MIT (intended)`
- [ ] Best-of-N is a one-line contributor note or dropped; it is a git-checkout script
- [ ] No invented metrics

### Step 2: Testing & Verification

- [ ] `rg -n 'v1\.1\.0|MIT \(intended\)' README.md` — no matches
- [ ] Confirm relative doc links in the README resolve to existing files
- [ ] `rg -l 'README.md' tests/` — run only hits that assert product README content; else record "no tests assert product README content"
- [ ] Run Contract `testCommand` (`true`) — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `README.md` — remainder sections, current status, MIT license *(also in File Scope)*

**Check If Affected:**
- `docs/INDEX.md` — SP-940
- `docs/README.md` — SP-940
- `docs/adoption/why-pi-spine.md` — only if a README link target is wrong; do not rewrite that page here

## Completion Criteria

- [ ] Lower half matches the research outline and stays scannable
- [ ] No `v1.1.0` and no `MIT (intended)`
- [ ] Contract verified

## Git Commit Convention

- `docs(SP-939): complete Step N — description`

## Do NOT

- Rewrite the SP-938 first-screen block except to fix a broken transition
- Edit `docs/INDEX.md` or `docs/README.md` (SP-940)
- Invent benchmarks or add CONTRIBUTING.md
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)

### Amendment 1 — 2026-12-12
**Issue:** SP-938 already changed `README.md` on `main`, so preflight warned `prelanded-file-scope`. Review Level 0 plus `testCommand: true` would let a worker pass contract without rewriting the remainder if must-change is treated as pre-landed.
**Resolution:** Keep `fileScopeMustChange: README.md` for the remainder rewrite. Replace `testCommand: true` with a Node check that fails while `v1.1.0` or `MIT (intended)` remain in `README.md`.
