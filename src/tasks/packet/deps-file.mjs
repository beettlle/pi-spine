import { TASK_ID_RE, compareTaskIds } from "./discover.mjs";

import { parsePromptDependencies } from "./parse-prompt.mjs";

/**
 * Pure helpers for the `dependencies.json` file format (Closes #439 / SP-956).
 *
 * This module is side-effect-free: it never reads or writes the filesystem and
 * never invents dependency edges. Every edge in a repaired file comes from the
 * input file itself or from the discovered tasks' PROMPT `## Dependencies`.
 * SP-967 owns the CLI commands; SP-958 uses `emptyDependenciesFile` in init.
 *
 * Repaired output must pass `checkDependenciesJson` (src/config/preflight/discovery.mjs):
 * `version === 1`, `tasks` is a plain object, and every task ID matches `TASK_ID_RE`.
 */

/** Current schema version of `dependencies.json`. */
export const DEPENDENCIES_SCHEMA_VERSION = 1;

/**
 * One mutation (or noteworthy observation) made by `repairDependencies`.
 *
 * @typedef {object} DependenciesChange
 * @property {"converted-edges" | "wrapped-bare-map" | "invalid-shape" | "added-task" | "dropped-task" | "dropped-edge" | "dropped-dependency" | "invalid-value" | "invalid-prefer" | "dropped-prefer-key" | "dropped-prefer-target"} type
 * @property {string} [taskId] Task ID the change concerns (key side for dropped-task).
 * @property {string} [depId] Dependency ID the change concerns (edge target side).
 * @property {string} [reason] Machine-readable reason (e.g. "unknown-task", "invalid-id", "self-edge").
 * @property {string} [detail] Human-readable description for CLI output.
 */

/**
 * A discovered task as consumed by `repairDependencies`. `dependencies` is an
 * already-parsed PROMPT dependency list; alternatively pass `dependenciesSection`
 * (the raw `## Dependencies` markdown), which is parsed with `parsePromptDependencies`.
 * When neither is given, the task is filled with `[]`.
 *
 * @typedef {object} DiscoveredTask
 * @property {string} taskId Task ID (must match TASK_ID_RE).
 * @property {string[]} [dependencies] Parsed PROMPT dependency IDs.
 * @property {string} [dependenciesSection] Raw PROMPT `## Dependencies` section.
 */

/**
 * @typedef {object} DependenciesFile
 * @property {number} version Schema version (always 1 here).
 * @property {Record<string, string[]>} tasks Map of task ID → dependency IDs.
 * @property {Record<string, string[]>} [prefer] Optional soft edges (SP-981):
 *   `prefer.TASK` lists tasks TASK prefers to land AFTER. Never merged into
 *   `tasks`; preserved and normalized on v1 repair.
 */

/**
 * @typedef {"v1" | "edges" | "bare-map" | "invalid"} DependenciesShape
 */

/**
 * Fresh empty v1 file. Returns a new object on every call so callers can mutate
 * their copy safely.
 *
 * @returns {DependenciesFile}
 */
export function emptyDependenciesFile() {
	return { version: DEPENDENCIES_SCHEMA_VERSION, tasks: {} };
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isPlainObject(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Detect which shape a parsed `dependencies.json` has.
 *
 * - `v1`: `{ version: 1, tasks: { id: [...] } }` (extra top-level fields allowed).
 * - `edges`: legacy `{ edges: [{ from, to }] }` where `from` depends on `to`.
 * - `bare-map`: a top-level `{ id: [...], ... }` map without `version`/`tasks`.
 * - `invalid`: anything else (primitives, arrays, mixed values, wrong version
 *   with a `tasks` object, `version: 1` without a valid `tasks` object).
 *
 * @param {unknown} raw Parsed JSON value (may be anything).
 * @returns {DependenciesShape}
 */
export function detectDependenciesShape(raw) {
	if (!isPlainObject(raw)) return "invalid";
	if (raw.version === DEPENDENCIES_SCHEMA_VERSION && isPlainObject(raw.tasks)) return "v1";
	if (Array.isArray(raw.edges)) return "edges";
	if (Object.values(raw).every((value) => Array.isArray(value))) return "bare-map";
	return "invalid";
}

/**
 * Dedupe, validate, and sort a dependency-ID list for one task. IDs that do not
 * match `TASK_ID_RE` or have no discovered task folder are dropped and reported
 * (never silently). Result sorts with `compareTaskIds`.
 *
 * @param {unknown} values Raw dependency list (expected string[]).
 * @param {string} taskId Owner task ID, for change reporting.
 * @param {Set<string>} discoveredIds Known task IDs.
 * @param {DependenciesChange[]} changes Mutation log.
 * @returns {string[]}
 */
function normalizeDepList(values, taskId, discoveredIds, changes) {
	const kept = new Set();
	const list = Array.isArray(values) ? values : [];
	for (const depId of list) {
		if (typeof depId !== "string" || !TASK_ID_RE.test(depId)) {
			changes.push({
				type: "dropped-dependency",
				taskId,
				depId: String(depId),
				reason: "invalid-id",
			});
			continue;
		}
		if (!discoveredIds.has(depId)) {
			changes.push({ type: "dropped-dependency", taskId, depId, reason: "unknown-task" });
			continue;
		}
		kept.add(depId);
	}
	return [...kept].sort(compareTaskIds);
}

/**
 * Resolve the PROMPT dependency list for a discovered task: prefer the parsed
 * `dependencies` array, else parse `dependenciesSection`, else `[]`. Unknown
 * IDs are dropped and reported.
 *
 * @param {DiscoveredTask} task
 * @param {Set<string>} discoveredIds
 * @param {DependenciesChange[]} changes
 * @returns {string[]}
 */
function promptDependenciesFor(task, discoveredIds, changes) {
	if (Array.isArray(task.dependencies)) {
		return normalizeDepList(task.dependencies, task.taskId, discoveredIds, changes);
	}
	if (typeof task.dependenciesSection === "string") {
		return normalizeDepList(
			parsePromptDependencies(task.dependenciesSection),
			task.taskId,
			discoveredIds,
			changes,
		);
	}
	return [];
}

/**
 * Build the normalized discovered-task index: conforming IDs only, first
 * occurrence wins on duplicates.
 *
 * @param {DiscoveredTask[]} [discoveredTasks]
 * @returns {Map<string, DiscoveredTask>}
 */
function discoveredIndex(discoveredTasks) {
	/** @type {Map<string, DiscoveredTask>} */
	const index = new Map();
	if (!Array.isArray(discoveredTasks)) return index;
	for (const task of discoveredTasks) {
		const taskId = typeof task?.taskId === "string" ? task.taskId : "";
		if (!taskId || !TASK_ID_RE.test(taskId) || index.has(taskId)) continue;
		index.set(taskId, task);
	}
	return index;
}

/**
 * Fill every discovered task that is missing a key, using its PROMPT
 * `## Dependencies` (or `[]`).
 *
 * @param {Record<string, string[]>} tasks Mutable tasks map.
 * @param {Map<string, DiscoveredTask>} discovered
 * @param {Set<string>} discoveredIds
 * @param {DependenciesChange[]} changes
 */
function fillMissingTasks(tasks, discovered, discoveredIds, changes) {
	for (const [taskId, task] of discovered) {
		if (Object.hasOwn(tasks, taskId)) continue;
		tasks[taskId] = promptDependenciesFor(task, discoveredIds, changes);
		changes.push({
			type: "added-task",
			taskId,
			detail: "filled from PROMPT ## Dependencies",
		});
	}
}

/**
 * Sort a tasks map by task ID (prefix, then numeric) for deterministic output.
 *
 * @param {Record<string, string[]>} tasks
 * @returns {Record<string, string[]>}
 */
function sortTasks(tasks) {
	return Object.fromEntries(Object.entries(tasks).sort(([a], [b]) => compareTaskIds(a, b)));
}

/**
 * Normalize the optional top-level `prefer` section (SP-981 soft edges).
 *
 * Keys must be conforming, discovered task IDs; values must be arrays of
 * conforming, discovered task IDs. Anything else is dropped and reported
 * (never silently), including self edges (a task cannot prefer to land after
 * itself). Surviving entries are deduped and sorted like `tasks`. When the
 * input has no `prefer` key, none is invented.
 *
 * @param {unknown} prefer Raw `prefer` value from a v1 file.
 * @param {Set<string>} discoveredIds Known task IDs.
 * @param {DependenciesChange[]} changes Mutation log.
 * @returns {Record<string, string[]>}
 */
function normalizePrefer(prefer, discoveredIds, changes) {
	if (!isPlainObject(prefer)) {
		changes.push({
			type: "invalid-prefer",
			detail: "prefer was not an object; replaced with {}",
		});
		return {};
	}
	/** @type {Record<string, string[]>} */
	const kept = {};
	for (const [taskId, targets] of Object.entries(prefer)) {
		if (!TASK_ID_RE.test(taskId) || !discoveredIds.has(taskId)) {
			changes.push({
				type: "dropped-prefer-key",
				taskId,
				reason: TASK_ID_RE.test(taskId) ? "unknown-task" : "invalid-id",
			});
			continue;
		}
		if (!Array.isArray(targets)) {
			changes.push({
				type: "dropped-prefer-key",
				taskId,
				reason: "invalid-value",
				detail: "prefer entry was not an array; dropped",
			});
			continue;
		}
		const keptTargets = new Set();
		for (const target of targets) {
			if (typeof target !== "string" || !TASK_ID_RE.test(target)) {
				changes.push({
					type: "dropped-prefer-target",
					taskId,
					depId: String(target),
					reason: "invalid-id",
				});
				continue;
			}
			if (target === taskId) {
				changes.push({ type: "dropped-prefer-target", taskId, depId: target, reason: "self-edge" });
				continue;
			}
			if (!discoveredIds.has(target)) {
				changes.push({ type: "dropped-prefer-target", taskId, depId: target, reason: "unknown-task" });
				continue;
			}
			keptTargets.add(target);
		}
		kept[taskId] = [...keptTargets].sort(compareTaskIds);
	}
	return sortTasks(kept);
}

/**
 * Repair any known `dependencies.json` shape into a valid v1 file.
 *
 * Behaviour per input shape:
 * - `v1`: preserved as-is (existing entries are never overwritten from PROMPT,
 *   so an already-valid file is a no-op with empty `changes`), except keys with
 *   no discovered task folder are dropped and keys missing for discovered tasks
 *   are filled from PROMPT; non-array values are replaced with `[]`.
 * - `edges`: legacy `{ from, to }` edges (`from` depends on `to`) are converted
 *   into `tasks[from]` entries, deduped and sorted with `compareTaskIds`.
 *   Edges whose `from` or `to` is not a conforming, discovered task ID are
 *   dropped and reported (dropping is never silent).
 * - `bare-map`: the top-level map is wrapped in `{ version, tasks }`; each
 *   value is deduped, validated, and sorted.
 * - `invalid`: nothing is recoverable, so no edges are invented — the file is
 *   rebuilt from the discovered tasks' PROMPT dependencies only, and the shape
 *   problem is reported.
 *
 * This function is pure: it never touches the filesystem and never mutates
 * `raw` or `discoveredTasks`.
 *
 * @param {object} options
 * @param {unknown} [options.raw] Parsed `dependencies.json` value (any shape).
 * @param {DiscoveredTask[]} [options.discoveredTasks] Discovered tasks with their PROMPT dependencies.
 * @returns {{ next: DependenciesFile, changes: DependenciesChange[] }}
 */
export function repairDependencies({ raw, discoveredTasks } = {}) {
	const shape = detectDependenciesShape(raw);
	const discovered = discoveredIndex(discoveredTasks);
	const discoveredIds = new Set(discovered.keys());
	/** @type {DependenciesChange[]} */
	const changes = [];

	/** @type {Record<string, string[]>} */
	let tasks;

	if (shape === "v1") {
		const rawV1 = /** @type {Record<string, unknown>} */ (raw);
		const rawTasks = /** @type {Record<string, unknown>} */ (rawV1.tasks);
		tasks = {};
		for (const [taskId, deps] of Object.entries(rawTasks)) {
			if (!discoveredIds.has(taskId)) {
				changes.push({
					type: "dropped-task",
					taskId,
					reason: TASK_ID_RE.test(taskId) ? "unknown-task" : "invalid-id",
				});
				continue;
			}
			if (!Array.isArray(deps)) {
				changes.push({
					type: "invalid-value",
					taskId,
					detail: "tasks entry was not an array; replaced with []",
				});
				tasks[taskId] = [];
				continue;
			}
			// Preserve v1 entries untouched (JSON wins over PROMPT, FR-TASK-05).
			tasks[taskId] = [...deps];
		}
		fillMissingTasks(tasks, discovered, discoveredIds, changes);
		// SP-981: an optional `prefer` section survives a v1 repair, normalized
		// (valid entries kept sorted; invalid or unknown IDs dropped and reported).
		// Files without `prefer` gain none.
		const prefer = Object.hasOwn(rawV1, "prefer")
			? normalizePrefer(rawV1.prefer, discoveredIds, changes)
			: undefined;
		// Extra top-level fields (generatedAt, source, …) survive a v1 repair.
		const next = {
			...rawV1,
			version: DEPENDENCIES_SCHEMA_VERSION,
			tasks: sortTasks(tasks),
		};
		if (prefer !== undefined) {
			next.prefer = prefer;
		}
		return { /** @type {DependenciesFile} */ next, changes };
	}

	if (shape === "edges") {
		const edges = /** @type {unknown[]} */ (
			/** @type {Record<string, unknown>} */ (raw).edges
		);
		changes.push({ type: "converted-edges", detail: `${edges.length} edge(s) read` });
		/** @type {Map<string, Set<string>>} */
		const byFrom = new Map();
		for (const edge of edges) {
			const from = isPlainObject(edge) ? edge.from : undefined;
			const to = isPlainObject(edge) ? edge.to : undefined;
			if (typeof from !== "string" || !TASK_ID_RE.test(from)) {
				changes.push({
					type: "dropped-edge",
					taskId: String(from),
					depId: String(to),
					reason: "invalid-from",
				});
				continue;
			}
			if (!discoveredIds.has(from)) {
				changes.push({ type: "dropped-edge", taskId: from, depId: String(to), reason: "unknown-from" });
				continue;
			}
			if (typeof to !== "string" || !TASK_ID_RE.test(to)) {
				changes.push({
					type: "dropped-edge",
					taskId: from,
					depId: String(to),
					reason: "invalid-to",
				});
				continue;
			}
			if (!discoveredIds.has(to)) {
				changes.push({ type: "dropped-edge", taskId: from, depId: to, reason: "unknown-to" });
				continue;
			}
			const targets = byFrom.get(from) ?? new Set();
			targets.add(to);
			byFrom.set(from, targets);
		}
		tasks = {};
		for (const [from, targets] of byFrom) {
			tasks[from] = [...targets].sort(compareTaskIds);
		}
		fillMissingTasks(tasks, discovered, discoveredIds, changes);
		return { next: { version: DEPENDENCIES_SCHEMA_VERSION, tasks: sortTasks(tasks) }, changes };
	}

	if (shape === "bare-map") {
		changes.push({
			type: "wrapped-bare-map",
			detail: "wrapped top-level map in { version, tasks }",
		});
		tasks = {};
		for (const [taskId, deps] of Object.entries(/** @type {object} */ (raw))) {
			if (!discoveredIds.has(taskId)) {
				changes.push({
					type: "dropped-task",
					taskId,
					reason: TASK_ID_RE.test(taskId) ? "unknown-task" : "invalid-id",
				});
				continue;
			}
			tasks[taskId] = normalizeDepList(deps, taskId, discoveredIds, changes);
		}
		fillMissingTasks(tasks, discovered, discoveredIds, changes);
		return { next: { version: DEPENDENCIES_SCHEMA_VERSION, tasks: sortTasks(tasks) }, changes };
	}

	// shape === "invalid": rebuild from discovered tasks only; report, don't guess.
	changes.push({
		type: "invalid-shape",
		detail: "input is not a recognizable dependencies.json shape; rebuilt from discovered tasks",
	});
	tasks = {};
	fillMissingTasks(tasks, discovered, discoveredIds, changes);
	return { next: { version: DEPENDENCIES_SCHEMA_VERSION, tasks: sortTasks(tasks) }, changes };
}
