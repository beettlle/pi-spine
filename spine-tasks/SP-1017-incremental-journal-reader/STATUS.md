# SP-1017: Incremental journal reader leaf — Status

**Current Step:** Complete
**Status:** ✅ Complete
**Last Updated:** 2026-12-27
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `readJournalEvents` (upstream); record **HIGH** risk, 32 direct callers, 116 impacted, and lower-bound epistemic in STATUS
- [x] `wc -l src/batch/journal.mjs` — 499; leaf module required

---

### Step 1: Incremental reader
**Status:** ✅ Complete

- [x] Incremental reader parses only new bytes; full re-read on shrink or inode change
- [x] Incremental results match a full `readJournalEvents` for the same file

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Parity test: incremental and full read return identical events across appends, truncation, and rotation
- [x] Existing journal tests stay green
- [x] Run Contract `testCommand` — exit 0
- [x] `src/batch/journal.mjs` stays ≤ 500 lines

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus impact (upstream, d=3) for `readJournalEvents`: authoritative candidate `Function:src/batch/journal.mjs:readJournalEvents` — **risk HIGH**, 33 direct callers, 117 impacted (packet said 32/116 — index drifted +1 since packet write; epistemic lower-bound confirmed). 7 other name matches are test-local helpers with risk UNKNOWN (no resolvable callers), not the hub. | Recorded; HIGH risk honored — no changes to `journal.mjs` itself, leaf module only | GitNexus impact, Step 0 |
| `wc -l src/batch/journal.mjs` = **499** (≤ 500 cap, zero headroom) → incremental reader must be a leaf that imports from `journal.mjs`, never the reverse | Confirmed; new leaf `src/batch/journal-incremental.mjs` imports `journalPath` + `parseJournalLines` from `journal.mjs` so per-line parse semantics (checksum verify, torn-line skip, legacy normalize) are bit-identical to a full read | Step 0 |
| Arch guard `tests/arch/ts-nocheck-guard.test.mjs`: new `src/` modules must NOT carry `@ts-nocheck` (allowlist frozen); `tsconfig.batch.json` checkJs covers only 4 declared hot paths, so the leaf needs no tsconfig registration | Leaf written fully JSDoc-typed, no `@ts-nocheck` | Step 1 |
| `parseJournalLines` byte-offset accounting overshoots by 1 when content ends with `\n` (trailing `""` split piece adds +1), so incremental reader tracks consumed bytes itself via Buffers instead of reusing its internal counter; `skippedLines` metadata is still emitted with file-absolute `lineNumber`/`byteOffset` for diagnosis parity | Handled in leaf design | Step 1 |
| Dependency SP-1006 already landed on this lane (commit 2f87dbc2); `appendJsonlLineSync` torn-tail isolation (`appendNewlineIfTornTail`) shapes the torn-tail parity scenarios | Noted for tests | Step 0 |
| Leaf implemented: `readJournalEventsIncremental(projectRoot, batchId)` + `readJournalFileIncremental(filePath)` core; per-file state = byteOffset + lineCount + torn-tail Buffer + events; full re-read on missing / shrunk-below-consumed / dev-or-ino change; chunk parse via `parseJournalLines` for identical per-line semantics; `getIncrementalJournalState` exposes `bytesParsed` so tests can prove parse cost tracks new bytes only | Done | `src/batch/journal-incremental.mjs` |
| Manual sanity run (`/tmp/spine-sanity-1017.mjs`): parity OK after 1/3 appends, torn tail (36 bytes buffered, then completed), truncation to 2 lines, rotation (inode 985249773→985249774, new file larger so only inode detects), corrupt lines (skippedLines metadata file-absolute parity true), missing-file reset, recreate | All parity checks pass | Step 1 |
| `appendJournalEvent` places `taskId` at event top level (it is a META_KEY), not inside `payload` — first test draft asserted `payload.taskId` and failed; fixed to top-level | Fixed in test | Step 2 |
| Formal suite `tests/batch/journal-incremental.test.mjs`: 12 tests — appends parity; parse-cost proof (`bytesParsed === file size` after every incremental read; a re-parse-everything reader would overshoot); truncation; rotation via new inode; missing/recreate; torn tail buffered then completed via `appendJournalEvent` isolation; valid line split mid-UTF-8-codepoint completing across reads; corrupt lines (json_parse_error + checksum_mismatch) with skippedLines byte-absolute parity vs full parse; legacy-line normalization across chunk boundary; per-path state isolation; scoped/global cache clear; empty file; direct-path API | 12/12 pass | Step 2 |
| Contract `testCommand` run in foreground: `npm run lint` clean, `npm run typecheck` (both tsconfigs) clean, `node --test --test-reporter=dot` on the three journal suites → 37 tests, 0 failures, **exit 0** | Verified with output | Step 2 |
| `gitnexus_detect_changes(scope: all)` twice → 0 changed symbols; `git diff HEAD` empty (no tracked file modified) so the zero is genuine — only new leaf files added, no inbound edges (SP-1018 owns wiring) | Clean graph change check | Step 2 |
| `docs/adoption/operator-runbook.md` checked: reader is not wired into reconcile/supervisor ticks until SP-1018, so operator-facing journal behavior is unchanged this task → no runbook edit (operator docs land in SP-1012) | No change needed | Step 3 |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight: GitNexus impact + line-cap check | HIGH risk recorded; 499 lines confirmed; leaf approach locked |
| 2026-12-27 | Step 1: leaf module written + manual parity sanity run across appends/torn-tail/truncation/rotation/corruption | All scenarios PARITY-OK |
| 2026-12-27 | Step 2: 12-test parity suite + Contract testCommand | lint clean, typecheck clean, 37 tests pass, exit 0; detect_changes clean |
| 2026-12-27 | Step 3: docs checked (runbook unaffected until SP-1018), final Contract re-run at final tree, .DONE | Exit 0 re-confirmed; task complete |

---

[GitNexus: STATUS]
GitNexus Augment (1.6.13-rc.260)
[GitNexus] 5 related symbols found:

ANTHROPIC_OVERLOADED_STATUS (src/batch/provider-quota.mjs)

STATUS_JSON_PATTERN (src/batch/provider-quota.mjs)

STEP_STATUS_RE (src/tasks/packet/parse-status.mjs)

STATUS_TEMPLATE (tests/batch/contract-review.test.mjs)

DELIVERY_STATUS_PROMPT (tests/batch/contract-prelanded.test.mjs)
