# SP-984: `**Blocked Until Closed:**` packet header — Status

**Current Step:** Done
**Status:** ✅ Complete
**Last Updated:** 2026-12-24 (Step 0 done)
**Review Level:** 2
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `parsePrompt` and the prompt validator (upstream); record risk in STATUS

  - `parsePrompt` (src/tasks/packet/parse-prompt.mjs): risk **MEDIUM** — 12 direct callers, 27 affected execution flows, 8 modules (Batch, Preflight, Cli, Dashboard…). Change is additive (new `blockedUntilClosed` return field + one validation branch); packets without the header keep identical output except the new always-`[]`-defaulted field.
  - `buildPlan` (src/planner/index.mjs): risk **LOW** — 3 direct callers (`startBatch`, `buildSequencePlan`, `runPreflightPlanCheck`). Adding `blockedUntilClosed` to `tasksById` entries is additive.

---

### Step 1: Parse and validate
**Status:** ✅ Complete

- [x] `blockedUntilClosed` parsed as specified (bare, prefixed, `provider:#N`, duplicates, absent)
- [x] Malformed refs produce one validation error each

---

### Step 2: Plan input and tests
**Status:** ✅ Complete

- [x] `tasksById[id].blockedUntilClosed` populated in `buildPlan`; plan output otherwise unchanged
- [x] `tests/tasks/blocked-until-closed.test.mjs` covers each syntax form, malformed refs (`#0`, `#abc`, `GitLab:1`, `foo`), duplicates, absent header, and the `tasksById` copy

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] Run Contract `testCommand` — exit 0

  Foreground run: `npm run lint` clean (`--max-warnings 0`), `npm run typecheck` clean (both tsconfig projects), scoped tests 36/36 pass. Broader `tests/planner/` + `tests/tasks/` sweep: 362/362 pass.

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| `tasksById` is internal to `buildPlan`; the only public surface is the returned plan. To make the `tasksById` copy testable (Step 2 requirement), `blockedUntilClosed` is also emitted as an additive key on each `plan.tasks[id]` entry, mirroring the existing `size`/`reviewLevel`/`profile` plan-time-signal pattern. Everything else in plan output is unchanged (asserted by a new test). | In-scope behavior, Mission-compliant | `src/planner/index.mjs`, `tests/tasks/blocked-until-closed.test.mjs` |
| Because `plan.tasks` entries gain the additive key, the two strict `deepEqual` assertions in `tests/planner/plan-output-weights.test.mjs` were extended with `blockedUntilClosed: []` (fixtures have no header). Out-of-File-Scope test edit required by the plan-output contract; fileScopeMode is advisory. | Accepted out-of-scope edit, documented | `tests/planner/plan-output-weights.test.mjs` |
| `validatePrompt` (profile checks) lives in `src/tasks/packet/validate-prompt.mjs` and wraps the `validatePrompt` in `parse-prompt.mjs`; the malformed-ref errors were added to the `parse-prompt.mjs` validator per the Mission ("the prompt validator in the same file") and flow through the wrapper's `errors` unchanged. | No action needed | `src/tasks/packet/parse-prompt.mjs` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-24 | Step 0: GitNexus impact (`parsePrompt` upstream) | MEDIUM risk: 12 direct callers, 27 flows; change additive |
| 2026-12-24 | Step 0: GitNexus impact (`buildPlan` upstream) | LOW risk: 3 direct callers |
| 2026-12-24 | Step 1+2: parser/validator/planner + new test file | 16/16 new tests pass; scoped suite 28/28 pass |
| 2026-12-24 | Step 3: Contract testCommand in foreground | exit 0 — lint clean, typecheck clean, 36/36 scoped tests |
| 2026-12-24 | Step 3: broader sweep `node --test tests/planner/ tests/tasks/` | 362/362 pass, no regressions |
