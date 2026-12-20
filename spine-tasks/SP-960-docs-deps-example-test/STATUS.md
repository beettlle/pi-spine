# SP-960: docs dependencies.json example contract test — Status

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

- [x] Candidate block count recorded
- [x] SP-954 landed

---

### Step 1: Guard test
**Status:** ✅ Complete

- [x] Scans four roots with documented exclusions
- [x] Extracts candidates; skips labeled counter-examples
- [x] Asserts v1 shape with file:line messages
- [x] Self-test rejects edges and bare-map samples

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Lint green
- [x] Contract testCommand exit 0
- [x] Out-of-scope failing docs recorded as Blockers (if any) — none

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged
- [x] `.DONE` created

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Candidate `dependencies.json` example blocks: 3 — `.cursor/rules/spine-task-authoring.mdc:121`, `skills/create-spine-tasks/SKILL.md:472`, `templates/cursor-rules/spine-task-authoring.mdc:121`; all valid v1 after SP-954 | Recorded (Step 0) | four doc roots scan |
| `docs/release/**` contains zero ```json fences — no historical-manifest exclusion needed, so the guard does not special-case it | Recorded (Step 1) | tests/arch/docs-dependencies-json-examples.test.mjs |
| `TASK_ID_RE` imported from `src/tasks/packet/discover.mjs` and shape rules mirror `checkDependenciesJson`, so guard and engine cannot drift independently | Recorded (Step 1) | tests/arch/docs-dependencies-json-examples.test.mjs |
| `tests/arch/*.test.mjs` confirmed already in `npm test` glob — no package.json edit (per Do NOT) | Recorded (Step 2) | package.json:37 |
| GitNexus `detect-changes` unavailable in this worktree (no `.gitnexus/run.cjs`); diff verified manually as one new test file + task STATUS only, no src/bin/config changes | Recorded (Step 2) | git status |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-18 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-20 | Step 0 preflight: 4-root scan + SP-954 check | 3 candidate blocks, all v1; SP-954 landed (`.DONE` present, commits 12e6fe4c/7558bd51/33a92dfc) |
| 2026-12-20 | Step 1 guard test written | 7 tests: repo scan + edges/bare-map/invalid-ID rejections + counter-example skip + file:line message check |
| 2026-12-20 | Step 2 verification | lint exit 0; Contract testCommand exit 0 (7 pass); no out-of-scope failing docs |

---

## Blockers

*None*

---

## Notes

*Reserved for execution notes*
