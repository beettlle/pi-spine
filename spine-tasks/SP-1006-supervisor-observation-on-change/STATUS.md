# SP-1006: Supervisor observations only on change plus heartbeat — Status

**Current Step:** Complete
**Status:** ✅ Complete — REVISE feedback addressed (final review 2026-12-27)
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 1
**Iteration:** 1
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `runSupervisorMonitorLoop` (upstream); record callers and risk
- [x] `wc -l src/batch/journal.mjs src/batch/supervisor-spawn.mjs` — journal is 499 lines; keep any journal.mjs change to a one-line pass-through and do not grow it past 500

Findings: `runSupervisorMonitorLoop` upstream risk LOW (exact epistemics); direct caller is the self-exec entry in `supervisor-spawn.mjs`, importers `src/batch/detached-run.mjs`, `src/batch/lifecycle.mjs`, `src/doctor/supervisor.mjs`. Secondary impacts: `appendJsonlLineSync` LOW (direct caller `appendJournalEvent`); `appendJournalEvent` **HIGH risk** (210 impacted, 104 direct callers) — change is a one-line additive pass-through (`fsync` option defaults true, so all existing callers keep fsync'd behavior); `fsync` added to journal META_KEYS so it never leaks into payloads. Note: this worktree is not in the GitNexus index; impact ran against the main-repo index (12 commits behind main) as best available.

---

### Step 1: Observation on change
**Status:** ✅ Complete

- [x] Unchanged idle ticks do not append duplicate observations
- [x] Diagnosis/phase/count changes still append
- [x] Heartbeat observation still appears on the configured interval
- [x] Advisory observations are not fsync'd; structural events still are

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Update `tests/batch/supervisor-spawn.test.mjs`: unchanged state → no duplicate observations
- [x] Run Contract `testCommand` — exit 0
- [x] `src/batch/journal.mjs` stays ≤ 500 lines (`wc -l`)

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| `appendJournalEvent` upstream impact is HIGH (210 impacted, 104 direct callers) | Change is a one-line additive pass-through: `fsync` option defaults true so every existing caller keeps fsync'd behavior; `fsync` added to META_KEYS so it never leaks into payloads. Scoped journal tests + contract suite verify. | `src/batch/journal.mjs`, `src/batch/journal-checksum.mjs` |
| This worktree is not in the GitNexus index and `.gitnexus/` is deny-listed (Do NOT #149) | Impact ran pre-edit against the main-repo index (12 commits behind main) as best available; post-commit `detect_changes` is not runnable against this lane — documented here instead. | STATUS.md |
| `resolveSupervisorPollIntervalMs` silently floors polls at 1000ms | First loop-test draft used `pollIntervalMs: 1`, which fell back to the 30s default (31s tests, no heartbeat window). Tests now use `pollIntervalMs: 1000` with flip timers sized to the real floor. | `tests/batch/supervisor-spawn.test.mjs` |
| `docs/adoption/operator-runbook.md` line 1107 said observations happen "Each poll" — false after this change | One-row truthful fix under advisory file scope; fuller operator docs remain owned by SP-1012. | `docs/adoption/operator-runbook.md` |
| `supervisor.started` payload gains `heartbeatTicks` | Additive field; no src consumer parses supervisor.started payload (grep-verified), mirrors existing `pollIntervalMs` field. | `src/batch/supervisor-spawn.mjs` |
| journal.mjs stays at 499 lines | Both changes are in-place one-line edits (META_KEYS + append call), zero line growth. | `src/batch/journal.mjs` |
| Final review returned REVISE: new `// @ts-nocheck` in `supervisor-observation-policy.mjs` violated `tests/arch/ts-nocheck-guard.test.mjs` | Fixed per feedback: directive removed, JSDoc params typed (`Record<string, any>`, typed state param); arch guard green, typecheck clean. `.DONE` recreated only after contract testCommand exit 0. | `src/batch/supervisor-observation-policy.mjs` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight | Impact LOW on runSupervisorMonitorLoop (callers: self-exec entry, detached-run, lifecycle, doctor/supervisor); HIGH noted on appendJournalEvent with additive mitigation; journal.mjs at 499 lines |
| 2026-12-27 | Step 1 implementation | New `supervisor-observation-policy.mjs` (heartbeat resolution, signature, emit decision); loop emits observation only on change/heartbeat with `fsync: false`; started/stopped/nudge untouched |
| 2026-12-27 | Step 2 verification | Contract testCommand exit 0 (lint, typecheck, 32 scoped tests); journal.mjs 499 lines |
| 2026-12-27 | REVISE fix | Removed `@ts-nocheck` from supervisor-observation-policy.mjs, typed JSDoc per final review; arch guard + contract testCommand re-run exit 0 |
