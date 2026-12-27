# SP-1017: Incremental journal reader leaf — Status

**Current Step:** Step 2
**Status:** 🔄 In Progress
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
**Status:** ⬜ Not Started

- [ ] Parity test: incremental and full read return identical events across appends, truncation, and rotation
- [ ] Existing journal tests stay green
- [ ] Run Contract `testCommand` — exit 0
- [ ] `src/batch/journal.mjs` stays ≤ 500 lines

---

### Step 3: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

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

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight: GitNexus impact + line-cap check | HIGH risk recorded; 499 lines confirmed; leaf approach locked |
| 2026-12-27 | Step 1: leaf module written + manual parity sanity run across appends/torn-tail/truncation/rotation/corruption | All scenarios PARITY-OK |

---

[GitNexus: STATUS]
GitNexus Augment (1.6.13-rc.260)
[GitNexus] 5 related symbols found:

ANTHROPIC_OVERLOADED_STATUS (src/batch/provider-quota.mjs)

STATUS_JSON_PATTERN (src/batch/provider-quota.mjs)

STEP_STATUS_RE (src/tasks/packet/parse-status.mjs)

STATUS_TEMPLATE (tests/batch/contract-review.test.mjs)

DELIVERY_STATUS_PROMPT (tests/batch/contract-prelanded.test.mjs)
