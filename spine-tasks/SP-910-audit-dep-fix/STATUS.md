# SP-910: Clear npm audit critical and high findings — Status

**Current Step:** Step 1 (Apply audit fix)
**Status:** 🟡 In Progress
**Last Updated:** 2026-12-04 (Step 0 complete)
**Review Level:** 1
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete (2026-12-04)

- [x] Audit baseline (4 findings)
- [x] Outdated baseline
- [x] Version baseline

---

### Step 1: Apply audit fix
**Status:** 🟡 In Progress

- [ ] `npm audit fix` without `--force`
- [ ] Before/after versions recorded

---

### Step 2: Install check
**Status:** ⬜ Not Started

- [ ] `npm install` clean
- [ ] Diff stat recorded

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `npm audit --audit-level=high` exit 0
- [ ] Lint, Contract `testCommand`

---

### Step 4: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged
- [ ] `.DONE` created

---

## Reviews

| # | Type | Step | Verdict | File |
|---|------|------|---------|------|

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| Audit baseline: 4 findings (3 critical, 1 high) — matches PROMPT expectation; all 4 have `fixAvailable: true` (no `--force` needed) | Recorded | Step 0 preflight, `npm audit --json` metadata `{"info":0,"low":0,"moderate":0,"high":1,"critical":3,"total":4}` |
| Lockfile baseline versions: `@earendil-works/pi-coding-agent` 1.5.2 (direct dev+peer, range `^1.5.2`), `@earendil-works/pi-mcp` 1.5.2 (transitive), `cross-spawn` 7.0.6, `minimatch` 11.0.3 | Recorded | `package-lock.json` — fresh worktree had empty `node_modules`, so `npm ls` printed an empty tree; lockfile is the source of truth |
| `npm outdated` in fresh worktree showed only `picomatch MISSING` (empty node_modules). Authoritative baseline from release manifest: pi-coding-agent 1.5.2 → 1.8.0 (latest); `@types/node` 22.20.4→22.20.7; eslint 10.15.0→10.16.0; globals 17.14.0→17.15.0; typebox 1.3.34→1.4.8; typescript 6.0.3→7.0.2 (majors deferred per manifest) | Recorded | `spine-tasks/_authoring/release-v2.37.0/manifest.md` Dependency drift § |
| Audit detail: pi-coding-agent critical (via pi-mcp/cross-spawn/minimatch), pi-mcp critical (via cross-spawn), cross-spawn critical+high (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f, `>=7.0.0 <7.1.1`), minimatch high (`7.4.0–11.0.7`) | Recorded | `npm audit --json` |

---

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-04 | Task staged | PROMPT.md and STATUS.md created |
| 2026-12-04 | Step 0 preflight | Audit baseline 4 findings (3 crit/1 high) confirmed; versions recorded from lockfile; worktree had empty node_modules |

---

## Blockers

*None*

---

## Notes

Release v2.37.0 — dependency security hygiene (no tracking issue).
