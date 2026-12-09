// @ts-check
/**
 * Dependency-wave failure strategies (SP-921 / GitHub #124).
 *
 * This module is deliberately independent of planner ready-set chunking. It
 * resolves the opt-in `waveStrategy` config and evaluates terminal task outcomes
 * after dispatch; it never changes wave membership or dispatch concurrency.
 */

export const WAVE_STRATEGIES = Object.freeze([
	"all-or-nothing",
	"best-effort",
	"first-success",
	"quorum",
]);

export const DEFAULT_WAVE_STRATEGY = "all-or-nothing";
export const DEFAULT_QUORUM_THRESHOLD = 0.5;

/** @typedef {(typeof WAVE_STRATEGIES)[number]} WaveStrategyName */
/** @typedef {Readonly<{ name: WaveStrategyName, threshold: number | null }>} ResolvedWaveStrategy */
/**
 * @typedef {object} WaveTaskOutcomes
 * @property {string[]} [succeeded]
 * @property {string[]} [failed]
 * @property {string[]} [skipped]
 * @property {string[]} [pending]
 */

/**
 * @param {unknown} value
 * @returns {value is Record<string, any>}
 */
function isPlainObject(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @returns {value is WaveStrategyName}
 */
function isWaveStrategyName(value) {
	return typeof value === "string" && WAVE_STRATEGIES.includes(value);
}

/**
 * @param {unknown} threshold
 * @param {string} path
 * @returns {number}
 */
function resolveQuorumThreshold(threshold, path) {
	const resolved = threshold === undefined ? DEFAULT_QUORUM_THRESHOLD : threshold;
	if (typeof resolved !== "number" || !Number.isFinite(resolved) || resolved <= 0 || resolved > 1) {
		throw new Error(`${path}.threshold must be a number in (0, 1] (got ${JSON.stringify(resolved)})`);
	}
	return resolved;
}

/**
 * Normalize one strategy string or `{ name, threshold }` object.
 *
 * @param {unknown} raw
 * @param {string} path
 * @param {number} [inheritedThreshold]
 * @returns {ResolvedWaveStrategy}
 */
function normalizeWaveStrategy(raw, path, inheritedThreshold) {
	let name = raw;
	let threshold = inheritedThreshold;

	if (isPlainObject(raw)) {
		if (raw.name !== undefined && raw.strategy !== undefined && raw.name !== raw.strategy) {
			throw new Error(`${path} must not specify conflicting name and strategy values`);
		}
		name = raw.name ?? raw.strategy;
		threshold = raw.threshold !== undefined ? raw.threshold : inheritedThreshold;
	}

	if (!isWaveStrategyName(name)) {
		throw new Error(
			`${path} must be one of ${WAVE_STRATEGIES.map((entry) => JSON.stringify(entry)).join(" | ")} (got ${JSON.stringify(name)})`,
		);
	}

	return Object.freeze({
		name,
		threshold: name === "quorum" ? resolveQuorumThreshold(threshold, path) : null,
	});
}

/**
 * Resolve global and per-wave failure strategy configuration.
 *
 * Supported shapes:
 *
 * ```json
 * { "waveStrategy": "best-effort" }
 * { "waveStrategy": { "name": "quorum", "threshold": 0.75 } }
 * {
 *   "waveStrategy": {
 *     "default": "all-or-nothing",
 *     "waves": { "0": "best-effort", "1": { "name": "quorum", "threshold": 0.6 } }
 *   }
 * }
 * ```
 *
 * `name` is the global strategy when no `default` is present. A root-level
 * quorum threshold is inherited by per-wave quorum overrides. Any configured
 * value that cannot be validated throws (fail closed); an absent key returns
 * the historical all-or-nothing behavior.
 *
 * @param {Record<string, any> | null | undefined} config Loaded spine config.
 * @param {number | null} [waveIndex] Zero-based planner wave index.
 * @returns {ResolvedWaveStrategy}
 */
export function resolveWaveStrategy(config, waveIndex = null) {
	if (waveIndex !== null && (!Number.isInteger(waveIndex) || waveIndex < 0)) {
		throw new Error(`waveIndex must be a non-negative integer or null (got ${JSON.stringify(waveIndex)})`);
	}

	const root = config?.waveStrategy;
	if (root === undefined) {
		return normalizeWaveStrategy(DEFAULT_WAVE_STRATEGY, "waveStrategy");
	}
	if (!isPlainObject(root)) {
		return normalizeWaveStrategy(root, "waveStrategy");
	}
	if (root.default !== undefined && (root.name !== undefined || root.strategy !== undefined)) {
		throw new Error("waveStrategy must not combine default with name or strategy");
	}
	if (root.name !== undefined && root.strategy !== undefined && root.name !== root.strategy) {
		throw new Error("waveStrategy must not specify conflicting name and strategy values");
	}

	let globalRaw;
	if (root.default !== undefined) {
		const defaultObject = isPlainObject(root.default) ? root.default : { name: root.default };
		globalRaw =
			root.threshold !== undefined && defaultObject.threshold === undefined
				? { ...defaultObject, threshold: root.threshold }
				: defaultObject;
	} else if (root.name !== undefined || root.strategy !== undefined) {
		globalRaw = { name: root.name ?? root.strategy, threshold: root.threshold };
	} else {
		globalRaw = { name: DEFAULT_WAVE_STRATEGY, threshold: root.threshold };
	}
	const globalStrategy = normalizeWaveStrategy(globalRaw, "waveStrategy");

	const waves = root.waves;
	if (waves === undefined || waveIndex === null) return globalStrategy;
	if (!isPlainObject(waves) && !Array.isArray(waves)) {
		throw new Error("waveStrategy.waves must be an object or array when set");
	}
	if (!Object.hasOwn(waves, String(waveIndex))) return globalStrategy;

	const waveOverride = Array.isArray(waves) ? waves[waveIndex] : waves[String(waveIndex)];
	return normalizeWaveStrategy(
		waveOverride,
		`waveStrategy.waves[${JSON.stringify(String(waveIndex))}]`,
		globalStrategy.threshold ?? root.threshold,
	);
}

/**
 * Evaluate one wave's task outcomes against a resolved strategy.
 *
 * Pending/running tasks always block: a strategy may tolerate terminal failure,
 * but must never merge while task outcomes are still unknown. Skipped tasks
 * count toward the quorum denominator but not its numerator.
 *
 * @param {WaveTaskOutcomes} outcomes Task ID lists from the current wave.
 * @param {ResolvedWaveStrategy | WaveStrategyName} strategy Resolved strategy (or a valid name).
 * @returns {{ ok: boolean, strategy: WaveStrategyName, threshold: number | null, totalTasks: number, succeededTaskIds: string[], failedTaskIds: string[], skippedTaskIds: string[], pendingTaskIds: string[], nonSuccessfulTaskIds: string[], message: string | null }}
 */
export function evaluateWaveStrategy(outcomes, strategy = DEFAULT_WAVE_STRATEGY) {
	const resolved = normalizeWaveStrategy(strategy, "strategy");
	const succeededTaskIds = [...(outcomes?.succeeded ?? [])];
	const failedTaskIds = [...(outcomes?.failed ?? [])];
	const skippedTaskIds = [...(outcomes?.skipped ?? [])];
	const pendingTaskIds = [...(outcomes?.pending ?? [])];
	const totalTasks =
		succeededTaskIds.length + failedTaskIds.length + skippedTaskIds.length + pendingTaskIds.length;
	const nonSuccessfulTaskIds = [...failedTaskIds, ...skippedTaskIds, ...pendingTaskIds];

	let ok = false;
	let message = null;
	if (pendingTaskIds.length > 0) {
		message = `Wave strategy ${resolved.name} blocked: ${pendingTaskIds.length} task(s) are still pending or running.`;
	} else if (resolved.name === "all-or-nothing") {
		ok = failedTaskIds.length === 0;
		if (!ok) message = `Wave strategy all-or-nothing blocked: ${failedTaskIds.length} task(s) failed.`;
	} else if (resolved.name === "best-effort") {
		ok = true;
	} else if (resolved.name === "first-success") {
		ok = succeededTaskIds.length > 0;
		if (!ok) message = "Wave strategy first-success blocked: no task succeeded.";
	} else {
		const threshold = /** @type {number} */ (resolved.threshold);
		const successRatio = totalTasks === 0 ? 0 : succeededTaskIds.length / totalTasks;
		ok = totalTasks > 0 && successRatio >= threshold;
		if (!ok) {
			message = `Wave strategy quorum blocked: ${succeededTaskIds.length}/${totalTasks} succeeded; threshold is ${threshold}.`;
		}
	}

	return {
		ok,
		strategy: resolved.name,
		threshold: resolved.threshold,
		totalTasks,
		succeededTaskIds,
		failedTaskIds,
		skippedTaskIds,
		pendingTaskIds,
		nonSuccessfulTaskIds,
		message,
	};
}
