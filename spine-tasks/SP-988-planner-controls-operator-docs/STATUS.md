# SP-988: Operator docs for planner controls and external gates — Status

**Current Step:** Done
**Status:** ✅ All steps complete
**Last Updated:** 2026-12-27
**Review Level:** 0
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Read the shipped code paths above; note in STATUS any behavior that differs from this Mission (document the code, not the Mission)

---

### Step 1: Runbook subsection
**Status:** ✅ Complete

- [x] "Planner controls (v2.44.0)" covers all four features with config keys, defaults, an example, and a plan excerpt

---

### Step 2: Pointers
**Status:** ✅ Complete

- [x] `docs/adoption/agent-orchestrated-waves.md` links the new subsection
- [x] `docs/QUICK-REFERENCE.md` lists the new keys and `spine tasks hold|release|holds`

---

### Step 3: Testing & Verification
**Status:** ✅ Complete

- [x] `rg -l 'operator-runbook.md|QUICK-REFERENCE.md|agent-orchestrated-waves.md' tests/` — run each hit with `node --test --test-reporter=dot <files>`; exit 0 (none → note "no tests reference these docs")
- [x] If any new block is a `dependencies.json` example: `node --test --test-reporter=dot tests/arch/docs-dependencies-json-examples.test.mjs` exits 0

---

### Step 4: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Policy caps split in every `waves.mode` — `partitionReadySets` JSDoc: caps are explicit policy, so `warn`/`fail` also split violating ready-sets; only count/weight obey the mode (`src/planner/waves.mjs` ~L535) | Documented as-is | runbook subsection |
| Split reasons: `waves.maxReviewLevel2` → `policy:reviewLevel2`; `waves.reviewLevel2MaxPartners` → `policy:reviewLevel2Partners`; `lanes.maxConcurrentByProfile` → `policy:profile:<name>` (`src/planner/waves.mjs` ChunkReason typedef) | Documented as-is | runbook subsection |
| `lanes.maxConcurrentByProfile` is NOT registered in `SETTINGS_FIELDS` — `spine settings set` rejects it (`Unknown setting path`); operators edit `.spine/spine-config.json` directly (validated at load by `validateLanesMaxConcurrentByProfileConfig`). Schema validation `suggestedCommand` strings mention `spine settings set`, but the settings CLI does not accept the path (code, not Mission) | Documented as-is (config-file edit is the working path) | runbook subsection |
| Heavy-verify defaults: 15 case-insensitive regex sources (`coverage:check`, `release:check`, `npm/pnpm/yarn test`, `playwright`, `e2e`, `xcodebuild … test` excluding `-only-testing:`, `swift test`, `gradle test`, `connectedCheck`, `go test … ./...`, `cargo test`, `pytest`, `flutter test`, `dotnet test`, `mvn test`); each match adds +1 packing weight on top of size (S=1 M=2 L=3 XL=4) and Review Level ≥ 2 +1 (`src/planner/waves.mjs` `DEFAULT_HEAVY_VERIFY_PATTERN_SOURCES`, `resolveTaskWeight`) | Documented as-is | runbook subsection |
| `waves.heavyVerifyPatterns` entries are regex *sources* (not globs), must be non-empty and compile, joined as alternatives with the defaults — each entry keeps its own anchors (`src/planner/waves.mjs` `buildHeavyVerifyMatcher`, schema messages) | Documented as-is | runbook subsection |
| Soft edges: `dependencies.json` top-level `prefer` map — `prefer.TASK` lists tasks TASK prefers to land AFTER; dropped (never fatal) with reasons `not_selected`/`self`/`hard_edge_conflict`/`cycle`; unhonored report reasons add `earlier_wave`, `lane_order`, `would_add_wave` (`src/planner/soft-edges.mjs`) | Documented as-is | runbook subsection |
| `waves.honorSoftEdges` default is `tiebreak` (`DEFAULT_WAVE_HONOR_SOFT_EDGES`); `off` ignores `prefer` entirely — plan equals the no-`prefer` plan (`src/config/spine-config-schema.mjs` HONOR_SOFT_EDGES_MODES comment) | Documented as-is | runbook subsection |
| `**Blocked Until Closed:**` is a PROMPT.md header line, comma-separated refs: `#N` (resolved against `integrations.issues.provider`, default `github`) or `provider:N` / `provider:#N`; malformed refs fail `tasks validate` with one error per bad ref (`src/tasks/packet/parse-prompt.mjs`) | Documented as-is | runbook subsection |
| Fail-closed everywhere: unreadable/malformed `.spine/task-holds.json` holds every task (`manual_hold` blocker names the error); `gh` spawn error/timeout/non-zero/bad JSON → `unknown` + error text; non-GitHub providers → `provider_unsupported:<name>` and stay held (#468 not built); a task only releases on explicit `closed` (`src/planner/external-gates.mjs`, `src/integrations/issues/issue-state.mjs`) | Documented as-is | runbook subsection |
| Held-code precedence: `manual_hold` > `external_gate_open` > `held_by_dependency`; `all_tasks_held` fails batch start when every selected task is held; mixed plans print "Held (external gate) — skipped by batch start:" and dispatch the rest (`src/planner/external-gates.mjs`, `src/batch/engine-scope.mjs`) | Documented as-is | runbook subsection |
| Gates are evaluated at `batch start` time only; an active batch blocks a new start and resume never rebuilds the plan, so running tasks are never re-evaluated (`src/batch/engine-scope.mjs` JSDoc) | Documented as-is | runbook subsection |
| Step 3 scan hits: `tests/batch/adoption-doc-merge.test.mjs` (runnable test — `node --test --test-reporter=dot` exit 0, 3 pass) and `tests/fixtures/scenarios/registry.json` (scenario data fixture, not a test module — `node --test` cannot run a JSON file; referenced by other tests) | Documented as-is | this table |
| `docs/adoption/README.md` check ("Check If Affected"): root `README.md` does not list planner config keys (grep for `waves.` / planner keys finds no key list) — no edit needed | Documented as-is | this table |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight — read schema, format-plan, spine-tasks usage, planner waves/soft-edges/external-gates/issue-state | 10 discoveries logged; code matches Mission with nuances noted |
| 2026-12-27 | Step 1 — added "Planner controls (v2.44.0)" `####` subsection to `docs/adoption/operator-runbook.md` after "Planner wave sequences" | All four features: policy caps table + split reasons, heavy-verify defaults + `waves.heavyVerifyPatterns`, soft edges (`prefer` + `waves.honorSoftEdges` modes + Unhonored section), external gates (`**Blocked Until Closed:**`, `spine tasks hold/release/holds`, Held section codes, `all_tasks_held`, fail-closed + GitLab #468); config example + plan excerpt |
| 2026-12-27 | Step 2 — pointer in `docs/adoption/agent-orchestrated-waves.md` (chunking section, anchor `#planner-controls-v2440`); QUICK-REFERENCE: 5 planner-key rows in Configuration, Task Holds table (3 command rows) + codes/exit codes | Done |
| 2026-12-27 | Step 3 — `tests/batch/adoption-doc-merge.test.mjs` exit 0 (3 pass); `tests/arch/docs-dependencies-json-examples.test.mjs` exit 0 (9 pass); `tests/fixtures/scenarios/registry.json` is a fixture, not a test module | Green |
| 2026-12-27 | Step 4 — README checked (no planner keys, not affected); Contract `testCommand` `true` trivially satisfied; full suite deferred to post-integrate release:check per batch instructions | Done |
