# SP-995: Tracker issue-state lookup — Status

**Current Step:** Complete
**Status:** ✅ All steps complete
**Last Updated:** 2026-12-26
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `defaultRunGh` (upstream); record risk in STATUS

---

### Step 1: Resolver
**Status:** ✅ Complete

- [ ] GitHub open/closed mapping; every failure → `unknown` with error; unsupported provider and invalid ref short-circuit; memoized per ref

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] `tests/integrations/issues/issue-state.test.mjs` with a stubbed `runGh`: OPEN, CLOSED, non-zero exit, timeout/spawn error, bad JSON, `gitlab` provider, invalid number, config default provider, memoization (one call for two lookups)
- [x] Run Contract `testCommand` — exit 0

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| GitNexus impact on `defaultRunGh` (upstream, `src/integrations/issues/providers/github.mjs`): 1 direct production caller (`syncIssuesOnLand` in `sync-on-land.mjs`) + 6 test callers; risk **LOW**. SP-995 only adds a new consumer module — `defaultRunGh` itself is deny-listed and unmodified, blast radius unaffected. | Noted | Step 0 |
| GitNexus index for the main repo is 49 commits behind HEAD and the lane worktree is not indexed; disambiguated the two `defaultRunGh` candidates via `gitnexus_context` (exact uid `Function:src/integrations/issues/providers/github.mjs:defaultRunGh`). | Noted | Step 0 |
| `unknown` results (including gh failures) are memoized like definite states, per the PROMPT's "one gh call per issue per plan"; this keeps fail-closed semantics stable for the resolver's lifetime. Returned memo objects are `Object.freeze`d so callers cannot poison the cache. | Design decision | Step 1 |
| Malformed refs (missing/`null` ref, non-integer `number`) never throw — they resolve to `{ state: "unknown", error: "invalid_ref" }`; the resolver is fully synchronous (`spawnSync` upstream). | Design decision | Step 1 |
| tsconfig only type-checks `extensions/**/*.ts`; ESLint covers `src bin tests scripts` at `--max-warnings 0`. | Noted | Step 2 |
| Contract `testCommand` exit 0: lint clean, both tsc projects clean, 21/21 tests (14 new in `issue-state.test.mjs` + 7 existing in `providers-github.test.mjs`). Real `gh` never spawned in tests — `runGh` stubbed. | Verified | Step 2 |
| GitNexus `detect_changes` cannot run for this lane: the worktree is not a registered GitNexus repo (index lives in the main checkout, which analyzes its own tree). Substituted a git scope check: lane diff vs merge-base is exactly `src/integrations/issues/issue-state.mjs`, `tests/integrations/issues/issue-state.test.mjs`, and the task STATUS — no deny-listed paths. Change-surface risk on `defaultRunGh` remains LOW per Step 0 (new consumer only). | Noted (limitation) | Step 3 |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-26 | Step 0 preflight: GitNexus impact `defaultRunGh` upstream — risk LOW, 1 direct production caller (`syncIssuesOnLand`); new module only consumes, does not modify | Done |
| 2026-12-26 | Step 1: created `src/integrations/issues/issue-state.mjs` — fail-closed resolver, memoized per `provider:number` | Done |
| 2026-12-26 | Step 2: `tests/integrations/issues/issue-state.test.mjs` (14 tests); Contract `testCommand` run in foreground, exit 0 | Done |
| 2026-12-26 | Step 3: STATUS finalized, `.DONE` created | Done |
