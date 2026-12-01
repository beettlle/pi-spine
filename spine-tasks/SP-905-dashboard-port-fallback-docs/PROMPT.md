# Task: SP-905 — Docs: dashboard preferred-port auto-fallback

**Created:** 2026-11-30
**Size:** S
**Type:** llm

## Review Level: 0 (None)

**Risk:** Docs still say operators must pick distinct ports → multi-repo UX stays error-prone after SP-904 ships.
**Score:** 1/8 — Blast radius: 0, Pattern novelty: 0, Security: 0, Reversibility: 0

## Mission

Closes #388 — Update operator-facing docs so preferred-port `EADDRINUSE` auto-fallback (default/config path), strict `--port N>0`, and `--port 0` ephemeral bind match SP-904. Replace “must use distinct ports” guidance with the new behavior and busy→bound banner note.

## Dependencies

- **Task:** SP-904

## Context to Read First

- GitHub #388
- SP-904 STATUS Discoveries — banner wording / flags as shipped
- `docs/QUICK-REFERENCE.md` — dashboard port section
- `docs/adoption/operator-runbook.md` — CPU/dashboard distinct-ports + port-in-use troubleshooting

## Environment

- **Workspace:** pi-spine repo root
- **Services required:** None

## File Scope

- `docs/QUICK-REFERENCE.md`
- `docs/adoption/operator-runbook.md`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |
| fileScopeMustChange | `docs/QUICK-REFERENCE.md`, `docs/adoption/operator-runbook.md` |
| fileScopeMustNotChange | `src/**`, `bin/**` |

## Steps

### Step 0: Preflight

- [ ] Read current distinct-port / 8109 / port-in-use wording
- [ ] Confirm SP-904 shipped flags and banner note text

### Step 1: Update dashboard port docs

- [ ] QUICK-REFERENCE: auto-fallback on preferred busy; strict `--port N`; `--port 0`
- [ ] Operator-runbook: replace mandatory distinct-ports for multi-repo with fallback behavior; update port-in-use troubleshooting

### Step 2: Testing & Verification

- [ ] `rg -n 'distinct port|EADDRINUSE|dashboard\\.port|8109|--port' docs/QUICK-REFERENCE.md docs/adoption/operator-runbook.md`
- [ ] `rg -l 'dashboard\\.port|8109' tests/` — run only hits if any; else note none

### Step 3: Documentation & Delivery

- [ ] Discoveries in STATUS
- [ ] Create `.DONE`

## Documentation Requirements

**Must Update:**
- `docs/QUICK-REFERENCE.md` — preferred-port fallback + `--port` semantics
- `docs/adoption/operator-runbook.md` — multi-dashboard / port-in-use guidance

**Check If Affected:**
- None

## Completion Criteria

- [ ] Docs match SP-904 behavior
- [ ] #388 docs AC satisfied; `.DONE` present

## Git Commit Convention

- `docs(SP-905): dashboard preferred-port auto-fallback (#388)`

## Do NOT

- Change application code
- Document path-hash sticky ports or discovery files as shipped
- Modify `.spine/`, `AGENTS.md`, `CLAUDE.md`, or `.gitnexus/`

## Amendments

- None
