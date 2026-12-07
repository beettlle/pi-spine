# Task: SP-922 — Reviewer usage survives bounded JSONL capture

**Created:** 2026-12-07
**Size:** S
**Type:** llm

## Review Level: 1 (Plan Only)

**Risk:** Truncating reviewer `pi --mode json` streams mid-`message_end` drops `tokensIn`/`tokensOut`/`estimatedUsd` on successful verdicts, understating customer cost savings. Raising the tail budget alone is a bandaid.
**Score:** 3/8 — Blast radius: 1, Pattern novelty: 1, Security: 0, Reversibility: 1
**Problem theory:** `spawnReviewerPi` shares one 256KB `appendBoundedCapture` budget for human stdout and usage JSONL, then calls `sumUsageFromPiJsonStream` only at `finish()`. Long Google neon/final streams truncate mid-record; the parser skips partial lines and omits usage while still recording `outcome: "verdict"`. Secondary: `artifact_ready` may `finish()` before stdout drain (~5/104 misses).

## Mission

Closes #423 — Ensure every successful reviewer spawn that pi reported usage for copies finite `tokensIn` / `tokensOut` / `estimatedUsd` onto the review metric row, even when the human stdout / raw JSONL tail is truncated to `lanes.workerOutputMaxBytes` (default 256KB). Accumulate usage incrementally from complete JSONL lines as they arrive (or give usage capture a budget separate from human tails). Optionally wait for stdout drain before `artifact_ready` `finish()`. Do **not** invent usage when pi reported none (SP-880 / #338 invariant). Distinct from #422 (worker `spawnSync` / ENOBUFS).

## Dependencies

- **None**

## Context to Read First

- GitHub #423 — HarmoniAudio evidence, suspected cause, Ask (durable fix)
- `src/batch/review-spawn.mjs` — `appendBoundedCapture`, shared `jsonStream` budget, `finish()` usage sum, `artifact_ready` honor path
- `src/batch/pi-json-usage.mjs` — `sumUsageFromPiJsonStream` / event accumulation (SP-878)
- `tests/batch/review-usage-metrics.test.mjs` — existing SP-880 usage → metric row path
- `tests/batch/pi-json-usage.test.mjs` — truncated-run fixture (no invent)

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `src/batch/review-spawn.mjs`
- `src/batch/pi-json-usage.mjs`
- `tests/batch/review-spawn-usage-truncation.test.mjs`
- `tests/batch/review-usage-metrics.test.mjs`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `npm run lint && npm run typecheck && SPINE_WORKER_STUB=1 node --experimental-strip-types --test --test-reporter=dot tests/batch/review-spawn-usage-truncation.test.mjs tests/batch/review-usage-metrics.test.mjs tests/batch/pi-json-usage.test.mjs` |
| fileScopeMustChange | `src/batch/review-spawn.mjs`, `tests/batch/review-spawn-usage-truncation.test.mjs` |
| fileScopeMustNotChange | `src/planner/**`, `src/batch/worker-spawn.mjs` |
| artifactsMustExist | `tests/batch/review-spawn-usage-truncation.test.mjs` |

## Steps

### Step 0: Preflight

- [ ] Confirm human stdout and usage JSONL share one `appendBoundedCapture` budget in `spawnReviewerPi`
- [ ] Confirm `finish()` only sums usage from the truncated buffer after settle
- [ ] Note `artifact_ready` early-honor path vs `child.on("close")` for drain timing

### Step 1: Incremental (or separate-budget) usage capture

- [ ] Accumulate usage from **complete** JSONL lines as chunks arrive (running totals), **or** keep a usage-dedicated capture that cannot drop trailing `message_end.usage` when the human tail truncates
- [ ] Keep human `stdout` / display tails bounded — do not unbounded-grow engine memory
- [ ] Preserve SP-880 invariant: omit usage keys when pi reported nothing; never invent costs

### Step 2: artifact_ready drain + regression test

- [ ] Before `finish()` on `artifact_ready`, wait for stdout quiet/drain so a trailing `message_end` is not lost (secondary AC from #423)
- [ ] Add regression test: synthetic oversized NDJSON with a trailing/huge `message_end` still yields finite `tokensIn` / `tokensOut` / `estimatedUsd` on the spawn result (and metric row path if exercised)

### Step 3: Testing & Verification

- [ ] Run lint: `npm run lint`
- [ ] Run typecheck: `npm run typecheck`
- [ ] Run Contract `testCommand` and confirm exit 0
- [ ] Fix all failures

### Step 4: Documentation & Delivery

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- None (metrics integrity fix; operator docs only if Diagnose/metrics wording changes — prefer Check If Affected)

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — run-metrics / reviewer spend mentions if any

## Completion Criteria

- [ ] Oversized reviewer JSONL with trailing `message_end.usage` still yields finite usage on successful verdicts
- [ ] Usage keys still omitted when pi reported none
- [ ] `artifact_ready` path does not systematically drop trailing usage
- [ ] Lint, typecheck, and Contract `testCommand` pass

## Git Commit Convention

- `fix(SP-922): complete Step N — description`
- `test(SP-922): description`

## Do NOT

- Fix #422 worker `spawnSync` / ENOBUFS (separate issue)
- “Fix” by only raising `lanes.workerOutputMaxBytes` without durable incremental/separate-budget capture
- Invent usage when pi never reported it
- Change planner ready-set chunking (#402) or wave failure strategies (#124)
- Expand scope — add tech debt to CONTEXT.md instead
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/` ([#149](https://github.com/beettlle/pi-spine/issues/149))

## Amendments

- None
