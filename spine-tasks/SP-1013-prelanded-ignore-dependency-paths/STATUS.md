# SP-1013: Pre-landed warning ignores declared dependency paths — Status

**Current Step:** Complete
**Status:** ✅ Done — all steps complete
**Last Updated:** 2026-12-27
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] GitNexus impact on `checkPrelandedFileScopeWarn` (upstream); record callers and risk
- [x] `wc -l src/config/preflight/integrate-plan.mjs` and record remaining headroom under 500

**Impact findings (main index, 13 commits behind; current lane not separately indexed):**
- Risk LOW, epistemic exact; 6 upstream symbols across 3 modules and 3 execution flows.
- Direct caller: `runBatchPreflight` (`src/config/spine-preflight-lib.mjs`).
- Upstream callers: `runDetachedStartPreflight`, `startBatch`, `runSequence`, `startBatchDetached`, and `runSpineSequence`.
- `integrate-plan.mjs`: 492 lines, 8 lines of headroom under the 500-line cap; dependency attribution belongs in `prelanded-dependency-paths.mjs`.

---

### Step 1: Ignore dependency-authored path changes
**Status:** ✅ Complete

- [x] Declared dependency landed and created the scoped path → no pre-landed warning
- [x] Unrelated or self-authored change on the same path still warns

---

### Step 2: Testing & Verification
**Status:** ✅ Complete

- [x] Fixture: parent task lands a new file; child File Scope includes that file → no stale warning
- [x] Fixture: child path changed with no dependency land → warning remains
- [x] Run Contract `testCommand` — exit 0
- [x] Touched batch/preflight modules stay ≤ 500 lines

---

### Step 3: Documentation & Delivery
**Status:** ✅ Complete

- [x] Discoveries logged in STATUS.md
- [x] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| SP-955's implementation commits use `refactor(SP-955)` subjects but do not all touch its task packet, so packet-only attribution would miss the original false warning | Attribute a path commit to a landed dependency by exact task ID in its subject or a change under that dependency's task folder | `src/config/preflight/prelanded-dependency-paths.mjs` |
| Dependency suppression must be conservative when git, PROMPT, discovery, or dependencies.json cannot be read | Return no dependency-only paths on lookup failure, preserving the existing warning; strict dependency-file diagnostics remain with `checkDependenciesJson` | `src/config/preflight/prelanded-dependency-paths.mjs` |
| Post-change GitNexus `detect_changes` raised HIGH risk across six `listPrelandedFileScopeStaleTasks` execution flows (initial upstream impact was LOW) | Not waived: direct preflight + plan coverage, dependency fixtures, existing direct collector tests, lint, and both typecheck projects all pass; post-integrate `release:check` remains the full-suite gate | `src/config/preflight/integrate-plan.mjs`, `src/tasks/packet/validate-prompt.mjs` |
| `docs/adoption/operator-runbook.md` documents the general pre-landed warning but not dependency attribution details | No edit under SP-1013; PROMPT assigns operator documentation to SP-1011 | `docs/adoption/operator-runbook.md` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-28 | Step 0 preflight | GitNexus LOW risk recorded; integrate-plan.mjs 492/500 lines |
| 2026-12-28 | Step 1 implementation | Dependency-only path filtering added; scoped preflight + dependency suites 10/10 pass |
| 2026-12-28 | Step 2 verification | Contract lint + typecheck + 10 scoped tests exit 0; existing direct collector suite 3/3 pass; preflight modules 493 and 194 lines |
| 2026-12-28 | Step 3 delivery | Discoveries and verification evidence finalized; no operator docs edit (owned by SP-1011); ready for .DONE |
