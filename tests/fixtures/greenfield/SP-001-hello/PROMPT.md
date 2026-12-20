# Task: SP-001 — Greenfield hello

**Created:** 2026-12-20
**Size:** S
**Type:** llm

## Review Level: 0 (None)

## Mission

Minimal greenfield onboarding fixture: the greenfield E2E test copies this packet
into fresh temp repos so preflight can validate a real first-use task packet.
It must stay valid under `contract.mode: "required"` with no legacy prefixes.

## Dependencies

- **None**

## File Scope

- `HELLO.txt`

## Contract

| Field | Value |
|-------|-------|
| testCommand | `true` |

## Steps

### Step 0: Mark complete

- [ ] Create `HELLO.txt` with a completion timestamp

### Step 1: Testing & Verification

- [ ] Contract `testCommand` exits 0

## Completion Criteria

- [ ] `HELLO.txt` exists in the lane worktree

## Do NOT

- Modify files outside File Scope

---

## Amendments (Added During Execution)
