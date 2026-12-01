# Task: SP-902 — Docs: FR-SCHED ticks advisory; runtime slot-pool

**Created:** 2026-11-30
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** Docs still teach tick barriers as runtime scheduling → operators misread idle slots as hangs.
**Score:** 1/8 — Blast radius: 0, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Closes #358 — Update `docs/PRD.md` §7.3 (FR-SCHED-03/04 / `queueExcess` wording) so planner **ticks are advisory / plan-preview**, and runtime scheduling is **VL → free physical slot** (slot-pool) capped by `lanes.maxParallel`, with wave barriers retained and overlapping scopes still serial on one VL. Cross-link #327 companion display behavior briefly if operator-facing docs mention lane status.

## Dependencies

- **Task:** SP-900
- **Task:** SP-901

## Context to Read First

- GitHub #358 (docs AC + out-of-scope notes)
- `docs/PRD.md` §7.3 FR-SCHED + file-scope overlap algorithm (esp. step 4 `queueExcess` / tick wording)
- SP-897–SP-903 / SP-898–SP-901 STATUS Discoveries — final event names / labels to document accurately
- `Parent split: SP-897–SP-903 + SP-898–SP-901 — implementation; this packet = docs close`

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `docs/PRD.md`
- `docs/adoption/operator-runbook.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `docs/PRD.md` |
| fileScopeMustNotChange | `src/**`, `bin/**` |

## Steps

### Step 0: Preflight

- [ ] Read current §7.3 tick / `queueExcess` wording
- [ ] Confirm shipped behavior from SP-897–SP-901 (no aspirational docs)

### Step 1: Update scheduling docs

- [ ] PRD §7.3: ticks advisory; runtime = VL→slot-pool; wave barriers remain; overlap serial
- [ ] Clarify `lanes.maxParallel` still caps in-flight workers; `queueExcess` meaning if still applicable
- [ ] Operator-runbook: short note if lane status / barrier language would mislead (else leave)

### Step 2: Testing & Verification

- [ ] `rg -n 'tick|queueExcess|slot-pool|maxParallel' docs/PRD.md docs/adoption/operator-runbook.md`
- [ ] `rg -l 'FR-SCHED|queueExcess' tests/` — run only hits if any; else note “no tests reference this doc”

### Step 3: Documentation & Delivery

- [ ] Discoveries in STATUS
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/PRD.md` — §7.3 FR-SCHED-03/04 / queueExcess / ticks advisory + slot-pool runtime

**Check If Affected:**
- `docs/adoption/operator-runbook.md` — lane status / scheduling operator notes

## Completion Criteria

- [ ] PRD no longer requires tick barriers as runtime unit
- [ ] Slot-pool + wave barrier + overlap rules documented
- [ ] #358 docs AC satisfied; `.DONE` present

## Git Commit Convention

- `docs(SP-902): FR-SCHED slot-pool runtime; ticks advisory (#358)`

## Do NOT

- Change engine code
- Document mid-run steal or global ready-queue rewrite as shipped
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/`

## Amendments

- None
