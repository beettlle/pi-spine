/**
 * File-scope overlap components for ready-set packing (SP-972 / #436).
 *
 * Groups a ready-set into connected components of tasks whose File Scope
 * globs could touch the same paths, using union-find over
 * {@link fileScopesOverlap} pair checks. Overlap is transitive: if A overlaps
 * B and B overlaps C, all three share one component even when A and C are
 * pairwise disjoint. Tasks with an empty File Scope never overlap anything
 * and stay singletons.
 *
 * Pure module: no I/O, no planner wiring. SP-973 owns the integration into
 * `partitionReadySets` / `buildPlan`.
 */

import { fileScopesOverlap } from './file-scope.mjs';
import { resolveTaskWeight } from './waves.mjs';
import { compareTaskIds } from '../tasks/packet/discover.mjs';

/**
 * A maximal set of ready-set tasks whose File Scopes are transitively
 * overlapping.
 *
 * @typedef {Object} OverlapComponent
 * @property {string[]} taskIds Member task IDs sorted under `compareTasks`.
 * @property {number} weight Sum of `resolveTaskWeight` over member tasks.
 */

/**
 * @param {number[]} parent
 * @param {number} x
 * @returns {number}
 */
function findRoot(parent, x) {
	let root = x;
	while (parent[root] !== root) root = /** @type {number} */ (parent[root]);
	// Path compression: point every node on the walked path at the root.
	while (parent[x] !== root) {
		const next = /** @type {number} */ (parent[x]);
		parent[x] = root;
		x = next;
	}
	return root;
}

/**
 * Group ready-set task IDs into file-scope overlap components.
 *
 * Deterministic regardless of `taskIds` order: IDs are sorted under
 * `compareTasks` up front, so pair checks, root selection, and grouping all
 * follow one canonical order. Components sort by weight descending, then by
 * their first task ID under `compareTasks`. Duplicate IDs are collapsed so a
 * repeated entry cannot double-count weight.
 *
 * @param {string[]} taskIds Ready-set task IDs (order-independent).
 * @param {Record<string, { fileScope?: string[], size?: string|null, reviewLevel?: number, testCommand?: string|null }>} tasksById
 * @param {{ compareTasks?: (a: string, b: string) => number }} [options]
 * @returns {OverlapComponent[]}
 */
export function buildOverlapComponents(taskIds, tasksById, { compareTasks = compareTaskIds } = {}) {
	const ids = [...new Set(taskIds)].sort(compareTasks);
	/** @type {number[]} */
	const parent = ids.map((_, index) => index);

	for (let i = 0; i < ids.length; i++) {
		const scopeA = /** @type {string[]} */ (tasksById[ids[i]]?.fileScope);
		for (let j = i + 1; j < ids.length; j++) {
			const scopeB = /** @type {string[]} */ (tasksById[ids[j]]?.fileScope);
			if (!fileScopesOverlap(scopeA, scopeB)) continue;
			const rootA = findRoot(parent, i);
			const rootB = findRoot(parent, j);
			if (rootA === rootB) continue;
			// Lower index stays root, keeping root selection canonical.
			if (rootA < rootB) parent[rootB] = rootA;
			else parent[rootA] = rootB;
		}
	}

	/** @type {Map<number, string[]>} */
	const membersByRoot = new Map();
	for (let i = 0; i < ids.length; i++) {
		const root = findRoot(parent, i);
		const members = membersByRoot.get(root);
		if (members) members.push(ids[i]);
		else membersByRoot.set(root, [ids[i]]);
	}

	/** @type {OverlapComponent[]} */
	const components = [];
	for (const members of membersByRoot.values()) {
		let weight = 0;
		for (const id of members) weight += resolveTaskWeight(tasksById[id]);
		components.push({ taskIds: members, weight });
	}

	components.sort((a, b) => {
		if (a.weight !== b.weight) return b.weight - a.weight;
		return compareTasks(a.taskIds[0], b.taskIds[0]);
	});
	return components;
}
