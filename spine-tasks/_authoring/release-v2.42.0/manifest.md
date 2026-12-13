# Release manifest — v2.42.0

**Created:** 2026-12-12
**Current version:** 2.41.0 (`package.json`; `npm view pi-spine version` = 2.41.0)
**Target version:** v2.42.0
**Bump type:** minor
**Profile:** minor
**Operator approved scope:** yes (2026-12-12)
**Packets authored:** yes (2026-12-12; SP-947–SP-953)
**Worker model pin:** `zai/glm-5.3-flash` (`activeProfile: default`; matches `.spine/spine-config.json` `agents.worker.model`) — do not change mid-release ([#248](https://github.com/beettlle/pi-spine/issues/248))
**Agent pin override:** none
**Quota fallback profile:** `allegretto` (kimi provider failover only; not escalation)
**Content escalate profile:** `allegretto` (`agents.escalatePolicy.toProfile`)

---

## Operator request

Release **v2.42** (minor `2.41.0` → `2.42.0`).

GitNexus pre-work: index **current** at `01c5994c`. No active batch (`spine status --diagnose`: idle).

**Operator follow-up (2026-12-12):** read the new documentation and recent-release changes, then create the spine tasks for this release. Phase 3 packets are authored. Phase 4 still requires recorded `Operator approved scope: yes`.

Intake: **0 pending SP-***, **0 open `bug`-labeled issues**, **1 open `documentation` issue** (#395, still blocked on sidecar init #392). Phase 1 drift: no peer-agent bump (`pi-coding-agent` already **1.10.0**); audit highs/criticals **0**. Proposed scope is contributor/operator docs, three operator-visible correctness fixes counted as bugs with override (empty bug-label backlog), and one File-Scope allow-list enhancement (#360).

Intake snapshot: [`intake-snapshot-20261213.md`](./intake-snapshot-20261213.md)

`main` is **2 commits ahead** of `origin/main` (`b8b18feb` publish notes; `01c5994c` intake/manifest). Push after the first land loop once §4.3a is green (F8). Packet/authoring files are uncommitted until the operator asks for a commit.

---

## Composition audit

| Bucket | Selected | Profile limit | Status |
|--------|----------|---------------|--------|
| Documentation | 3 (CONTRIBUTING; runbook quota-risk leftover; #361 operator docs) | 2–4 | PASS |
| Bug fixes | 3 (doctor PATH remediations; #361 contract change-list; #361 reconcile helpers) | 3–5 | PASS with override note* |
| Enhancements | 1 (#360 File Scope allow-list) | 1–2 | PASS |
| **Total tasks** | 7 SP-* (all **S**) | 10–15 | WARN (under floor; empty pending backlog) |

\*Open backlog has **no `bug` labels**. Bug bucket filled with doctor remediations that contradict the dogfood CLI policy, plus fail-closed CheckResult burn-down that #361 still lists as remaining AC. Requires **operator override**.

**Profile audit:** PASS with operator override (bug-label empty backlog; total-count WARN)

---

## Dependency drift

| Check | Result |
|-------|--------|
| `npm outdated` | `@types/node` 22.20.4 → 26.6.12 latest; `eslint` 10.15.0 → 10.17.0; `globals` 17.14.0 → 17.15.0; `typebox` 1.3.34 → 1.4.9; `typescript` 6.0.3 → 7.0.2. `@earendil-works/pi-coding-agent` **not outdated** (locked **1.10.0**) |
| `npm audit` highs/criticals | **0** (2 low via `minimatch` under pi-coding-agent) |
| Action | **deferred**: no threshold fire. Peer agent is current. Toolchain majors (`typescript` 7, `@types/node` 26) deferred. Same-major eslint/globals/typebox patches deferred — enh slot used by #360. Low audit findings deferred (not high/critical). |

No existing open “Bump dependencies” / pi-coding-agent issue.

### Deps mini-table

| Package | Current | Latest | Action |
|---------|---------|--------|--------|
| @earendil-works/pi-coding-agent | 1.10.0 | 1.10.0 (not in `npm outdated`) | defer: current |
| @types/node | 22.20.4 | 26.6.12 | defer: toolchain major |
| typescript | 6.0.3 | 7.0.2 | defer: toolchain major |
| typebox | 1.3.34 | 1.4.9 | defer: same-major minor; enh slot used |
| eslint | 10.15.0 | 10.17.0 | defer: patch drift |
| globals | 17.14.0 | 17.15.0 | defer: patch drift |

GitHub Actions majors in `.github/workflows/*.yml`: `actions/checkout@v7`, `actions/setup-node@v7`, `actions/upload-artifact@v7`, `actions/github-script@v9` — no include signal this cycle.

---

## Selected tasks

| SP-ID | Issue | Bucket | Size | Title | Notes |
|-------|-------|--------|------|-------|-------|
| SP-947 | CONTRIBUTING gap (no issue) | docs | S | Add root `CONTRIBUTING.md` and link it from README/INDEX | v2.41 deferred this; README contributor row currently points only at `docs/INDEX.md` |
| SP-948 | runbook leftover | docs | S | Runbook: quota-risk doctor signal is shipped | Line ~693 still says the #248 optional AC is unimplemented; SP-700 / #251 already shipped the advisory |
| SP-949 | Partial #361 | docs | S | Operator docs for `CheckResult` `unknown` fail-closed | After SP-951/SP-952; runbook + gate/reconcile surfaces |
| SP-950 | doctor PATH | bug* | S | Doctor PATH-stale remediation prefers checkout CLI | `src/doctor/stale-path.mjs` still suggests `npm link`; dogfood policy is `node bin/spine.mjs` first |
| SP-951 | Partial #361 | bug* | S | Contract change-list: failed `git diff` is `unknown`, not empty | `src/batch/contract-exec.mjs` still maps failed diff to `[]`; fail-closed checks exist beside that list |
| SP-952 | Partial #361 | bug* | S | Reconcile git helpers surface `unknown` via CheckResult | Helpers still keep conservative `false`/`[]`; wire CheckResult so diagnosis/gate cannot treat unknown as a confident no |
| SP-953 | #360 | enh | S | Contract option: flag files added outside File Scope | `contract.enforceFileScope` `warn` \| `fail`; deny-list alone missed scratch files on stet |

**Release scope ID:** `SP-947,SP-948,SP-949,SP-950,SP-951,SP-952,SP-953`

**Serialize:** SP-949 after SP-951 and SP-952 (docs for the new unknown-check behavior). SP-951 and SP-952 share no File Scope if contract vs reconcile split holds. SP-950 is doctor-only. SP-953 is contract File Scope allow-list; keep it off the same wave as SP-951 if both must edit `src/batch/contract-exec.mjs` — serialize SP-953 after SP-951.

**Wave plan** (`node bin/spine.mjs plan SP-947,SP-948,SP-949,SP-950,SP-951,SP-952,SP-953`; `waves.maxTasks=4`, split mode):

```text
Wave 0 (4 tasks, 2 rounds, maxParallel 2):
  Round 1: SP-947 ∥ SP-948
  Round 2: SP-950 ∥ SP-951
Wave 1: SP-952
Wave 2: SP-949 ∥ SP-953
```

SP-953 serializes after SP-951 (`contract-exec.mjs`). SP-949 serializes after SP-948, SP-951, and SP-952. Analyze warned that the unsplit ready-set has 5 tasks; split mode rewrote it into the waves above. A pre-existing CONTEXT warning still names missing `_explore/engine-lanes-split/findings.md`.

---

## Sequence runner (Phase 4)

The manifest is the operator contract; the CLI takes the **scope ID string**, not the manifest file path. Use checkout CLI: `node bin/spine.mjs …`. Never `npm link`.

```bash
node bin/spine.mjs tasks validate SP-947 SP-948 SP-949 SP-950 SP-951 SP-952 SP-953
node bin/spine.mjs plan SP-947,SP-948,SP-949,SP-950,SP-951,SP-952,SP-953
node bin/spine.mjs run sequence SP-947,SP-948,SP-949,SP-950,SP-951,SP-952,SP-953 --dry-run
```

Per-wave manual loop (detached — omit `--attached`):

```bash
node bin/spine.mjs batch start SP-947,SP-948,SP-949,SP-950,SP-951,SP-952,SP-953 --wave N
node bin/spine.mjs status --diagnose
node bin/spine.mjs wait --until completed,failed,needs_integrate,needs_retry,aborted --timeout 4h --interval 60
node bin/spine.mjs gate approve && node bin/spine.mjs integrate && npm install && node bin/spine.mjs batch complete
```

**Regression gate** (after each integrate, before next wave):

```bash
npm run release:check 2>&1 | tee /tmp/pi-spine-post-integrate-wave-${WAVE:-main}.log
test "${PIPESTATUS[0]}" -eq 0
```

Do **not** use `| tail` alone for pass/fail — verify exit code.

**Operator gates** (human only):

1. **Approve this manifest** — set `Operator approved scope: yes`. **Phase 4 HARD STOP** without it.
2. `spine gate approve` per integrate wave
3. Publish approval before `npm version minor`

**Phase 3:** packets authored after the operator asked to create this release's spine tasks. **Phase 4:** do not start waves until the operator replies **approve release scope**.

---

## Gaps requiring new packets

| Issue | Bucket | Proposed SP-ID | Author with |
|-------|--------|----------------|-------------|
| CONTRIBUTING.md + README/INDEX links | docs | SP-947 | create-spine-tasks (lean) |
| runbook quota-risk leftover | docs | SP-948 | create-spine-tasks (lean) |
| Partial #361 operator docs | docs | SP-949 | create-spine-tasks (lean); serial after SP-951/SP-952 |
| doctor PATH remediation | bug* | SP-950 | create-spine-tasks (lean) |
| Partial #361 contract change-list | bug* | SP-951 | create-spine-tasks (lean) |
| Partial #361 reconcile helpers | bug* | SP-952 | create-spine-tasks (lean) |
| #360 File Scope allow-list | enh | SP-953 | create-spine-tasks (lean); serial after SP-951 if same hot file |

Next Task ID after authoring: **SP-954**.

Packets are authored under `spine-tasks/SP-947-*` … `SP-953-*`. Validate/analyze/plan before any wave. Commit packets only when the operator asks.

---

## Intake snapshot

| Issue # | Labels | Mapped SP-* | Bucket | Profile fit | Notes |
|---------|--------|-------------|--------|-------------|-------|
| — | — | SP-947 | docs | minor ✓ | CONTRIBUTING.md missing; README contributor path is INDEX only |
| — | — | SP-948 | docs | minor ✓ | Runbook still says quota-risk doctor signal is unimplemented |
| #395 | documentation, enhancement, P2 | SP-924 + SP-932 `.DONE` | docs | defer | Remaining AC needs shipped sidecar init (#392). Docs already say sidecar is not available |
| #361 | enhancement, P1 | SP-929 + SP-930 `.DONE` | bug* / docs | minor ✓ override | Shared type + gate posture landed; remaining call-site burn-down (contract + reconcile) plus operator docs |
| #360 | enhancement, P2 | — | enh | minor ✓ | File Scope allow-list for added files |
| #400 | enhancement, P2 | SP-934 + SP-942 `.DONE` | — | close-if-AC | Occupancy, subprocess phase, waiter callout appear landed. Optional status one-liner remains. Verify AC after this cycle; do not close until AC check |
| #339 | enhancement, P2 | — | enh | defer | Worker `-ne` isolation — larger |
| #341 | enhancement, P3 | — | enh | defer | Duplicate suite runs; P3 |
| #326 | enhancement, P2 | — | enh | defer | Final-review sample/rubric experiment; needs evidence pass first |
| #362 / #363 | enhancement, P2 | — | enh | defer | Accounting invariant / harnessHash — enh slot used by #360 |
| #317 / #312 | enhancement, P2 | — | enh | defer | agentSession context; supervisor journal cost |
| #324 | epic P1 | — | epic | defer | Brutal audit epic |
| #390–#396 | epic / enh / docs | — | epic | defer | Sidecar engine |
| #413–#427 | epic / enh | — | epic | defer | OpsSink / wave-room / transcript |
| #43, #127, #135, #209–#212, #225, #231, #364–#366, #408–#412 | enhancement | — | enh | defer | Outside this minor’s one enh slot |

Pending tasks after intake: **0**. Next Task ID: **SP-947**.

---

## Deferred backlog

| Item | Type | Rationale |
|------|------|-----------|
| #395 remaining | docs | Consumer sidecar default waits on #392; SP-932 already documented “not shipped” |
| #400 optional status one-liner | enh/docs | Core occupancy/waiter AC looks landed; remaining optional surface deferred |
| #339 | enh | Worker isolation — larger |
| #341 | enh | Duplicate suite runs (P3) |
| #326 | enh | Review-leniency study needs a sample pass |
| #362 / #363 | enh | Metrics identity / harnessHash |
| #317 / #312 | enh | agentSession / supervisor cost |
| #324 | epic P1 | Brutal audit epic |
| #390–#396 | epic | Sidecar engine |
| #413–#427 | epic/enh | OpsSink / wave-room / transcript |
| typescript 7 / @types/node 26 | dep | Toolchain majors deferred |
| eslint/globals/typebox patches | dep | Same-major drift; enh slot used |
| minimatch low audit | dep | Not high/critical |

---

## Risks and blockers

- Empty `bug`-label backlog — composition uses override; operator must accept counting doctor PATH remediations + #361 CheckResult burn-down as the bug quota
- Total task count 7 is under the minor 10–15 floor because pending SP-* is empty; WARN, not FAIL, with override
- SP-951 and SP-953 both likely touch contract verification — serialize; do not parallelize on `src/batch/contract-exec.mjs`
- SP-949 must wait for SP-951 and SP-952
- Doctor quota-risk advisory on zai/kimi pins (#251) — advisory only; keep `default` / GLM pin
- Doctor warns stet swap nearly exhausted, leftover worktrees, stale rules-manifest — local/operator hygiene, not worker packets. Operator may `spine rules sync` on `main`
- GitNexus `analyze` rewrites symbol counts in `AGENTS.md` / `CLAUDE.md`; restore those before preflight
- `main` is 1 commit ahead of `origin`; F8 push after first green land loop
- Doctor PATH warning currently suggests `npm link`; this release cycle uses checkout `node bin/spine.mjs` and must not `npm link`

---

## Publish checklist (Phase 5–6)

- [ ] All release-scoped tasks `.DONE` on `main`
- [ ] Post-integrate `release:check` green after **each wave** (log paths recorded)
- [ ] `spine preflight` green
- [ ] `npm run release:check` green on final `HEAD` (typecheck, lint, tests, coverage — CI parity)
- [ ] CI workflow green on `HEAD` (`gh run list` / watch)
- [ ] `git status` clean
- [ ] Operator approved publish bump type: minor
- [ ] `npm version minor` + `git push && git push --tags`
- [ ] `release.yml` succeeded (OIDC stage)
- [ ] Stage approved (2FA); `npm view pi-spine version` = 2.42.0
- [ ] Post-publish smoke per `docs/release/npm-publish.md`
- [ ] Release-scoped `Closes #NNN` issues CLOSED (none in this proposed scope; Partial #361 / Partial #360 if packets use Partial stay OPEN)

---

## Gate

**STOP.** Phase 4 (execute waves) requires explicit operator approval:

Reply **approve release scope** to start batches for `SP-947,SP-948,SP-949,SP-950,SP-951,SP-952,SP-953`, or name a different selection. Packets are authored; they are not committed.
