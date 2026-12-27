# SP-991: Use `spine wait --until` group aliases in docs and skills — Status

**Current Step:** Complete
**Status:** ✅ All steps complete
**Last Updated:** 2026-12-27
**Review Level:** 0
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Confirm SP-990 landed: `rg -n 'WAIT_UNTIL_GROUPS' src/cli/spine-wait.mjs` — exported at `src/cli/spine-wait.mjs:40`
- [x] List every `wait --until` occurrence in File Scope; record in STATUS which become groups and which stay literal — see Discovery D1

### Step 1: Docs
**Status:** ✅ Complete

- [x] QUICK-REFERENCE group table; runbook and agent-orchestrated-waves lists replaced per the Mission rule

---

### Step 2: Skills and slash command
**Status:** ✅ Complete

- [x] Skill `--until` lists replaced per the Mission rule; slash-command example uses groups

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] Run Contract `testCommand` — exit 0 (`npm run lint` ✅ · `npm run typecheck` ✅ · `rg -q '@any' docs/QUICK-REFERENCE.md` ✅ · `node --test --test-reporter=dot tests/cli/release-workflow.test.mjs` ✅)

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md (D1–D6)
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| D1: `--until` inventory — 5-item outer-loop/monitor list `completed,failed,needs_integrate,needs_retry,aborted` → `@any` (10 sites: slash-commands.ts:288, orchestrate-waves SKILL:58,103, outer-loop:64,172, agent-orchestrated-waves:85,181, shell-batch-policy:41, auto-op SKILL:166, release-op SKILL:336,356). It is the hand-written precursor of "wake on anything not steady-state"; the orchestrate decision tree already routes diagnoses the literal list misses (`needs_merge`, `engine_orphaned`, `worker_orphaned`, `paused`). | Applied in Steps 1–2 | File Scope |
| D2: 4-item quiet-wave set `completed,needs_integrate,failed,aborted` stays literal everywhere (runbook:44,952,968,1911,2110; auto-op SKILL:145,152; shell-batch-policy:16) — it is the named #375 staged wake pattern (runbook §Multi-lane wait wake rule), a narrow intentional list. | Kept literal | runbook, auto-op SKILL, shell-batch-policy |
| D3: Narrow sets stay literal: `completed,failed` (QUICK-REFERENCE:242,249; runbook:954,984), `gate_open,post_merge_limbo` (runbook:953), `gate_open,needs_approval` (runbook:970), `post_merge_limbo` (runbook:971), `completed` (runbook:1177,1180). | Kept literal | docs |
| D4: Runbook has no `--until` list that equals a group; per Documentation Requirements "Must Update", teach the `@any` catch-all via a new Monitoring-cookbook row instead of rewriting intentional lists. | Added cookbook row | runbook §Monitoring cookbook |
| D5: `skills/spine-release-operator/references/pi-async-orchestration.md:28` uses an ellipsis (`spine wait --until …`) — no literal list to replace; file unchanged. | No change | pi-async-orchestration.md |
| D6: No test pins the doc/skill/slash-command `--until` strings; test-pinned strings are all `src/` suggested commands, which stay unchanged per Do NOT. | Verified | tests/ |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
