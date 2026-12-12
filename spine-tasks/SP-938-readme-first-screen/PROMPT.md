# Task: SP-938 — README first screen, install, and quick start

**Created:** 2026-12-11
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** Strangers still cannot tell what pi-spine is or how to try it from the first screen.
**Score:** 1/8 — Blast radius: 1, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Rewrite the top of `README.md` so a stranger can answer what pi-spine is, who it is for, and how to try it without scrolling past jargon. Follow `spine-tasks/_authoring/release-v2.41.0/readme-research.md`. Replace the current opening through Quick start. Leave the lower half (core ideas, command tables, limits, migration, docs map, status, license) for SP-939. Do not invent metrics, screenshots, or a CONTRIBUTING program.

## Dependencies

- **None**

## Context to Read First

- `spine-tasks/_authoring/release-v2.41.0/readme-research.md` — rewrite contract
- `README.md` — current opening through Quick start
- `package.json` — version, engines, license, homepage
- `LICENSE` — MIT text exists
- `docs/adoption/why-pi-spine.md` — positioning link target
- `Parent split: SP-938 — original M README rewrite; this task owns the first screen`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `README.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `README.md` |
| fileScopeMustNotChange | `src/**`, `bin/**`, `docs/**` |
| artifactsMustExist | `README.md` |

## Steps

### Step 0: Preflight

- [ ] Read the research outline and the current README opening
- [ ] Confirm npm/package version is 2.40.0 and `LICENSE` is MIT

### Step 1: First-screen rewrite

- [ ] Open with title, one-sentence value line, and 3–5 functional badges (CI, npm version, MIT license, Node `>=22.19.0`)
- [ ] Add a short pitch: lost context, parallel collisions, opaque resume, merge without evidence
- [ ] Say who it is for and who should stay on plain pi or Taskplane; link `docs/adoption/why-pi-spine.md`
- [ ] Put install (`pi install npm:pi-spine` and `npm install -g pi-spine`) and the prerequisites table on the first screen path
- [ ] Rewrite Quick start as five copy-paste steps with expected results (`spine doctor`, `spine preflight`, `spine plan`, `spine batch start`, `spine status --diagnose`, gate + integrate)
- [ ] Keep commands in `bash` fences; do not leave the old Taskplane/Babysitter/pi-conductor opener as the lead

### Step 2: Testing & Verification

- [ ] `rg -n 'Orchestration spine for long-running pi development' README.md` — the old lead sentence is gone or no longer the first pitch
- [ ] Confirm install commands appear before any long command-reference tables
- [ ] `rg -l 'README.md' tests/` — run only hits that assert product README content; if hits are fixture File Scope strings only, record "no tests assert product README content"
- [ ] Run Contract `testCommand` (`true`) — exit 0

### Step 3: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `README.md` — first screen, badges, pitch, audience, install, quick start *(also in File Scope)*

**Check If Affected:**
- `docs/INDEX.md` — SP-940 will sync navigation after the full rewrite
- `docs/README.md` — SP-940

## Completion Criteria

- [ ] First screen answers what / who / how
- [ ] Install and quick start are copy-pasteable and match current CLI names
- [ ] Lower-half sections remain for SP-939
- [ ] Contract verified

## Git Commit Convention

- `docs(SP-938): complete Step N — description`

## Do NOT

- Rewrite the lower half of the README (SP-939)
- Edit `docs/INDEX.md` or `docs/README.md` (SP-940)
- Invent benchmarks, GIFs, star counts, or a CONTRIBUTING file
- Return to the pre-SP-302 618-line operator manual
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments (Added During Execution)
