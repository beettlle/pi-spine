# SP-912: Advisory salvage — bounded WIP auto-commit — Status

**Current Step:** Complete
**Status:** ✅ Done (REVISE iteration 1 addressed)
**Last Updated:** 2026-12-04
**Review Level:** 2
**Review Counter:** 1
**Iteration:** 1
**Size:** S

---

### Step 0: Preflight (required before any edit)
**Status:** ✅ Complete

- [x] Read salvage functions
- [x] Record `resolveScopedDirtyPaths` result for empty list in Discoveries
- [x] Read existing salvage tests

---

### Step 1: Bounded advisory auto-commit
**Status:** ✅ Complete

- [x] `resolveSalvageConfig` carries `fileScopeMode`
- [x] Advisory + empty scope → `advisory_scope_unbounded`, no staging

---

### Step 2: Advisory inspection with empty scope
**Status:** ✅ Complete

- [x] Dirty paths reported; `review_unbounded_wip` recommended

---

### Step 3: Journal and evidence
**Status:** ✅ Complete

- [x] Refusal through existing `lane.salvage_commit` event

---

### Step 4: Tests
**Status:** ✅ Complete

- [x] `tests/batch/file-scope-advisory-salvage.test.mjs` green
- [x] Existing salvage tests green

---

### Step 5: Testing & Verification
**Status:** ✅ Complete

- [x] Lint, Contract `testCommand`

---

### Step 6: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged
- [x] `.DONE` created

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|
| 1 | Plan | 0 | APPROVE | `.reviews/0-20261205T004110.md` |
| 2 | Final | 6 | REVISE → addressed | `.reviews/6-20261205T004129.md` |

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| `resolveScopedDirtyPaths` with an empty scope-prefix list returns `[]` — porcelain is read but every dirty path is dropped. Today, empty File Scope ⇒ inspection reports "no changes" for out-of-scope-only WIP and auto-commit has nothing to stage (#399 silent-drop risk). A task folder inside the worktree still bounds salvage when only the scope list is empty. | Fixed by SP-912 advisory worktree-wide scan | `src/batch/heartbeat.mjs:118-155` |
| Existing salvage tests scope cases: scoped commit excludes out-of-scope files; no `autoCommitOnStall` ⇒ no commit/event; refusal reasons `merge_in_progress`, `index_conflicts`, `hook_or_commit_failed`; retry retains salvage commit; inspection counts file-scope + task-folder dirt and excludes worker-usage.json (#380); evidence written atomically; engine stall ⇒ `lane.salvage_inspection` precedes `task.failed` + reconcile hint. | Preserved; Contract reruns both suites | `tests/batch/salvage-auto-commit.test.mjs`, `tests/batch/salvage-inspect.test.mjs` |
| Impact analysis (GitNexus): `attemptScopedSalvageCommit`/`inspectLaneSalvage` upstream risk LOW; sole production caller is `recordTaskFailureSalvage` (`engine-lanes.mjs:338`, `resume.mjs:264`, `resume-multi-lanes.mjs:325`), which already receives `config` — deriving `fileScopeMode` inside `resolveSalvageConfig` keeps call sites unchanged. | New params defaulted; no caller edits | `src/batch/salvage.mjs` |
| `attemptScopedSalvageCommit` receives pre-scoped `dirtyPaths` only and cannot see scope emptiness; advisory refusal needs the raw scope, so it gains a `fileScopePaths` param (strict callers unaffected). | Implemented (Step 1) | `src/batch/salvage.mjs` |
| `resolveScopedDirtyPaths` cannot express "everything except task folder" (empty-string prefix is skipped, no wildcard prefix matches all porcelain paths). Advisory empty-scope inspection scans porcelain in salvage.mjs mirroring heartbeat parsing; sidecar exclusion reuses exported `isWorkerUsageSidecarPath` (import only — heartbeat.mjs unedited). | Implemented (Step 2) | `src/batch/salvage.mjs`, `src/batch/worker-usage-sidecar.mjs` |
| Plain `git status --porcelain` collapses fully-untracked directories to the topmost parent (`?? spine-tasks/`), defeating the task-folder exclusion; the advisory scan uses `--porcelain -uall` so untracked files are listed individually. Scoped (heartbeat) path untouched. | Implemented (Step 2/4) | `src/batch/salvage.mjs` |
| The `salvage-inspect` test `startBatch worker failure with dirty scoped file…` fails in ANY worker session because `SPINE_IS_WORKER=1` triggers the SP-482 nested-batch guard in `startBatch` (verified failing on base commit before SP-912 changes; `result.batchId` undefined ⇒ `readJournalEvents` TypeError). Post-integrate `release:check` runs outside a worker and is unaffected. Contract executed here as `env -u SPINE_IS_WORKER <testCommand>` — same command, guard-neutralized for the in-worker run; exit 0. | Environmental, not a code regression | `tests/batch/salvage-inspect.test.mjs:242`, `src/batch/engine.mjs` (SP-482 guard) |
| Final review REVISE (iteration 1): raw `fs.rmSync` teardown in two advisory tests threw `ENOTEMPTY` on macOS (git handles unlinked); converted both tests to async + `await destroyGitRepo(worktree)` (SP-685 hardening). Porcelain-parse typo `line[2] === '"'` → `line[2] === " "` for `heartbeat.mjs:146` parity (verified single caller `inspectLaneSalvage`; GitNexus index predates the function, risk assessed by text search per UNKNOWN policy). Added parity test (`M` column-2-space line, quoted unicode path, staged rename). | Fixed | `.reviews/6-20261205T004129.md`, `src/batch/salvage.mjs:213`, `tests/batch/file-scope-advisory-salvage.test.mjs` |
| Parity test surfaced a scoping-layer divergence (documented, not fixed — heartbeat is out of scope): heartbeat's `inScope` prefix filter can never match quoted porcelain paths (`"assets/…` fails the `assets/` prefix test), so `resolveScopedDirtyPaths` silently drops quoted paths under any scope; advisory empty-scope inspection has no prefix filter and lists them verbatim. Parity assertion compares unquoted entries; quoted-path listing asserted on the advisory side. | Documented in test comment + discovery | `tests/batch/file-scope-advisory-salvage.test.mjs` (parity test) |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-04 | Task staged | PROMPT.md and STATUS.md created; Review Level raised 1 → 2 on plan review |
| 2026-12-04 | Step 0 preflight | Salvage functions, heartbeat `resolveScopedDirtyPaths`, file-scope-mode resolver, and both salvage suites read; impact LOW; discoveries logged |
| 2026-12-04 | Step 1 | `resolveSalvageConfig` carries `fileScopeMode`; advisory + empty scope refuses `advisory_scope_unbounded` before staging; strict untouched |
| 2026-12-04 | Steps 2–3 | Advisory empty-scope inspection (`-uall` scan, task-folder + sidecar exclusions, `review_unbounded_wip`); mode + raw scope threaded through `recordTaskFailureSalvage`; refusal lands in existing `lane.salvage_commit` event, no new event names |
| 2026-12-04 | Steps 4–5 | `file-scope-advisory-salvage.test.mjs` (6 tests) green; both existing salvage suites green; `npm run lint` exit 0; Contract `testCommand` exit 0 (run with `env -u SPINE_IS_WORKER` per discovery above) |
| 2026-12-04 | Step 6 | `npm run typecheck` exit 0; full suite `SPINE_WORKER_STUB=1 npm test` 3538/3538 pass exit 0 (SP-482 guard neutralized for in-worker run); graph detect-changes clean; `.DONE` created |
| 2026-12-04 | REVISE iteration 1 | Final-review feedback addressed: async `destroyGitRepo` teardown ×2, `line[2] === " "` parity fix, new porcelain-parity test. Lint exit 0; Contract `testCommand` exit 0; coverage:check 3539/3539 pass, in-scope line coverage 91.50% ≥ 77%; detect-changes: 1 symbol touched, 0 affected processes; `.DONE` recreated |

---

## Blockers

*None*

---

## Notes

Release v2.37.0 — Partial #399. Level 2 requires cross-model reviewer support (#150); verify the environment before Phase 4.
