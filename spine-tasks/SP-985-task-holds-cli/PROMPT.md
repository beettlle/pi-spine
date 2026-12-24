# Task: SP-985 — Manual task holds (`spine tasks hold` / `release`)

**Created:** 2026-12-24
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** New operator state file and CLI subcommands. No planning effect yet (SP-987 consumes the holds). The file must be written atomically and parse failures must fail closed (treated as "holds unknown"), never as "no holds".
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1

## Mission

Partial #469 — Operator holds for stages with no tracker signal (device runs, hardware QA).

1. **Store** `src/tasks/holds.mjs`, persisted at `.spine/task-holds.json` (operator-local, gitignored):
   - File shape: `{ "version": 1, "holds": { "SP-356": { "reason": "device run", "heldAt": "<ISO>" } } }`.
   - `readTaskHolds(projectRoot)` → `{ ok: true, holds: Array<{ taskId, reason, heldAt }> }`; a missing file → `{ ok: true, holds: [] }`; unreadable or malformed → `{ ok: false, error }` (callers fail closed).
   - `holdTask(projectRoot, taskId, reason)` / `releaseTask(projectRoot, taskId)`: validate `taskId` with `TASK_ID_RE`, require a non-empty reason for hold, and write atomically (temp file + rename).
2. **CLI** in `bin/spine-tasks.mjs`: `spine tasks hold <ID> --reason "<text>"`, `spine tasks release <ID>`, `spine tasks holds` (list; `--json` supported). Unknown task folder → exit 1 with a clear error. Release of a task that is not held → exit 0 with "not held". Add the subcommands to the existing `spine help tasks` text.
3. **Journal:** when an active batch exists (`.spine/batch-state.json` with a batch ID), also append a `tasks.held` / `tasks.released` event (`appendJournalEvent` from `src/batch/journal.mjs`) with `{ taskId, reason }`. No active batch → file only.
4. **Ignore:** add `.spine/task-holds.json` to `.gitignore` next to the other `.spine/` runtime entries.

## Dependencies

- **None**

## Context to Read First

- `bin/spine-tasks.mjs` — `handleTasks` dispatch (L590 onward), `from-issue` flag parsing for CLI conventions, help text
- `src/batch/journal.mjs` — `appendJournalEvent`
- `src/tasks/packet/discover.mjs` — `TASK_ID_RE`, `discoverTasks`
- `.gitignore` — `.spine/` runtime block (L36–L43)

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/tasks/holds.mjs`
- `bin/spine-tasks.mjs`
- `.gitignore`
- `tests/tasks/holds.test.mjs`
- `tests/cli/spine-tasks-hold.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --test --test-reporter=dot tests/tasks/holds.test.mjs tests/cli/spine-tasks-hold.test.mjs` |
| fileScopeMustChange | `src/tasks/holds.mjs`, `bin/spine-tasks.mjs`, `.gitignore`, `tests/tasks/holds.test.mjs`, `tests/cli/spine-tasks-hold.test.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/batch/engine.mjs` |
| artifactsMustExist | `src/tasks/holds.mjs`, `tests/tasks/holds.test.mjs`, `tests/cli/spine-tasks-hold.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] GitNexus impact on `handleTasks` (upstream); record risk in STATUS

### Step 1: Store

- [ ] `readTaskHolds` / `holdTask` / `releaseTask` behave as specified, including fail-closed malformed reads and atomic writes

### Step 2: CLI and journal

- [ ] `hold`, `release`, `holds` (`--json`) work with the specified exit codes and help text
- [ ] Journal events appended only when an active batch exists
- [ ] `.spine/task-holds.json` is gitignored

### Step 3: Tests

- [ ] `tests/tasks/holds.test.mjs`: round-trip, missing file, malformed file, invalid ID, empty reason
- [ ] `tests/cli/spine-tasks-hold.test.mjs`: CLI hold → holds lists it → release removes it; unknown task exits 1; journal event written with a fixture active batch

### Step 4: Testing & Verification

- [ ] Run Contract `testCommand` — exit 0

### Step 5: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (operator docs land in SP-988)

**Check If Affected:**
- None

## Completion Criteria

- [ ] Operators can hold, release, and list holds from the CLI
- [ ] Holds persist in `.spine/task-holds.json`, gitignored, written atomically
- [ ] Journal records holds during an active batch
- [ ] Scoped tests green

## Git Commit Convention

- `feat(SP-985): complete Step N — description`
- `test(SP-985): description`

## Do NOT

- Make `spine plan` or `batch start` honor holds (SP-987)
- Write holds into `.spine/batch-state.json`
- Edit the repo's own `.spine/` files, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149)) — tests use temp project roots

## Amendments (Added During Execution)
