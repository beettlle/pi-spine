// @ts-nocheck
/**
 * FR-SCHED-01: build directed graph from dependencies and
 * produce topological waves.
 *
 * Dependencies are expressed as:
 *   depsByTask[taskId] = [dependencyTaskId, ...]
 *
 * All task IDs appearing either as a key or dependency will be
 * included in the graph.
 */

import { compareTaskIds } from '../tasks/packet/discover.mjs';

/**
 * @param {Record<string, string[]>} depsByTask
 * @returns {{ nodes: string[], depsByTask: Record<string, string[]>, dependentsByTask: Record<string, string[]> }}
 */
export function buildGraph(depsByTask) {
	const normalized = {};
	const dependentsByTask = {};
	const nodesSet = new Set();

	for (const [taskId, deps] of Object.entries(depsByTask)) {
		const id = String(taskId);
		nodesSet.add(id);
		const list = Array.from(new Set((deps ?? []).map(String)));
		normalized[id] = list;

		for (const dep of list) {
			nodesSet.add(dep);
			if (!dependentsByTask[dep]) dependentsByTask[dep] = [];
			if (!dependentsByTask[dep].includes(id)) dependentsByTask[dep].push(id);
		}
	}

	for (const id of nodesSet) {
		if (!normalized[id]) normalized[id] = [];
		if (!dependentsByTask[id]) dependentsByTask[id] = [];
	}

	const nodes = Array.from(nodesSet).sort(compareTaskIds);
	for (const id of Object.keys(dependentsByTask)) {
		dependentsByTask[id].sort(compareTaskIds);
	}

	return { nodes, depsByTask: normalized, dependentsByTask };
}

/**
 * Kahn-style topological sort that groups nodes into waves.
 *
 * Each wave contains nodes whose dependencies are satisfied by
 * earlier waves.
 *
 * @param {{ nodes: string[], depsByTask: Record<string, string[]>, dependentsByTask: Record<string, string[]> }} graph
 * @returns {{ waves: string[][], remainingWithDeps: string[] }}
 */
export function topoWaves(graph) {
	const indegree = new Map();

	for (const id of graph.nodes) {
		indegree.set(id, 0);
	}

	// indegree counts number of unsatisfied dependencies for each node
	for (const [taskId, deps] of Object.entries(graph.depsByTask)) {
		indegree.set(taskId, (deps ?? []).length);
	}

	const zero = Array.from(indegree.entries())
		.filter(([, deg]) => deg === 0)
		.map(([id]) => id)
		.sort(compareTaskIds);

	const waves = [];
	let current = zero;

	while (current.length > 0) {
		waves.push(current);
		const next = [];

		for (const id of current) {
			const dependents = graph.dependentsByTask[id] ?? [];
			for (const dependent of dependents) {
				const prev = indegree.get(dependent) ?? 0;
				const nextDeg = prev - 1;
				indegree.set(dependent, nextDeg);
				if (nextDeg === 0) next.push(dependent);
			}
		}

		current = next.sort(compareTaskIds);
	}

	const remainingWithDeps = Array.from(indegree.entries())
		.filter(([, deg]) => deg > 0)
		.map(([id]) => id)
		.sort(compareTaskIds);

	return { waves, remainingWithDeps };
}

/** @typedef {{ dependents: number, chain: number }} TaskPriority */

/**
 * SP-994 / #470: optional soft-edge rank map (`softEdgeRank` output) used as a
 * tie-breaker after `dependents` and `chain`. Tasks absent from the map read
 * as rank 0, so an empty/omitted map leaves the ordering byte-identical.
 *
 * @typedef {Record<string, number>} SoftRankByTask
 */

/**
 * Compute critical-path priority for every task in the graph (SP-971 / #436).
 *
 * `dependents` is the number of unique transitive dependents (diamond shapes
 * count once); `chain` is the longest downstream path length (0 for a leaf).
 * Memoized DFS over `dependentsByTask`. Throws on a cycle — `buildPlan`
 * rejects cycles before calling this, so callers must pass an acyclic graph.
 *
 * @param {{ nodes: string[], depsByTask: Record<string, string[]>, dependentsByTask: Record<string, string[]> }} graph
 * @returns {Record<string, TaskPriority>}
 */
export function computeTaskPriority(graph) {
	/** @type {Map<string, Set<string>>} */
	const dependentsMemo = new Map();
	/** @type {Map<string, number>} */
	const chainMemo = new Map();
	const dependentsInProgress = new Set();
	const chainInProgress = new Set();

	const requireAcyclic = (taskId) => {
		throw new Error(
			`computeTaskPriority requires an acyclic graph (cycle through ${taskId}); buildPlan rejects cycles before planning`,
		);
	};

	/**
	 * @param {string} taskId
	 * @returns {Set<string>}
	 */
	const transitiveDependents = (taskId) => {
		const cached = dependentsMemo.get(taskId);
		if (cached) return cached;
		if (dependentsInProgress.has(taskId)) requireAcyclic(taskId);
		dependentsInProgress.add(taskId);
		/** @type {Set<string>} */
		const reachable = new Set();
		for (const dependent of graph.dependentsByTask[taskId] ?? []) {
			reachable.add(dependent);
			for (const transitive of transitiveDependents(dependent)) {
				reachable.add(transitive);
			}
		}
		dependentsInProgress.delete(taskId);
		dependentsMemo.set(taskId, reachable);
		return reachable;
	};

	/**
	 * @param {string} taskId
	 * @returns {number}
	 */
	const chainLength = (taskId) => {
		const cached = chainMemo.get(taskId);
		if (cached !== undefined) return cached;
		if (chainInProgress.has(taskId)) requireAcyclic(taskId);
		chainInProgress.add(taskId);
		let longest = 0;
		for (const dependent of graph.dependentsByTask[taskId] ?? []) {
			longest = Math.max(longest, chainLength(dependent) + 1);
		}
		chainInProgress.delete(taskId);
		chainMemo.set(taskId, longest);
		return longest;
	};

	/** @type {Record<string, TaskPriority>} */
	const priority = {};
	for (const taskId of graph.nodes) {
		priority[taskId] = {
			dependents: transitiveDependents(taskId).size,
			chain: chainLength(taskId),
		};
	}
	return priority;
}

/**
 * Comparator factory ordering task IDs by critical-path priority (SP-971 / #436):
 * more transitive dependents first, then longer downstream chain, then — when a
 * soft-edge rank map is given (SP-994 / #470) — lower soft-edge rank first, and
 * finally task ID ascending (compareTaskIds) as a deterministic tiebreak. Task
 * IDs missing from the maps rank lowest on every axis, so omitting
 * `softRankByTask` (no `prefer` section) keeps the ordering unchanged.
 *
 * @param {Record<string, TaskPriority>} priorityByTask
 * @param {SoftRankByTask} [softRankByTask]
 * @returns {(a: string, b: string) => number}
 */
export function compareTaskPriority(priorityByTask, softRankByTask = null) {
	return (a, b) => {
		const pa = priorityByTask[a] ?? { dependents: 0, chain: 0 };
		const pb = priorityByTask[b] ?? { dependents: 0, chain: 0 };
		if (pb.dependents !== pa.dependents) return pb.dependents - pa.dependents;
		if (pb.chain !== pa.chain) return pb.chain - pa.chain;
		if (softRankByTask) {
			const rankA = softRankByTask[a] ?? 0;
			const rankB = softRankByTask[b] ?? 0;
			if (rankA !== rankB) return rankA - rankB;
		}
		return compareTaskIds(a, b);
	};
}
