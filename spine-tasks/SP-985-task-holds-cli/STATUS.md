# SP-985: Manual task holds (`spine tasks hold` / `release`) — Status

**Current Step:** Complete
**Status:** ✅ All Steps Complete
**Last Updated:** 2026-12-24
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `handleTasks` (upstream); record risk in STATUS

**Risk record:** index `risk: UNKNOWN` — this worktree is not indexed and the main-repo index is 21 commits behind, so `handleTasks` was unresolvable there. Confirmed callers by text search per standing orders: only `bin/spine.mjs:174` (`spine tasks` router) and the `isCliEntrypoint` guard in `bin/spine-tasks.mjs`. Change is additive (new subcommand branches inside `handleTasks`); existing branches untouched → low blast radius.

---

### Step 1: Store
**Status:** ✅ Complete

- [x] `readTaskHolds` / `holdTask` / `releaseTask` behave as specified, including fail-closed malformed reads and atomic writes

---

### Step 2: CLI and journal
**Status:** ✅ Complete

- [x] `hold`, `release`, `holds` (`--json`) work with the specified exit codes and help text
- [x] Journal events appended only when an active batch exists
- [x] `.spine/task-holds.json` is gitignored

---

### Step 3: Tests
**Status:** ✅ Complete

- [x] `tests/tasks/holds.test.mjs`: round-trip, missing file, malformed file, invalid ID, empty reason
- [x] `tests/cli/spine-tasks-hold.test.mjs`: CLI hold → holds lists it → release removes it; unknown task exits 1; journal event written with a fixture active batch

---

### Step 4: Testing & Verification
**Status:** ✅ Complete

- [x] Run Contract `testCommand` — exit 0

**Evidence:** `npm run lint` (0 warnings), `npm run typecheck` (both tsconfig projects clean), `SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/tasks/holds.test.mjs tests/cli/spine-tasks-hold.test.mjs` → 21/21 pass, exit 0. Run in foreground in-session.

---

### Step 5: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| `handleTasks` upstream callers verified by text search (index `risk: UNKNOWN`, worktree unindexed / main index 21 commits behind): only `bin/spine.mjs:174` + own entrypoint guard | Recorded (Step 0 risk) | `STATUS.md` Step 0 |
| Dev-phase silent-failure bug: handlers called async runners without `await`, so `writeCommandResult` saw a Promise and `process.exit(undefined)` exited 0 with no output and no write | Fixed (await in all three handlers; dispatch awaits) | `bin/spine-tasks.mjs` L741–L835 |
| Re-holding a held task preserves the original `heldAt` (hold start) and updates `reason` | Design choice, spec allows; covered by test | `src/tasks/holds.mjs` `holdTask` |
| Journal append failure does not fail hold/release (state already applied); outcome reported in output (`Journal: …` / `Warning: journal append failed …`) | Design choice; covered by tests | `src/tasks/holds.mjs` `journalHoldEvent` |
| Hand-written minimal `spine-config.json` fails `loadSpineConfig` (`project`, `baseBranch`, `testing`, `agents`, `lanes`, `gates` required) — CLI tests must fixture via `initGitRepo` (`runInit`) like existing CLI suites | Test-fixture convention | `tests/cli/spine-tasks-hold.test.mjs` |
| Gap for follow-up: `src/init/gitignore.mjs` `SPINE_GITIGNORE_ENTRIES` (init template for new projects) does not include `.spine/task-holds.json` — PROMPT Ignore step targets the repo `.gitignore` only; init template is out of File Scope | Out of scope; candidate for SP-988 (operator docs) or a follow-up task | `src/init/gitignore.mjs` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-26 | Step 0: GitNexus impact `handleTasks` upstream (UNKNOWN → text-verified) | Low risk recorded |
| 2026-12-26 | Step 1: `src/tasks/holds.mjs` store | Fail-closed reads, atomic writes; smoke-verified |
| 2026-12-26 | Step 2: CLI `hold`/`release`/`holds`, journal wiring, `.gitignore` entry | All exit codes verified in fixture |
| 2026-12-26 | Step 3: `tests/tasks/holds.test.mjs` + `tests/cli/spine-tasks-hold.test.mjs` | 21/21 pass |
| 2026-12-26 | Step 4: Contract `testCommand` foreground | exit 0 |
| 2026-12-26 | Step 5: STATUS discoveries logged; `.DONE` created | Complete |
