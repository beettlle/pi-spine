/**
 * spine deps — dependency graph inspection (FR-SCHED-01 subset).
 *
 * Also owns the `deps init` / `deps repair` subcommands for the
 * `{tasksRoot}/dependencies.json` write path (#450 / SP-967):
 * - `initDependenciesFile` writes `emptyDependenciesFile()` when the file is
 *   absent and refuses (never overwrites) when it exists.
 * - `repairDependenciesFile` previews `repairDependencies` changes by default
 *   and writes the repaired file only with `{ write: true }`.
 * Both delegate all format logic to the pure module `src/tasks/packet/deps-file.mjs`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { resolveTasksRootPath } from '../config/env-overrides.mjs';
import {
	discoverTasks,
	loadDependenciesJson,
	loadTaskPacket,
	mergeTaskDeps,
	parsePrompt,
} from '../tasks/packet/index.mjs';
import { emptyDependenciesFile, repairDependencies } from '../tasks/packet/deps-file.mjs';
import { buildGraph, topoWaves } from '../planner/graph.mjs';
import { findCyclePath } from '../planner/cycles.mjs';
import { parseScope } from '../planner/scope.mjs';
import { compareTaskIds } from '../tasks/packet/discover.mjs';

/**
 * @param {string} projectRoot
 * @param {{ config: { paths: { tasksRoot: string } } }} args
 * @returns {string} Absolute tasks root; throws when unresolvable.
 */
function requireTasksRoot(projectRoot, { config }) {
	const tasksRoot = resolveTasksRootPath(projectRoot, config);
	if (!tasksRoot) {
		throw new Error('Cannot resolve tasks root');
	}
	return tasksRoot;
}

/**
 * @param {string} tasksRoot
 * @returns {string}
 */
export function dependenciesJsonPathFor(tasksRoot) {
	return path.join(tasksRoot, 'dependencies.json');
}

/**
 * Canonical serialization for `dependencies.json` (2-space JSON + trailing newline).
 *
 * @param {unknown} value
 * @returns {string}
 */
export function formatDependenciesJson(value) {
	return JSON.stringify(value, null, 2) + '\n';
}

/**
 * `spine deps init` — write an empty v1 `dependencies.json` under the configured
 * tasks root. Never overwrites: throws when the file already exists.
 *
 * @param {{ projectRoot: string, config: { paths: { tasksRoot: string } } }} args
 * @returns {{ depsPath: string, created: boolean }}
 */
export function initDependenciesFile({ projectRoot, config }) {
	const tasksRoot = requireTasksRoot(projectRoot, { config });
	const depsPath = dependenciesJsonPathFor(tasksRoot);
	if (fs.existsSync(depsPath)) {
		const err = new Error(
			`dependencies.json already exists: ${path.relative(projectRoot, depsPath)} — spine deps init never overwrites`,
		);
		err.suggestedCommand = 'spine deps repair --write';
		throw err;
	}
	fs.mkdirSync(path.dirname(depsPath), { recursive: true });
	fs.writeFileSync(depsPath, formatDependenciesJson(emptyDependenciesFile()));
	return { depsPath: path.relative(projectRoot, depsPath), created: true };
}

/**
 * PROMPT dependencies for every discovered task. A task whose PROMPT cannot be
 * read or parsed degrades to `[]` with a collected warning (repair never dies
 * mid-run on one broken packet).
 *
 * @param {string} tasksRoot
 * @returns {{ discoveredTasks: { taskId: string, dependencies: string[] }[], warnings: string[] }}
 */
function collectDiscoveredPromptDeps(tasksRoot) {
	/** @type {{ taskId: string, dependencies: string[] }[]} */
	const discoveredTasks = [];
	/** @type {string[]} */
	const warnings = [];
	for (const task of discoverTasks(tasksRoot)) {
		let dependencies = [];
		try {
			dependencies = parsePrompt(fs.readFileSync(task.promptPath, 'utf-8')).dependencies ?? [];
		} catch (err) {
			warnings.push(`${task.taskId}: could not read PROMPT dependencies (${err?.message ?? err})`);
		}
		discoveredTasks.push({ taskId: task.taskId, dependencies });
	}
	return { discoveredTasks, warnings };
}

/**
 * `spine deps repair` — run `repairDependencies` over the on-disk file plus the
 * discovered tasks' PROMPT dependencies. Preview by default: the repaired file
 * is written only when `write` is true AND there are changes.
 *
 * @param {{ projectRoot: string, config: { paths: { tasksRoot: string } }, write?: boolean }} args
 * @returns {{
 *   depsPath: string,
 *   changed: boolean,
 *   changes: import('../tasks/packet/deps-file.mjs').DependenciesChange[],
 *   warnings: string[],
 *   parseProblem: string | null,
 *   applied: boolean,
 *   next: import('../tasks/packet/deps-file.mjs').DependenciesFile,
 * }}
 */
export function repairDependenciesFile({ projectRoot, config, write = false }) {
	const tasksRoot = requireTasksRoot(projectRoot, { config });
	const depsPath = dependenciesJsonPathFor(tasksRoot);
	if (!fs.existsSync(depsPath)) {
		const err = new Error(`dependencies.json missing: ${path.relative(projectRoot, depsPath)}`);
		err.suggestedCommand = 'spine deps init';
		throw err;
	}

	// Unparseable JSON is a repairable "invalid" shape: feed undefined and report.
	let raw;
	let parseProblem = null;
	try {
		raw = JSON.parse(fs.readFileSync(depsPath, 'utf-8'));
	} catch (err) {
		raw = undefined;
		parseProblem = err?.message ?? String(err);
	}

	const { discoveredTasks, warnings } = collectDiscoveredPromptDeps(tasksRoot);
	const { next, changes } = repairDependencies({ raw, discoveredTasks });
	const changed = changes.length > 0;

	let applied = false;
	if (write && changed) {
		fs.writeFileSync(depsPath, formatDependenciesJson(next));
		applied = true;
	}

	return {
		depsPath: path.relative(projectRoot, depsPath),
		changed,
		changes,
		warnings,
		parseProblem,
		applied,
		next,
	};
}

/**
 * One-line human description of a `DependenciesChange`.
 *
 * @param {import('../tasks/packet/deps-file.mjs').DependenciesChange} change
 * @returns {string}
 */
export function describeDepsChange(change) {
	const parts = [change.type];
	if (change.taskId) parts.push(change.taskId);
	if (change.depId) parts.push(`→ ${change.depId}`);
	if (change.reason) parts.push(`(${change.reason})`);
	if (change.detail) parts.push(`— ${change.detail}`);
	return parts.join(' ');
}

/**
 * @param {{ depsPath: string, created: boolean }} result
 * @returns {string}
 */
export function formatDepsInitHuman(result) {
	return `\nCreated ${result.depsPath} (empty v1 dependency map)\n`;
}

/**
 * @param {{ depsPath: string, changed: boolean, changes: import('../tasks/packet/deps-file.mjs').DependenciesChange[], warnings: string[], parseProblem: string | null, applied: boolean }} result
 * @returns {string}
 */
export function formatDepsRepairHuman(result) {
	const lines = [];
	lines.push(`\nSpine dependencies repair${result.applied ? ' (applied)' : ' (preview)'}`);
	lines.push(`File: ${result.depsPath}`);
	if (result.parseProblem) {
		lines.push(`Note: existing file could not be parsed (${result.parseProblem}); rebuilding from discovered tasks`);
	}
	for (const warning of result.warnings) {
		lines.push(`Warning: ${warning}`);
	}
	if (result.changes.length === 0) {
		lines.push('No changes needed — dependencies.json already valid.');
	} else {
		lines.push(`Changes (${result.changes.length}):`);
		for (const change of result.changes) {
			lines.push(`  - ${describeDepsChange(change)}`);
		}
	}
	if (result.applied) {
		lines.push('Written.');
	} else {
		lines.push('Dry run — no changes written. Re-run with --write to apply.');
	}
	return lines.join('\n').trimEnd() + '\n';
}

/**
 * @param {string} projectRoot
 * @param {string} scopeArg
 * @param {{ config: { paths: { tasksRoot: string } } }} args
 * @returns {{ mode: string, taskIds: string[] }}
 */
export function resolveDepsScope(projectRoot, scopeArg, { config }) {
	const tasksRoot = resolveTasksRootPath(projectRoot, config);
	if (!tasksRoot) {
		throw new Error('Cannot resolve tasks root');
	}
	const discovered = discoverTasks(tasksRoot);
	return parseScope(scopeArg, { tasksRoot, discoveredTasks: discovered });
}

/**
 * @param {Record<string, string[]>} depsByTask
 * @returns {{ from: string, to: string }[]}
 */
export function depsToEdges(depsByTask) {
	/** @type {{ from: string, to: string }[]} */
	const edges = [];

	for (const [to, deps] of Object.entries(depsByTask)) {
		for (const from of deps ?? []) {
			edges.push({ from: String(from), to: String(to) });
		}
	}

	edges.sort((a, b) => compareTaskIds(a.from, b.from) || compareTaskIds(a.to, b.to));
	return edges;
}

/**
 * @param {string[] | null} cyclePath
 * @returns {string[]}
 */
export function cycleNodesFromPath(cyclePath) {
	if (!cyclePath || cyclePath.length === 0) return [];
	const nodes = cyclePath[cyclePath.length - 1] === cyclePath[0]
		? cyclePath.slice(0, -1)
		: cyclePath;
	return [...new Set(nodes.map(String))].sort(compareTaskIds);
}

/**
 * @param {{ nodes: string[], edges: { from: string, to: string }[], cycles: string[][], waves?: string[][], scope?: { mode: string, taskIds: string[] } }} report
 * @returns {string}
 */
export function formatDepsHuman(report) {
	const lines = [];
	const mode = report.scope?.mode ?? 'custom';
	lines.push(`\nSpine dependency graph (${mode})`);
	lines.push(`Nodes: ${report.nodes.length}`);
	lines.push('');

	if (report.edges.length === 0) {
		lines.push('(no dependency edges in scope)');
	} else {
		for (const { from, to } of report.edges) {
			lines.push(`${from} → ${to}`);
		}
	}

	if (report.cycles.length > 0) {
		lines.push('');
		for (const cycle of report.cycles) {
			lines.push(`Cycle: ${cycle.join(' → ')}`);
		}
	}

	return lines.join('\n').trimEnd() + '\n';
}

/**
 * @param {{ projectRoot: string, scope?: string, config: { paths: { tasksRoot: string } } }} args
 * @returns {{ nodes: string[], edges: { from: string, to: string }[], cycles: string[][], waves?: string[][], scope: ReturnType<typeof parseScope>, error?: string }}
 */
export function buildDepsReport({ projectRoot, scope = 'all', config }) {
	const tasksRoot = resolveTasksRootPath(projectRoot, config);
	if (!tasksRoot) {
		return { nodes: [], edges: [], cycles: [], scope: { mode: 'custom', taskIds: [] }, error: 'tasks root not configured' };
	}
	const discovered = discoverTasks(tasksRoot);
	const scopeResult = parseScope(scope, { tasksRoot, discoveredTasks: discovered });
	const selectedTaskIds = new Set(scopeResult.taskIds);
	const depsJson = loadDependenciesJson(tasksRoot);

	/** @type {Record<string, string[]>} */
	const depsByTask = {};

	for (const discoveredTask of discovered) {
		const taskId = discoveredTask.taskId;
		if (!selectedTaskIds.has(taskId)) continue;

		const packet = loadTaskPacket(discoveredTask.folderPath);
		const mergedDeps = mergeTaskDeps({ taskId, prompt: packet.prompt }, depsJson);
		depsByTask[taskId] = mergedDeps.map(String);
	}

	const graph = buildGraph(depsByTask);
	const edges = depsToEdges(graph.depsByTask);
	const cyclePath = findCyclePath(graph);
	const cycles = cyclePath ? [cyclePath] : [];
	const { waves, remainingWithDeps } = topoWaves(graph);

	/** @type {{ nodes: string[], edges: { from: string, to: string }[], cycles: string[][], waves?: string[][], scope: typeof scopeResult, error?: string }} */
	const report = {
		scope: scopeResult,
		nodes: graph.nodes,
		edges,
		cycles,
	};

	if (cycles.length === 0 && remainingWithDeps.length === 0) {
		report.waves = waves;
	}

	if (cycles.length > 0) {
		report.error = `Dependency cycle detected: ${cyclePath.join(' -> ')}`;
	}

	return report;
}
