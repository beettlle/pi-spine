/**
 * spine-config.json v2.0 default sections (handoff §6.2).
 * Contract defaults are added in SP-142.
 */

import {
	DEFAULT_WAVE_MAX_TASKS,
	DEFAULT_WAVE_MAX_WEIGHT,
	DEFAULT_WAVE_MODE,
	ORCHESTRATOR_DEFAULTS,
} from "./spine-config-schema.mjs";

/**
 * `maxCodeReviewAttempts` / `maxPlanReviewAttempts` default to `null` (= unset), which
 * falls back to `maxFinalAttempts` at the phase runners (SP-725 / #265). Numeric defaults
 * here would be merged into every loaded config by `applyConfigDefaults` and silently
 * clobber a custom `maxFinalAttempts`, so `null` keeps existing configs behavior-identical.
 *
 * @type {Readonly<{ requireFinalVerdict: boolean; maxFinalAttempts: number; maxCodeReviewAttempts: number | null; maxPlanReviewAttempts: number | null }>}
 */
export const REVIEW_DEFAULTS = Object.freeze({
	requireFinalVerdict: true,
	maxFinalAttempts: 3,
	maxCodeReviewAttempts: null,
	maxPlanReviewAttempts: null,
});

/** @type {Readonly<{ maxTasks: number; maxWeight: number | null; mode: "warn" | "split" | "fail" }>} */
export const WAVE_DEFAULTS = Object.freeze({
	maxTasks: DEFAULT_WAVE_MAX_TASKS,
	maxWeight: DEFAULT_WAVE_MAX_WEIGHT,
	mode: DEFAULT_WAVE_MODE,
});

/** @type {Readonly<{ path: string; autoWriteOn: readonly string[] }>} */
export const HANDOFF_DEFAULTS = Object.freeze({
	path: ".spine/handoff.md",
	autoWriteOn: Object.freeze(["session_start"]),
});

/** @type {Readonly<{ enabled: boolean; path: string }>} */
export const METRICS_DEFAULTS = Object.freeze({
	enabled: true,
	path: ".spine/run-metrics.jsonl",
});

/** @type {Readonly<{ mode: string; legacyTaskIdPrefixes: readonly string[] }>} */
export const CONTRACT_DEFAULTS = Object.freeze({
	mode: "required",
	legacyTaskIdPrefixes: Object.freeze(["TP-"]),
});

/**
 * Conflicted paths outside a lane File Scope that keep prefer-orch auto-resolution
 * (SP-798 / #304). A conflicted path outside File Scope is only auto-resolved when
 * it matches one of these globs — and the discarded lane blob is journaled; every
 * other out-of-scope conflict fails closed so lane-committed work is never silently
 * discarded.
 */
const OUT_OF_SCOPE_MERGE_ALLOW_LIST_DEFAULT = Object.freeze([
	".spine/rules-manifest.json",
	"package-lock.json",
	"**/package-lock.json",
]);

/** @type {Readonly<{ cleanupWorktreesOnComplete: boolean; outOfScopeMergeAllowList: readonly string[]; fileScopeMode: "strict" | "advisory" }>} */
export const LANES_DEFAULTS = Object.freeze({
	cleanupWorktreesOnComplete: true,
	outOfScopeMergeAllowList: OUT_OF_SCOPE_MERGE_ALLOW_LIST_DEFAULT,
	fileScopeMode: "strict",
});

/** @type {Readonly<{ isolatedWorktree: boolean; allowHumanOnBaseBranch: "warn" | "block" | "allow" }>} */
export const INTEGRATE_DEFAULTS = Object.freeze({
	isolatedWorktree: true,
	allowHumanOnBaseBranch: "warn",
});

/**
 * Third-party integrations (SP-887 / #383; forge-neutral rename SP-890 / #387).
 * The section is the `issues` umbrella with a `provider` field: only the default
 * provider `"github"` has a working backend today, and `syncOnLand` stays opt-in
 * so the key reads as an explicit, documented default rather than an accidental
 * undefined. The legacy `integrations.github` key is rejected fail-closed at
 * validation time — no silent alias.
 *
 * @type {Readonly<{ issues: Readonly<{ provider: string; syncOnLand: boolean }> }>} */
export const INTEGRATIONS_DEFAULTS = Object.freeze({
	issues: Object.freeze({ provider: "github", syncOnLand: false }),
});

/** @type {Readonly<{ waves: typeof WAVE_DEFAULTS; review: typeof REVIEW_DEFAULTS; handoff: typeof HANDOFF_DEFAULTS; metrics: typeof METRICS_DEFAULTS; contract: typeof CONTRACT_DEFAULTS; lanes: typeof LANES_DEFAULTS; integrate: typeof INTEGRATE_DEFAULTS; integrations: typeof INTEGRATIONS_DEFAULTS; orchestrator: typeof ORCHESTRATOR_DEFAULTS }>} */
export const CONFIG_V2_SECTION_DEFAULTS = Object.freeze({
	waves: WAVE_DEFAULTS,
	review: REVIEW_DEFAULTS,
	handoff: HANDOFF_DEFAULTS,
	metrics: METRICS_DEFAULTS,
	contract: CONTRACT_DEFAULTS,
	lanes: LANES_DEFAULTS,
	integrate: INTEGRATE_DEFAULTS,
	integrations: INTEGRATIONS_DEFAULTS,
	orchestrator: ORCHESTRATOR_DEFAULTS,
});
