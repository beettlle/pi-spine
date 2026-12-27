// @ts-nocheck
/**
 * Orchestrator poll interval schema and resolvers (SP-452, GitHub #98).
 */

import { FILE_SCOPE_MODES } from "./file-scope-mode.mjs";
import { PROMPT_PROFILE_NAME_RE } from "../tasks/packet/parse-prompt.mjs";

/** Default attached milestone reporter poll interval. */
export const DEFAULT_ATTACHED_MILESTONE_POLL_MS = 2_000;

/** Default sequence batch terminal wait poll interval. */
export const DEFAULT_SEQUENCE_POLL_MS = 5_000;

/** Default dashboard SSE poll interval (wired in SP-453). */
export const DEFAULT_DASHBOARD_POLL_MS = 2_000;

/** Supported ready-set size policies (SP-916 / #403). */
export const WAVE_MODES = Object.freeze(["warn", "split", "fail"]);

/**
 * SP-983 / #470: how the planner honors `prefer` soft edges
 * (`waves.honorSoftEdges`).
 *
 * - `"tiebreak"` (default): SP-994 ordering plus free wave deferral — a
 *   same-wave `after` moves to the next topological wave only when that
 *   wave already exists and hosts none of `after`'s dependents, so the
 *   wave count never grows.
 * - `"strict"`: a same-wave `after` always moves behind its preferred
 *   predecessor, shifting transitive dependents as needed; the wave count
 *   may grow.
 * - `"off"`: the `prefer` section is ignored entirely — no rank
 *   tie-breaks, no deferral, no `plan.softEdges` report; the plan equals
 *   the no-`prefer` plan.
 */
export const HONOR_SOFT_EDGES_MODES = Object.freeze(["tiebreak", "strict", "off"]);

/** SP-983 / #470: default `waves.honorSoftEdges` mode. */
export const DEFAULT_WAVE_HONOR_SOFT_EDGES = "tiebreak";

/** Default maximum ready-set size; omitted wave config retains legacy warn-only behavior. */
export const DEFAULT_WAVE_MAX_TASKS = 4;
/** Default weight budget is disabled so existing configs retain count-only splitting. */
export const DEFAULT_WAVE_MAX_WEIGHT = null;
export const DEFAULT_WAVE_MODE = "warn";

/** Default hard cap for the sequence batch terminal wait (SP-802 / #307). */
export const DEFAULT_SEQUENCE_MAX_WAIT_MS = 24 * 60 * 60 * 1000;

/** Default no-progress window before the sequence wait exits as stalled (SP-802 / #307). */
export const DEFAULT_SEQUENCE_STALL_MS = 30 * 60 * 1000;

/** Lower bound for orchestrator poll intervals. */
export const MIN_ORCHESTRATOR_POLL_MS = 100;

/** Upper bound for orchestrator poll intervals. */
export const MAX_ORCHESTRATOR_POLL_MS = 60_000;

/** @type {Readonly<{ attachedMilestonePollMs: number; sequencePollMs: number; dashboardPollMs: number; sequenceMaxWaitMs: number; sequenceStallMs: number }>} */
export const ORCHESTRATOR_DEFAULTS = Object.freeze({
	attachedMilestonePollMs: DEFAULT_ATTACHED_MILESTONE_POLL_MS,
	sequencePollMs: DEFAULT_SEQUENCE_POLL_MS,
	dashboardPollMs: DEFAULT_DASHBOARD_POLL_MS,
	sequenceMaxWaitMs: DEFAULT_SEQUENCE_MAX_WAIT_MS,
	sequenceStallMs: DEFAULT_SEQUENCE_STALL_MS,
});

/**
 * Gitignored artifact roots the lane-commit sanitizer must not `git clean`.
 * `.review/` holds the stet session the worktreeSetupHook opened for the whole
 * lane; cleaning it breaks the next task's stet-gated contract (SP-844 / #349).
 *
 * @type {Readonly<string[]>}
 */
export const DEFAULT_LANE_COMMIT_KEEP_PATHS = Object.freeze([".review/"]);

/**
 * Resolve `lanes.laneCommitKeepPaths`. An explicit array replaces the default;
 * anything else (unset, wrong type) falls back to it. Entries are trimmed;
 * empty entries are dropped, so `[""]` degrades to "no keeps".
 *
 * @param {{ config?: Record<string, any> }} [options]
 * @returns {string[]}
 */
export function resolveLaneCommitKeepPaths({ config = {} } = {}) {
	const raw = config?.lanes?.laneCommitKeepPaths;
	if (!Array.isArray(raw)) {
		return [...DEFAULT_LANE_COMMIT_KEEP_PATHS];
	}
	const paths = [];
	for (const entry of raw) {
		if (typeof entry !== "string") continue;
		const trimmed = entry.trim();
		if (trimmed === "") continue;
		paths.push(trimmed);
	}
	return paths;
}

/**
 * Validate `waves.maxTasks`, `waves.maxWeight`, `waves.mode`, and the opt-in
 * Review-Level-2 policy caps (SP-916 / #403, SP-919 / #406, SP-980 / #453).
 * Missing values are valid and receive defaults during config loading; a null
 * maxWeight explicitly disables weight-aware packing and null/omitted policy
 * caps disable policy splitting. Malformed values fail closed with a
 * field-specific repair hint.
 *
 * @param {Record<string, any>} config
 * @returns {null | { code: string; message: string; suggestedCommand: string }}
 */
export function validateWavesConfig(config) {
	const waves = config?.waves;
	if (waves == null) {
		return null;
	}
	if (!isPlainObject(waves)) {
		return {
			code: "CONFIG_WAVES_INVALID",
			message: "waves must be an object when set",
			suggestedCommand: "spine init --force",
		};
	}
	if (
		waves.maxTasks != null &&
		(typeof waves.maxTasks !== "number" ||
			!Number.isInteger(waves.maxTasks) ||
			waves.maxTasks < 1)
	) {
		return {
			code: "CONFIG_WAVES_INVALID",
			message: "waves.maxTasks must be a positive integer when set",
			suggestedCommand: "spine settings set waves.maxTasks 4",
		};
	}
	if (
		waves.maxWeight != null &&
		(typeof waves.maxWeight !== "number" ||
			!Number.isInteger(waves.maxWeight) ||
			waves.maxWeight < 1)
	) {
		return {
			code: "CONFIG_WAVES_INVALID",
			message: "waves.maxWeight must be a positive integer or null when set",
			suggestedCommand: "spine settings set waves.maxWeight 6",
		};
	}
	// SP-980 / #453: opt-in Review-Level-2 policy caps, both default-off. A cap
	// set but satisfied by every ready-set leaves plans untouched.
	if (
		waves.maxReviewLevel2 != null &&
		(typeof waves.maxReviewLevel2 !== "number" ||
			!Number.isInteger(waves.maxReviewLevel2) ||
			waves.maxReviewLevel2 < 1)
	) {
		return {
			code: "CONFIG_WAVES_INVALID",
			message: "waves.maxReviewLevel2 must be a positive integer when set",
			suggestedCommand: "spine settings set waves.maxReviewLevel2 1",
		};
	}
	if (
		waves.reviewLevel2MaxPartners != null &&
		(typeof waves.reviewLevel2MaxPartners !== "number" ||
			!Number.isInteger(waves.reviewLevel2MaxPartners) ||
			waves.reviewLevel2MaxPartners < 0)
	) {
		return {
			code: "CONFIG_WAVES_INVALID",
			message: "waves.reviewLevel2MaxPartners must be a non-negative integer when set",
			suggestedCommand: "spine settings set waves.reviewLevel2MaxPartners 1",
		};
	}
	if (waves.mode != null && !WAVE_MODES.includes(waves.mode)) {
		return {
			code: "CONFIG_WAVES_INVALID",
			message: `waves.mode must be one of ${WAVE_MODES.map((mode) => JSON.stringify(mode)).join(" | ")} when set`,
			suggestedCommand: 'spine settings set waves.mode "split"',
		};
	}
	// SP-983 / #470: soft-edge handling mode. Absent values are valid and
	// default to "tiebreak" at read time (src/planner/index.mjs); anything set
	// must match a HONOR_SOFT_EDGES_MODES entry exactly.
	if (waves.honorSoftEdges != null && !HONOR_SOFT_EDGES_MODES.includes(waves.honorSoftEdges)) {
		return {
			code: "CONFIG_WAVES_INVALID",
			message: `waves.honorSoftEdges must be one of ${HONOR_SOFT_EDGES_MODES.map((mode) => JSON.stringify(mode)).join(" | ")} when set`,
			suggestedCommand: 'spine settings set waves.honorSoftEdges "tiebreak"',
		};
	}
	// SP-979 / #471: extra heavy-verify regex sources appended to the planner
	// defaults. Absent/null means defaults only. Every entry must be a
	// non-empty string that compiles with the "i" flag, so a malformed source
	// fails here at config load instead of mid-plan.
	if (waves.heavyVerifyPatterns != null) {
		const patterns = waves.heavyVerifyPatterns;
		if (!Array.isArray(patterns)) {
			return {
				code: "CONFIG_WAVES_INVALID",
				message:
					"waves.heavyVerifyPatterns must be an array of non-empty regex source strings when set",
				suggestedCommand: 'spine settings set waves.heavyVerifyPatterns "\\bmy-heavy-target\\b"',
			};
		}
		for (const pattern of patterns) {
			if (typeof pattern !== "string" || pattern.trim() === "") {
				return {
					code: "CONFIG_WAVES_INVALID",
					message: "waves.heavyVerifyPatterns entries must be non-empty regex source strings",
					suggestedCommand: 'spine settings set waves.heavyVerifyPatterns "\\bmy-heavy-target\\b"',
				};
			}
			try {
				new RegExp(pattern, "i");
			} catch {
				return {
					code: "CONFIG_WAVES_INVALID",
					message: `waves.heavyVerifyPatterns contains an invalid regex source: ${JSON.stringify(pattern)}`,
					suggestedCommand: 'spine settings set waves.heavyVerifyPatterns "\\bmy-heavy-target\\b"',
				};
			}
		}
	}
	return null;
}

// --- Lanes File Scope mode (SP-906 / #399) ---

/**
 * Validate `lanes.fileScopeMode` (SP-906 / #399). Absent values are valid —
 * `resolveFileScopeMode` defaults them to "strict" — and anything set must
 * match a `FILE_SCOPE_MODES` entry exactly. Unknown values fail closed with a
 * path-specific error instead of silently falling back to a default.
 *
 * @param {Record<string, any>} config
 * @returns {null | { code: string; message: string; suggestedCommand: string }}
 */
export function validateLanesFileScopeModeConfig(config) {
	const raw = config?.lanes?.fileScopeMode;
	if (raw == null) {
		return null;
	}
	if (typeof raw === "string" && FILE_SCOPE_MODES.includes(raw)) {
		return null;
	}
	return {
		code: "CONFIG_LANES_INVALID",
		message: `lanes.fileScopeMode must be one of ${FILE_SCOPE_MODES.map((m) => JSON.stringify(m)).join(" | ")} when set (got ${JSON.stringify(raw)})`,
		suggestedCommand: 'spine settings set lanes.fileScopeMode "strict"',
	};
}

// --- Lanes per-profile concurrency cap (SP-993 / #453) ---

/**
 * Validate `lanes.maxConcurrentByProfile` (SP-993 / #453). Absent/null values
 * are valid and disable the cap (default-off: every existing plan stays
 * byte-identical). When set it must be a plain object mapping a profile name
 * — the same `PROMPT_PROFILE_NAME_RE` the `**Profile:**` packet field accepts
 * — to a positive integer: at most N tasks with that profile per emitted
 * wave. Malformed names or values fail closed with a repair hint instead of
 * silently ignoring the map.
 *
 * @param {Record<string, any>} config
 * @returns {null | { code: string; message: string; suggestedCommand: string }}
 */
export function validateLanesMaxConcurrentByProfileConfig(config) {
	const raw = config?.lanes?.maxConcurrentByProfile;
	if (raw == null) {
		return null;
	}
	if (!isPlainObject(raw)) {
		return {
			code: "CONFIG_LANES_INVALID",
			message: "lanes.maxConcurrentByProfile must be an object mapping profile names to positive integers when set",
			suggestedCommand: 'spine settings set lanes.maxConcurrentByProfile \'{"budget":2}\'',
		};
	}
	for (const [profile, cap] of Object.entries(raw)) {
		if (!PROMPT_PROFILE_NAME_RE.test(profile)) {
			return {
				code: "CONFIG_LANES_INVALID",
				message: `lanes.maxConcurrentByProfile key ${JSON.stringify(profile)} is not a valid profile name (allowed characters: A-Z a-z 0-9 . _ -)`,
				suggestedCommand: 'spine settings set lanes.maxConcurrentByProfile \'{"budget":2}\'',
			};
		}
		if (typeof cap !== "number" || !Number.isInteger(cap) || cap < 1) {
			return {
				code: "CONFIG_LANES_INVALID",
				message: `lanes.maxConcurrentByProfile.${profile} must be a positive integer when set`,
				suggestedCommand: `spine settings set lanes.maxConcurrentByProfile \'{"${profile}":2}\'`,
			};
		}
	}
	return null;
}

/**
 * @param {unknown} value
 * @param {string} fieldLabel
 * @returns {{ ok: true, value: number } | { ok: false, code: string, message: string, suggestedCommand: string }}
 */
function validatePositivePollMs(value, fieldLabel) {
	if (value == null) {
		return { ok: true, value: 0 };
	}
	const parsed = Number(value);
	if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed <= 0) {
		return {
			ok: false,
			code: "CONFIG_ORCHESTRATOR_INVALID",
			message: `${fieldLabel} must be a positive integer when set`,
			suggestedCommand: "spine init --force",
		};
	}
	if (parsed < MIN_ORCHESTRATOR_POLL_MS || parsed > MAX_ORCHESTRATOR_POLL_MS) {
		return {
			ok: false,
			code: "CONFIG_ORCHESTRATOR_INVALID",
			message: `${fieldLabel} must be between ${MIN_ORCHESTRATOR_POLL_MS} and ${MAX_ORCHESTRATOR_POLL_MS}`,
			suggestedCommand: "spine init --force",
		};
	}
	return { ok: true, value: parsed };
}

/**
 * Positive-integer validation without the poll-interval range clamp: wait/stall
 * budgets legitimately exceed MAX_ORCHESTRATOR_POLL_MS (SP-802 / #307).
 *
 * @param {unknown} value
 * @param {string} fieldLabel
 * @returns {{ ok: true, value: number } | { ok: false, code: string, message: string, suggestedCommand: string }}
 */
function validatePositiveDurationMs(value, fieldLabel) {
	if (value == null) {
		return { ok: true, value: 0 };
	}
	const parsed = Number(value);
	if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed <= 0) {
		return {
			ok: false,
			code: "CONFIG_ORCHESTRATOR_INVALID",
			message: `${fieldLabel} must be a positive integer when set`,
			suggestedCommand: "spine init --force",
		};
	}
	return { ok: true, value: parsed };
}

/**
 * @param {Record<string, any>} config
 * @returns {null | { code: string; message: string; suggestedCommand: string }}
 */
export function validateOrchestratorConfig(config) {
	const orchestrator = config.orchestrator;
	if (orchestrator == null) {
		return null;
	}
	if (typeof orchestrator !== "object" || Array.isArray(orchestrator)) {
		return {
			code: "CONFIG_ORCHESTRATOR_INVALID",
			message: "orchestrator must be an object when set",
			suggestedCommand: "spine init --force",
		};
	}

	for (const [key, label] of [
		["attachedMilestonePollMs", "orchestrator.attachedMilestonePollMs"],
		["sequencePollMs", "orchestrator.sequencePollMs"],
		["dashboardPollMs", "orchestrator.dashboardPollMs"],
	]) {
		const result = validatePositivePollMs(orchestrator[key], label);
		if (!result.ok) {
			return result;
		}
	}

	for (const [key, label] of [
		["sequenceMaxWaitMs", "orchestrator.sequenceMaxWaitMs"],
		["sequenceStallMs", "orchestrator.sequenceStallMs"],
	]) {
		const result = validatePositiveDurationMs(orchestrator[key], label);
		if (!result.ok) {
			return result;
		}
	}

	return null;
}

/**
 * @param {object} [params]
 * @param {object} [params.config]
 */
export function resolveAttachedMilestonePollMs({ config = {} } = {}) {
	const configured = Number(config.orchestrator?.attachedMilestonePollMs);
	if (Number.isFinite(configured) && configured > 0) {
		return Math.min(Math.max(configured, MIN_ORCHESTRATOR_POLL_MS), MAX_ORCHESTRATOR_POLL_MS);
	}
	return DEFAULT_ATTACHED_MILESTONE_POLL_MS;
}

/**
 * @param {object} [params]
 * @param {object} [params.config]
 */
export function resolveSequencePollMs({ config = {} } = {}) {
	const configured = Number(config.orchestrator?.sequencePollMs);
	if (Number.isFinite(configured) && configured > 0) {
		return Math.min(Math.max(configured, MIN_ORCHESTRATOR_POLL_MS), MAX_ORCHESTRATOR_POLL_MS);
	}
	return DEFAULT_SEQUENCE_POLL_MS;
}

/**
 * @param {object} [params]
 * @param {object} [params.config]
 */
export function resolveDashboardPollMs({ config = {} } = {}) {
	const configured = Number(config.orchestrator?.dashboardPollMs);
	if (Number.isFinite(configured) && configured > 0) {
		return Math.min(Math.max(configured, MIN_ORCHESTRATOR_POLL_MS), MAX_ORCHESTRATOR_POLL_MS);
	}
	return DEFAULT_DASHBOARD_POLL_MS;
}

/**
 * @param {object} [params]
 * @param {object} [params.config]
 */
export function resolveSequenceMaxWaitMs({ config = {} } = {}) {
	const configured = Number(config.orchestrator?.sequenceMaxWaitMs);
	if (Number.isFinite(configured) && configured > 0) {
		return configured;
	}
	return DEFAULT_SEQUENCE_MAX_WAIT_MS;
}

/**
 * @param {object} [params]
 * @param {object} [params.config]
 */
export function resolveSequenceStallMs({ config = {} } = {}) {
	const configured = Number(config.orchestrator?.sequenceStallMs);
	if (Number.isFinite(configured) && configured > 0) {
		return configured;
	}
	return DEFAULT_SEQUENCE_STALL_MS;
}

// --- Integrations (SP-887 / #383; forge-neutral rename SP-890 / #387) ---

/**
 * Validate `integrations.issues` (forge-neutral issue-tracker section, #387).
 * Structural only: `provider` must be a string when set (defaults to "github"
 * via INTEGRATIONS_DEFAULTS) and `syncOnLand` must be a boolean when set
 * (defaults to false). Absent values are valid. The legacy `integrations.github`
 * key is rejected fail-closed — no silent alias (#387).
 *
 * @param {Record<string, any>} config
 * @returns {null | { code: string; message: string; suggestedCommand: string }}
 */
export function validateIntegrationsConfig(config) {
	const integrations = config?.integrations;
	if (integrations == null) {
		return null;
	}
	if (!isPlainObject(integrations)) {
		return {
			code: "CONFIG_INTEGRATIONS_INVALID",
			message: "integrations must be an object when set",
			suggestedCommand: "spine init --force",
		};
	}
	if ("github" in integrations) {
		return {
			code: "CONFIG_INTEGRATIONS_INVALID",
			message: 'integrations.github is no longer supported — rename it to integrations.issues (the default provider remains "github")',
			suggestedCommand: 'Edit .spine/spine-config.json: rename integrations.github to integrations.issues, e.g. "issues": { "provider": "github", "syncOnLand": true }',
		};
	}
	const issues = integrations.issues;
	if (issues == null) {
		return null;
	}
	if (!isPlainObject(issues)) {
		return {
			code: "CONFIG_INTEGRATIONS_INVALID",
			message: "integrations.issues must be an object when set",
			suggestedCommand: "Edit .spine/spine-config.json: integrations.issues must be an object",
		};
	}
	if (issues.provider != null && typeof issues.provider !== "string") {
		return {
			code: "CONFIG_INTEGRATIONS_INVALID",
			message: "integrations.issues.provider must be a string when set",
			suggestedCommand: 'Edit .spine/spine-config.json: set integrations.issues.provider to "github"',
		};
	}
	if (issues.syncOnLand != null && typeof issues.syncOnLand !== "boolean") {
		return {
			code: "CONFIG_INTEGRATIONS_INVALID",
			message: "integrations.issues.syncOnLand must be a boolean when set",
			suggestedCommand: "Edit .spine/spine-config.json: set integrations.issues.syncOnLand to true or false",
		};
	}
	return null;
}

// --- Named agent model profiles (SP-664 / GitHub #216) ---

/**
 * Model-field accessors shared by schema validation and doctor checks.
 * Each accessor reads a model id from an `agents`-shaped object
 * (the base `agents` section or any named `agents.profiles.<name>` entry).
 * @type {ReadonlyArray<{ rel: string, get: (agents: any) => unknown }>}
 */
export const AGENT_MODEL_ACCESSORS = Object.freeze([
	{ rel: "worker.model", get: (agents) => agents?.worker?.model },
	{ rel: "reviewer.model", get: (agents) => agents?.reviewer?.model },
	{ rel: "reviewer.plan.model", get: (agents) => agents?.reviewer?.plan?.model },
	{ rel: "reviewer.code.model", get: (agents) => agents?.reviewer?.code?.model },
	{ rel: "reviewer.final.model", get: (agents) => agents?.reviewer?.final?.model },
	{ rel: "supervisor.model", get: (agents) => agents?.supervisor?.model },
]);

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isPlainObject(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Type-check every model field reachable from an agents-shaped object so malformed
 * profile sections (e.g. numeric model ids) fail fast at validation time rather than
 * surfacing later as a downstream spawn error.
 *
 * @param {any} agents An agents-shaped object (base section or named profile).
 * @param {string} label Dotted prefix used in error messages.
 * @returns {null | { code: string; message: string; suggestedCommand: string }}
 */
function validateAgentSectionModelTypes(agents, label) {
	for (const { rel, get } of AGENT_MODEL_ACCESSORS) {
		const value = get(agents);
		if (value != null && typeof value !== "string") {
			return {
				code: "CONFIG_AGENT_PROFILE_INVALID",
				message: `${label}.${rel} must be a string when set`,
				suggestedCommand: "spine init --force",
			};
		}
	}
	return null;
}

/**
 * SP-819 / #334: type-check `reviewer.loadUserExtensions` (boolean, default false) wherever
 * a reviewer section appears: the base `agents.reviewer` and any
 * `agents.profiles.<name>.reviewer`. Absent values are valid (defaults to false).
 *
 * @param {any} reviewer A reviewer-shaped section (may be undefined or a non-object).
 * @param {string} label Dotted path used in the error message.
 * @param {string} suggestedCommand Repair hint shown to the operator.
 * @returns {null | { code: string; message: string; suggestedCommand: string }}
 */
function validateReviewerLoadUserExtensions(reviewer, label, suggestedCommand) {
	if (
		isPlainObject(reviewer) &&
		reviewer.loadUserExtensions != null &&
		typeof reviewer.loadUserExtensions !== "boolean"
	) {
		return {
			code: "CONFIG_AGENT_PROFILE_INVALID",
			message: `${label}.loadUserExtensions must be a boolean when set`,
			suggestedCommand,
		};
	}
	return null;
}

/**
 * Validate `agents.profiles`, `agents.activeProfile`, and `agents.escalatePolicy`.
 *
 * Named profiles mirror the base `worker`/`reviewer`/`supervisor` shape; the active
 * profile is resolved over base at load time (see `applyActiveAgentProfile`).
 * Structural validation only — canonical model-id format is checked by `spine doctor`.
 *
 * @param {Record<string, any>} config
 * @returns {null | { code: string; message: string; suggestedCommand: string }}
 */
export function validateAgentProfilesConfig(config) {
	const agents = config?.agents;
	if (agents == null || !isPlainObject(agents)) {
		return null;
	}

	const reviewerLoadError = validateReviewerLoadUserExtensions(
		agents.reviewer,
		"agents.reviewer",
		"spine settings set agents.reviewer.loadUserExtensions false",
	);
	if (reviewerLoadError) return reviewerLoadError;

	const profiles = agents.profiles;
	if (profiles != null) {
		if (!isPlainObject(profiles)) {
			return {
				code: "CONFIG_AGENT_PROFILE_INVALID",
				message: "agents.profiles must be an object keyed by profile name",
				suggestedCommand: "spine init --force",
			};
		}
		for (const [name, profile] of Object.entries(profiles)) {
			if (!isPlainObject(profile)) {
				return {
					code: "CONFIG_AGENT_PROFILE_INVALID",
					message: `agents.profiles.${name} must be an object mirroring worker/reviewer/supervisor`,
					suggestedCommand: "spine init --force",
				};
			}
			const shapeError = validateAgentSectionModelTypes(profile, `agents.profiles.${name}`);
			if (shapeError) return shapeError;
			const profileReviewerError = validateReviewerLoadUserExtensions(
				profile.reviewer,
				`agents.profiles.${name}.reviewer`,
				"spine init --force",
			);
			if (profileReviewerError) return profileReviewerError;
			// SP-832 / #355: profile-level reviewer profile; must name another defined profile.
			if (profile.reviewerProfile != null) {
				if (typeof profile.reviewerProfile !== "string") {
					return {
						code: "CONFIG_AGENT_PROFILE_INVALID",
						message: `agents.profiles.${name}.reviewerProfile must be a string when set`,
						suggestedCommand: "spine init --force",
					};
				}
				const reviewerTarget = profile.reviewerProfile.trim();
				if (reviewerTarget !== "" && reviewerTarget === name) {
					return {
						code: "CONFIG_AGENT_PROFILE_INVALID",
						message: `agents.profiles.${name}.reviewerProfile must not name the profile itself`,
						suggestedCommand: "spine settings set agents.reviewerProfile default",
					};
				}
				if (reviewerTarget !== "" && !Object.prototype.hasOwnProperty.call(profiles, reviewerTarget)) {
					return {
						code: "CONFIG_AGENT_PROFILE_INVALID",
						message: `agents.profiles.${name}.reviewerProfile "${reviewerTarget}" does not match a defined agents.profiles entry`,
						suggestedCommand: "spine settings set agents.reviewerProfile default",
					};
				}
			}
		}
	}

	const activeProfile = agents.activeProfile;
	if (activeProfile != null) {
		if (typeof activeProfile !== "string") {
			return {
				code: "CONFIG_AGENT_PROFILE_INVALID",
				message: "agents.activeProfile must be a string when set",
				suggestedCommand: "spine settings set agents.activeProfile default",
			};
		}
		const trimmed = activeProfile.trim();
		// An empty/whitespace value clears the active profile; otherwise it must name a real profile.
		if (
			trimmed !== "" &&
			(!isPlainObject(profiles) || !Object.prototype.hasOwnProperty.call(profiles, trimmed))
		) {
			return {
				code: "CONFIG_AGENT_PROFILE_INVALID",
				message: `agents.activeProfile "${trimmed}" does not match a defined agents.profiles entry`,
				suggestedCommand: "spine settings set agents.activeProfile default",
			};
		}
	}

	// SP-805 / #329: profile used when quota fallback kicks in; same membership rule as activeProfile.
	const quotaFallbackProfile = agents.quotaFallbackProfile;
	if (quotaFallbackProfile != null) {
		if (typeof quotaFallbackProfile !== "string") {
			return {
				code: "CONFIG_AGENT_PROFILE_INVALID",
				message: "agents.quotaFallbackProfile must be a string when set",
				suggestedCommand: "spine settings set agents.quotaFallbackProfile default",
			};
		}
		const fallbackTarget = quotaFallbackProfile.trim();
		// An empty string unsets the fallback profile; otherwise it must name a real profile.
		if (
			fallbackTarget !== "" &&
			(!isPlainObject(profiles) || !Object.prototype.hasOwnProperty.call(profiles, fallbackTarget))
		) {
			return {
				code: "CONFIG_AGENT_PROFILE_INVALID",
				message: `agents.quotaFallbackProfile "${fallbackTarget}" does not match a defined agents.profiles entry`,
				suggestedCommand: "spine settings set agents.quotaFallbackProfile default",
			};
		}
	}

	// SP-832 / #355: profile whose reviewer block reviews all workers; same membership rule as quotaFallbackProfile.
	const reviewerProfile = agents.reviewerProfile;
	if (reviewerProfile != null) {
		if (typeof reviewerProfile !== "string") {
			return {
				code: "CONFIG_AGENT_PROFILE_INVALID",
				message: "agents.reviewerProfile must be a string when set",
				suggestedCommand: "spine settings set agents.reviewerProfile default",
			};
		}
		const reviewerTarget = reviewerProfile.trim();
		// An empty string unsets the reviewer profile; otherwise it must name a real profile.
		if (
			reviewerTarget !== "" &&
			(!isPlainObject(profiles) || !Object.prototype.hasOwnProperty.call(profiles, reviewerTarget))
		) {
			return {
				code: "CONFIG_AGENT_PROFILE_INVALID",
				message: `agents.reviewerProfile "${reviewerTarget}" does not match a defined agents.profiles entry`,
				suggestedCommand: "spine settings set agents.reviewerProfile default",
			};
		}
	}

	const escalatePolicy = agents.escalatePolicy;
	if (escalatePolicy != null) {
		if (!isPlainObject(escalatePolicy)) {
			return {
				code: "CONFIG_AGENT_PROFILE_INVALID",
				message: "agents.escalatePolicy must be an object when set",
				suggestedCommand: "spine init --force",
			};
		}
		if (escalatePolicy.enabled != null && typeof escalatePolicy.enabled !== "boolean") {
			return {
				code: "CONFIG_AGENT_PROFILE_INVALID",
				message: "agents.escalatePolicy.enabled must be a boolean when set",
				suggestedCommand: "spine settings set agents.escalatePolicy.enabled true",
			};
		}
		if (escalatePolicy.toProfile != null) {
			if (typeof escalatePolicy.toProfile !== "string") {
				return {
					code: "CONFIG_AGENT_PROFILE_INVALID",
					message: "agents.escalatePolicy.toProfile must be a string when set",
					suggestedCommand: "spine init --force",
				};
			}
			const target = escalatePolicy.toProfile.trim();
			if (
				target !== "" &&
				(!isPlainObject(profiles) || !Object.prototype.hasOwnProperty.call(profiles, target))
			) {
				return {
					code: "CONFIG_AGENT_PROFILE_INVALID",
					message: `agents.escalatePolicy.toProfile "${target}" does not match a defined agents.profiles entry`,
					suggestedCommand: "spine settings set agents.escalatePolicy.toProfile hard",
				};
			}
		}
	}

	return null;
}
