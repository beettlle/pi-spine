// @ts-nocheck
/**
 * FR-CFG-03 editable spine-config field registry (TP-032).
 * Pure validation — no filesystem writes.
 *
 * FR-CFG-04 (TP-046): `paths.tasksRoot` and `lanes.maxParallel` may be overridden at
 * runtime by `SPINE_TASKS_ROOT` and `SPINE_MAX_LANES` (precedence: env > file).
 * Only `lanes.maxParallel` is editable via `spine settings set`; tasks root is env/file only.
 */

import {
	CONTRACT_ENFORCE_FILE_SCOPE_POLICIES,
	CONTRACT_TEST_COMMAND_MAX_LENGTH_MAX,
	CONTRACT_TEST_COMMAND_MAX_LENGTH_MIN,
	CONTRACT_TEST_TIMEOUT_MAX_MS,
	CONTRACT_TEST_TIMEOUT_MIN_MS,
} from "./contract.mjs";

/** @typedef {"boolean" | "number" | "string" | "enum" | "stringList"} SettingFieldType */

/**
 * @typedef {object} SettingField
 * @property {string} path Dotted path into spine-config.json
 * @property {string} label Human-readable label
 * @property {SettingFieldType} type
 * @property {number} [min]
 * @property {number} [max]
 * @property {string[]} [enum]
 * @property {boolean} [caseSensitive] When true, enum values match exactly (no lowercasing)
 * @property {boolean} [optional] When true, empty string is allowed for string fields
 */

/** @type {readonly SettingField[]} */
export const SETTINGS_FIELDS = Object.freeze([
	{
		path: "lanes.maxParallel",
		label: "Max parallel lanes",
		type: "number",
		min: 1,
		max: 32,
	},
	{
		path: "lanes.workerBackend",
		label: "Worker execution backend",
		type: "enum",
		enum: ["subprocess", "agentSession"],
		caseSensitive: true,
	},
	{
		path: "lanes.autoIntegrateBetweenWaves",
		label: "Auto integrate between waves",
		type: "boolean",
	},
	{
		path: "lanes.laneCommitKeepPaths",
		label: "Lane commit keep paths (comma-separated gitignored roots the sanitizer preserves, e.g. .review/)",
		type: "stringList",
	},
	{
		path: "waves.maxTasks",
		label: "Ready-set chunk max tasks (planner capacity split)",
		type: "number",
		min: 1,
		max: 64,
	},
	{
		path: "waves.maxWeight",
		label: "Ready-set chunk max weight (S=1 M=2 L=3 XL=4; null disables via omit/config)",
		type: "number",
		min: 1,
		max: 64,
	},
	{
		path: "waves.maxReviewLevel2",
		label: "Max Review Level >= 2 tasks per emitted wave (default off via omit/config)",
		type: "number",
		min: 1,
		max: 64,
	},
	{
		path: "waves.reviewLevel2MaxPartners",
		label: "Max other tasks in a wave holding any Review Level >= 2 task (default off via omit/config)",
		type: "number",
		min: 0,
		max: 64,
	},
	{
		path: "waves.mode",
		label: "Ready-set oversize mode (split | warn | fail)",
		type: "enum",
		enum: ["split", "warn", "fail"],
		caseSensitive: true,
	},
	{
		path: "waves.honorSoftEdges",
		label: "Soft-edge (prefer) handling (tiebreak | strict | off)",
		type: "enum",
		enum: ["tiebreak", "strict", "off"],
		caseSensitive: true,
	},
	{
		path: "waves.heavyVerifyPatterns",
		label: "Extra heavy-verify regex sources (case-insensitive, comma-separated; appended to planner defaults)",
		type: "stringList",
	},
	{
		path: "waveStrategy",
		label: "Wave failure strategy (all-or-nothing | best-effort | first-success | quorum)",
		type: "enum",
		enum: ["all-or-nothing", "best-effort", "first-success", "quorum"],
		caseSensitive: true,
	},
	{
		path: "gates.requireBeforeIntegrate",
		label: "Require gate before integrate",
		type: "boolean",
	},
	{
		path: "review.maxCodeReviewAttempts",
		label: "Max code review attempts (unset inherits maxFinalAttempts)",
		type: "number",
		min: 1,
		max: 10,
	},
	{
		path: "review.maxPlanReviewAttempts",
		label: "Max plan review attempts (unset inherits maxFinalAttempts)",
		type: "number",
		min: 1,
		max: 10,
	},
	{
		path: "contract.testTimeoutMs",
		label: "Contract testCommand timeout per attempt (ms; default 600000)",
		type: "number",
		min: CONTRACT_TEST_TIMEOUT_MIN_MS,
		max: CONTRACT_TEST_TIMEOUT_MAX_MS,
	},
	{
		path: "contract.testCommandMaxLength",
		label: "Contract command character cap for testCommand/runCommand/reviewCommand (default 500)",
		type: "number",
		min: CONTRACT_TEST_COMMAND_MAX_LENGTH_MIN,
		max: CONTRACT_TEST_COMMAND_MAX_LENGTH_MAX,
	},
	{
		path: "contract.reviewTimeoutMs",
		label: "Contract reviewCommand timeout (ms; default 1200000)",
		type: "number",
		min: CONTRACT_TEST_TIMEOUT_MIN_MS,
		max: CONTRACT_TEST_TIMEOUT_MAX_MS,
	},
	{
		path: "contract.reviewPolicy",
		label: "Contract reviewCommand policy (blocking fails the contract, advisory only records)",
		type: "enum",
		enum: ["blocking", "advisory"],
	},
	{
		path: "contract.enforceFileScope",
		label: "Contract File Scope enforcement for added lane paths (warn records extras, fail fails the contract; unset off)",
		type: "enum",
		enum: [...CONTRACT_ENFORCE_FILE_SCOPE_POLICIES],
	},
	{
		path: "agents.worker.model",
		label: "Worker model",
		type: "string",
		optional: true,
	},
	{
		path: "agents.worker.thinking",
		label: "Worker thinking level",
		type: "enum",
		enum: ["off", "low", "medium", "high"],
	},
	{
		path: "agents.reviewer.model",
		label: "Reviewer model",
		type: "string",
		optional: true,
	},
	{
		path: "agents.reviewer.thinking",
		label: "Reviewer thinking level",
		type: "enum",
		enum: ["off", "low", "medium", "high", "inherit"],
	},
	{
		path: "agents.reviewer.loadUserExtensions",
		label: "Reviewer loads user pi extensions",
		type: "boolean",
	},
	{
		path: "agents.reviewer.plan.model",
		label: "Plan reviewer model",
		type: "string",
		optional: true,
	},
	{
		path: "agents.reviewer.plan.thinking",
		label: "Plan reviewer thinking level",
		type: "enum",
		enum: ["off", "low", "medium", "high", "inherit"],
	},
	{
		path: "agents.reviewer.code.model",
		label: "Code reviewer model",
		type: "string",
		optional: true,
	},
	{
		path: "agents.reviewer.code.thinking",
		label: "Code reviewer thinking level",
		type: "enum",
		enum: ["off", "low", "medium", "high", "inherit"],
	},
	{
		path: "agents.reviewer.final.model",
		label: "Final reviewer model",
		type: "string",
		optional: true,
	},
	{
		path: "agents.reviewer.final.thinking",
		label: "Final reviewer thinking level",
		type: "enum",
		enum: ["off", "low", "medium", "high", "inherit"],
	},
	{
		path: "agents.supervisor.enabled",
		label: "Supervisor monitor enabled",
		type: "boolean",
	},
	{
		path: "agents.supervisor.model",
		label: "Supervisor model",
		type: "string",
		optional: true,
	},
	{
		path: "agents.supervisor.pollIntervalMs",
		label: "Supervisor poll interval (ms)",
		type: "number",
		min: 1000,
		max: 3_600_000,
	},
	{
		path: "agents.supervisor.autoNudge",
		label: "Supervisor auto nudge (deferred)",
		type: "boolean",
	},
	{
		path: "agents.activeProfile",
		label: "Active agent model profile",
		type: "string",
		optional: true,
	},
	{
		path: "agents.quotaFallbackProfile",
		label: "Quota fallback agent model profile",
		type: "string",
		optional: true,
	},
	{
		path: "agents.reviewerProfile",
		label: "Reviewer agent model profile (cross-family review)",
		type: "string",
		optional: true,
	},
	{
		path: "dashboard.port",
		label: "Dashboard port",
		type: "number",
		min: 1024,
		max: 65535,
	},
]);

const FIELD_BY_PATH = new Map(SETTINGS_FIELDS.map((field) => [field.path, field]));

/**
 * @returns {SettingField[]}
 */
export function listEditableFields() {
	return SETTINGS_FIELDS.map((field) => ({ ...field }));
}

/**
 * @param {unknown} path
 * @returns {{ ok: true, path: string, field: SettingField } | { ok: false, error: string }}
 */
export function parseSettingPath(path) {
	if (typeof path !== "string") {
		return { ok: false, error: "Setting path must be a string" };
	}

	const trimmed = path.trim();
	if (trimmed === "") {
		return { ok: false, error: "Setting path must be non-empty" };
	}

	const field = FIELD_BY_PATH.get(trimmed);
	if (!field) {
		return { ok: false, error: `Unknown setting path: ${trimmed}` };
	}

	return { ok: true, path: trimmed, field };
}

/**
 * @param {unknown} path
 * @param {unknown} rawValue
 * @returns {{ ok: true, normalizedValue: boolean | number | string } | { ok: false, error: string }}
 */
export function validateSettingValue(path, rawValue) {
	const parsed = parseSettingPath(path);
	if (!parsed.ok) {
		return parsed;
	}

	return validateForField(parsed.field, rawValue);
}

/**
 * @param {SettingField} field
 * @param {unknown} rawValue
 */
function validateForField(field, rawValue) {
	switch (field.type) {
		case "boolean":
			return validateBoolean(rawValue);
		case "number":
			return validateNumber(rawValue, field);
		case "string":
			return validateString(rawValue, field);
		case "enum":
			return validateEnum(rawValue, field);
		case "stringList":
			return validateStringList(rawValue);
		default:
			return { ok: false, error: `Unsupported field type: ${field.type}` };
	}
}

/**
 * @param {unknown} rawValue
 */
function validateBoolean(rawValue) {
	const coerced = coerceBoolean(rawValue);
	if (coerced === undefined) {
		return {
			ok: false,
			error: "Expected a boolean (true/false, 1/0, yes/no)",
		};
	}
	return { ok: true, normalizedValue: coerced };
}

/**
 * @param {unknown} rawValue
 * @param {SettingField} field
 */
function validateNumber(rawValue, field) {
	const coerced = coerceNumber(rawValue);
	if (coerced === undefined) {
		return { ok: false, error: "Expected a number" };
	}
	if (!Number.isInteger(coerced)) {
		return { ok: false, error: "Expected an integer" };
	}
	if (field.min != null && coerced < field.min) {
		return { ok: false, error: `Value must be >= ${field.min}` };
	}
	if (field.max != null && coerced > field.max) {
		return { ok: false, error: `Value must be <= ${field.max}` };
	}
	return { ok: true, normalizedValue: coerced };
}

/**
 * Comma-separated path list. Accepts a raw string from the settings CLI / slash
 * command or an already-split array; normalizes to a string array so the
 * written spine-config.json value matches `resolveLaneCommitKeepPaths`.
 *
 * @param {unknown} rawValue
 */
function validateStringList(rawValue) {
	if (rawValue == null) {
		return { ok: true, normalizedValue: [] };
	}
	if (Array.isArray(rawValue)) {
		for (const entry of rawValue) {
			if (typeof entry !== "string" || entry.trim() === "") {
				return { ok: false, error: "List entries must be non-empty strings" };
			}
		}
		return { ok: true, normalizedValue: rawValue.map((entry) => entry.trim()) };
	}
	if (typeof rawValue !== "string" && typeof rawValue !== "number") {
		return { ok: false, error: "Expected a comma-separated string" };
	}
	const parts = String(rawValue)
		.split(",")
		.map((part) => part.trim())
		.filter((part) => part !== "");
	return { ok: true, normalizedValue: parts };
}

/**
 * @param {unknown} rawValue
 * @param {SettingField} field
 */
function validateString(rawValue, field) {
	if (rawValue == null) {
		if (field.optional) {
			return { ok: true, normalizedValue: "" };
		}
		return { ok: false, error: "Expected a non-empty string" };
	}

	if (typeof rawValue !== "string" && typeof rawValue !== "number" && typeof rawValue !== "boolean") {
		return { ok: false, error: "Expected a string" };
	}

	const normalized = String(rawValue).trim();
	if (normalized === "" && !field.optional) {
		return { ok: false, error: "Expected a non-empty string" };
	}

	return { ok: true, normalizedValue: normalized };
}

/**
 * @param {unknown} rawValue
 * @param {SettingField} field
 */
function validateEnum(rawValue, field) {
	if (rawValue == null || (typeof rawValue === "string" && rawValue.trim() === "")) {
		return { ok: false, error: "Expected one of: " + (field.enum ?? []).join(", ") };
	}

	const normalized =
		typeof rawValue === "string" ? rawValue.trim() : String(rawValue).trim();
	const candidate = field.caseSensitive ? normalized : normalized.toLowerCase();
	const allowed = field.caseSensitive
		? (field.enum ?? [])
		: (field.enum ?? []).map((value) => value.toLowerCase());

	if (!allowed.includes(candidate)) {
		return {
			ok: false,
			error: `Expected one of: ${field.enum?.join(", ") ?? "(none)"}`,
		};
	}

	return { ok: true, normalizedValue: candidate };
}

/**
 * @param {unknown} rawValue
 * @returns {boolean | undefined}
 */
function coerceBoolean(rawValue) {
	if (typeof rawValue === "boolean") {
		return rawValue;
	}
	if (typeof rawValue === "number") {
		if (rawValue === 1) return true;
		if (rawValue === 0) return false;
		return undefined;
	}
	if (typeof rawValue !== "string") {
		return undefined;
	}

	const normalized = rawValue.trim().toLowerCase();
	if (["true", "1", "yes", "on"].includes(normalized)) return true;
	if (["false", "0", "no", "off"].includes(normalized)) return false;
	return undefined;
}

/**
 * @param {unknown} rawValue
 * @returns {number | undefined}
 */
function coerceNumber(rawValue) {
	if (typeof rawValue === "number" && Number.isFinite(rawValue)) {
		return rawValue;
	}
	if (typeof rawValue !== "string") {
		return undefined;
	}

	const trimmed = rawValue.trim();
	if (trimmed === "") {
		return undefined;
	}

	const parsed = Number(trimmed);
	if (!Number.isFinite(parsed)) {
		return undefined;
	}
	return parsed;
}
