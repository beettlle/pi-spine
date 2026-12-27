# SP-989: Authoring docs for `Blocked Until Closed` and soft edges — Status

**Current Step:** Step 3
**Status:** 🔄 In Progress
**Last Updated:** 2026-12-24
**Review Level:** 0
**Review Counter:** 0
**Iteration:** 0
**Size:** S

---

### Step 0: Preflight
**Status:** ✅ Complete

- [x] Read the shipped code paths above; note in STATUS any behavior that differs from this Mission (document the code)

---

### Step 1: Skill and template
**Status:** ✅ Complete

- [x] SKILL.md documents `prefer` and `**Blocked Until Closed:**` in the sections named above
- [x] prompt-template.md shows the optional header line

---

### Step 2: Rule files
**Status:** ✅ Complete

- [x] Both `spine-task-authoring.mdc` copies gain the same additions; `cmp templates/cursor-rules/spine-task-authoring.mdc .cursor/rules/spine-task-authoring.mdc` exits 0

---

### Step 3: Testing & Verification
**Status:** ⬜ Not Started

- [ ] `rg -l 'create-spine-tasks/SKILL.md|prompt-template.md|spine-task-authoring.mdc' tests/` — run each hit with `node --test --test-reporter=dot <files>`; exit 0
- [ ] `node --test --test-reporter=dot tests/arch/docs-dependencies-json-examples.test.mjs` exits 0 (new `prefer` examples must pass the guard)

---

### Step 4: Documentation & Delivery
**Status:** ⬜ Not Started

- [ ] Discoveries logged in STATUS.md
- [ ] Create `.DONE`

---

## Discoveries

| Discovery | Disposition | Location |
|-----------|-------------|----------|
| `**Blocked Until Closed:**` grammar: comma-separated refs, each bare `#N` (resolved against `integrations.issues.provider`) or `<provider>:N` / `<provider>:#N`; provider lowercase kebab-case, N positive integer; duplicates collapse; malformed refs fail validate with `expected #N or provider:N` | Matches Mission | `src/tasks/packet/parse-prompt.mjs:189-247,379-385` |
| `spine tasks hold <ID> --reason "…"` / `release` / `holds [--json]` persist operator holds at `.spine/task-holds.json` (gitignored), fail-closed on unreadable store; for stages with no tracker signal (device runs, hardware QA) | Matches Mission | `bin/spine-tasks.mjs:156-226`, `src/tasks/holds.mjs` |
| Soft edges: optional top-level `prefer` in `dependencies.json` v1, same shape as `tasks`; `prefer.TASK` lists tasks TASK prefers to land AFTER; never blocks; dropped with reasons `not_selected` / `self` / `hard_edge_conflict` / `cycle`; preflight shape-checks only (unknown folders, self edges are warnings) | Matches Mission | `src/planner/soft-edges.mjs`, `src/config/preflight/discovery.mjs:215-303` |
| Docs guard `docs-dependencies-json-examples.test.mjs` validates `prefer` examples too (SP-981): keys and array values must match `TASK_ID_RE` (PREFIX-###), `version: 1` and a `tasks` object required in every candidate block | Doc examples must ship `tasks` + `prefer` together in one block | `tests/arch/docs-dependencies-json-examples.test.mjs:125-176` |
| `contract-template.md` does not discuss dependency edges — Check If Affected not triggered, no edit | No action | `skills/create-spine-tasks/references/contract-template.md` |
| Only `tests/cli/spine-rules-install.test.mjs` references the three doc targets in `tests/` | Step 3 scope: 1 file | `rg -l 'create-spine-tasks/SKILL.md|prompt-template.md|spine-task-authoring.mdc' tests/` |

## Execution Log

| Timestamp | Action | Outcome |
|-----------|--------|---------|
| 2026-12-27 | Step 0 preflight | Read parse-prompt.mjs, soft-edges.mjs, discovery.mjs, holds.mjs, spine-tasks.mjs; behavior matches Mission; findings in Discoveries |
| 2026-12-27 | Step 1 skill + template | SKILL.md: `### Soft edges — prefer` in Dependencies Format, False-deps row points to `prefer`, Blocked Until Closed note; prompt-template.md: header line + one-line note. Guard test exit 0 |
| 2026-12-27 | Step 2 rule files | Blocked Until Closed bullet + `prefer` soft-edge example added to templates copy; mirrored via cp to `.cursor/rules/`; cmp exit 0 |
