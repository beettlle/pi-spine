# SP-990: `spine wait --until` group aliases — Status

**Current Step:** Complete
**Status:** ✅ All Steps Complete
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `parseUntilDiagnoses` and `parseWaitArgs` (upstream); record callers in STATUS
- [x] Check each group member against `VALID_UNTIL_DIAGNOSES`; record any missing names in STATUS

---

### Step 1: Group expansion
**Status:** ✅ Complete

- [x] `WAIT_UNTIL_GROUPS` and `WAIT_UNTIL_STEADY_STATES` exported; `@any` computed by subtraction
- [x] `parseUntilDiagnoses` expands `@` tokens, rejects unknown groups with the list of valid groups, and keeps plain-name validation unchanged
- [x] `formatValidWaitUntilDiagnoses` and the `bin/spine-cli/wait.mjs` usage string mention the groups

---

### Step 2: Raw-token display
**Status:** ✅ Complete

- [x] `parseWaitArgs` returns the raw tokens; banner, timeout, and interrupt lines show them (for example `Waiting for @any`)

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] `tests/cli/spine-wait-groups.test.mjs`: every `VALID_UNTIL_DIAGNOSES` entry is in `@any` or `WAIT_UNTIL_STEADY_STATES`; each group expands to exactly its members; groups and plain names mix and dedupe; unknown `@foo` is rejected with the valid-group list; `@any` does not match `running` or `engine_still_running`; `@recovery` still holds `needs_retry` while a sibling lane is live; the banner shows the raw tokens
- [x] Run Contract `testCommand` — exit 0

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus impact `parseUntilDiagnoses` (upstream): LOW risk; direct caller `parseWaitArgs` (src/cli/wait.mjs). Also called directly by tests/cli/wait.test.mjs + tests/cli/spine-wait-diagnosis.test.mjs; re-exported via src/cli/wait.mjs and bin/spine-wait.mjs. | informational | STATUS.md |
| GitNexus impact `parseWaitArgs` (upstream): UNKNOWN (no graph edges — reference-class callers). Text search confirms callers: bin/spine-cli/wait.mjs:11 (dynamic import) and tests/cli/wait.test.mjs. Change is additive (new `untilTokens` field; tests assert field-by-field, not whole-object). | informational | STATUS.md |
| Group membership audit vs `VALID_UNTIL_DIAGNOSES` (19 taxonomy + 3 pseudo = 22 entries): every member of `@done`, `@recovery`, `@gate`, `@paused` exists on current main — no drops needed. `@any` = 22 − {running, engine_still_running} = 20 entries, computed by subtraction in code. | informational | STATUS.md |
| `formatValidWaitUntilDiagnoses` has no exact-string assertions in tests (only /Unknown diagnosis/ regex); safe to append the groups segment. Banner/timeout/interrupt tests pin output via fallback path (no `untilLabel` passed), so an optional label keeps them green. | informational | STATUS.md |
| Implementation: `parseUntilSelection(raw)` returns `{tokens, diagnoses}` (single validation path); `parseUntilDiagnoses` delegates to it so existing callers/tests are unchanged. `runSpineWait` gains optional `untilLabel`; `formatWaitBanner`/timeout/interrupt lines use the label, falling back to the sorted set (#286 output preserved). `WAIT_UNTIL_GROUPS` frozen, member sets frozen, `@any` computed by subtraction at module load. | informational | src/cli/spine-wait.mjs, src/cli/wait.mjs, bin/spine-cli/wait.mjs |
| GitNexus `detect_changes` after edits: 12 changed symbols, all inside the two in-scope CLI files (line-offset touches only; no behavioral change to pseudo-derive/match helpers); `affected_processes: []`; `partial: true` (worktree not separately indexed — blast radius pre-verified via impact in Step 0 and by the scoped suites incl. #375/#252 regressions). | informational | STATUS.md |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight: GitNexus impact (parseUntilDiagnoses LOW, parseWaitArgs UNKNOWN→text-search confirmed), group membership audit | no missing members |
| 2026-12-27 | Steps 1–3 implemented + tests; Contract testCommand lint+typecheck+4 suites | exit 0 |
| 2026-12-27 | Step 4: no docs/skills updates required (SP-991 owns docs); completion criteria verified | .DONE |
