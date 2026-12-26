// @ts-nocheck
/**
 * SP-982 / #470: soft-edge normalization, ranking, and reporting for the
 * `prefer` section of `dependencies.json` (soft edges).
 *
 * A soft edge `{ after, before }` means task `after` prefers to land AFTER
 * task `before` — the same reading as `loadDependenciesJson(...).prefer`
 * (`prefer[after] = [before, ...]`, SP-981). Unlike hard dependencies, soft
 * edges never break planning: conflicting or cyclic preferences are dropped
 * with a reason instead of throwing.
 *
 * Pure module: no I/O, no planner wiring. SP-994 owns the integration into
 * `buildPlan` (tie-breaks, lane order, `plan.softEdges`, human output);
 * SP-983 owns wave deferral.
 *
 * Drop-reason precedence (first matching reason wins, applied in this order):
 *   1. `not_selected`         — either end is outside `selectedTaskIds`
 *   2. `self`                 — `after === before`
 *   3. `hard_edge_conflict`   — the edge duplicates or contradicts a hard
 *                               dependency (direct or transitive)
 *   4. `cycle`                — the edge closes a cycle among the surviving
 *                               soft edges
 */

import { compareTaskIds } from '../tasks/packet/discover.mjs';

/** @typedef {'not_selected' | 'self' | 'hard_edge_conflict' | 'cycle'} SoftEdgeDropReason */

/**
 * A soft ordering preference: `after` prefers to land after `before`.
 *
 * @typedef {Object} SoftEdge
 * @property {string} after Task that prefers to land later.
 * @property {string} before Preferred predecessor (lands earlier).
 */

/**
 * A dropped soft edge with the reason it was dropped.
 *
 * @typedef {SoftEdge & { reason: SoftEdgeDropReason }} DroppedSoftEdge
 */

/**
 * Collect the unique candidate edges from a `prefer` map, in canonical
 * (sorted) order. Non-string entries are skipped — soft edges must never
 * break loading, matching `loadDependenciesJson`'s lenient posture.
 *
 * @param {Record<string, string[]>} prefer
 * @returns {SoftEdge[]}
 */
function collectCandidateEdges(prefer) {
	const seen = new Set();
	const edges = [];
	for (const [afterKey, befores] of Object.entries(prefer ?? {})) {
		const after = String(afterKey);
		for (const before of Array.isArray(befores) ? befores : []) {
			if (typeof before !== 'string') continue;
			const key = `${after}\u0000${before}`;
			if (seen.has(key)) continue;
			seen.add(key);
			edges.push({ after, before });
		}
	}
	return sortEdges(edges);
}

/**
 * Sort edges canonically by `after` then `before` under `compareTaskIds`,
 * so every output order is deterministic regardless of input order.
 *
 * @param {Array<SoftEdge>} edges
 * @returns {Array<SoftEdge>}
 */
function sortEdges(edges) {
	return [...edges].sort((a, b) => {
		const byAfter = compareTaskIds(a.after, b.after);
		if (byAfter !== 0) return byAfter;
		return compareTaskIds(a.before, b.before);
	});
}

/**
 * Depth-first reachability over a hard-dependency adjacency
 * (`deps[taskId] = [dependencyTaskId, ...]`). Tolerates cycles in the hard
 * graph via a visited set; never throws.
 *
 * @param {Record<string, string[]>} deps
 * @param {string} start
 * @param {string} target
 * @returns {boolean}
 */
function hardReaches(deps, start, target) {
	const visited = new Set();
	const stack = [start];
	while (stack.length > 0) {
		const current = /** @type {string} */ (stack.pop());
		if (current === target) return true;
		if (visited.has(current)) continue;
		visited.add(current);
		for (const next of Array.isArray(deps[current]) ? deps[current] : []) {
			if (!visited.has(next)) stack.push(next);
		}
	}
	return false;
}

/**
 * @param {Record<string, string[]>} deps
 * @param {SoftEdge} edge
 * @returns {boolean}
 */
function conflictsWithHardDeps(deps, { after, before }) {
	// Duplicate: `before` is already a (transitive) dependency of `after`,
	// so the hard graph already orders this pair.
	if (hardReaches(deps, after, before)) return true;
	// Contradiction: the hard graph transitively forces `after` before
	// `before`, the opposite of the preference.
	if (hardReaches(deps, before, after)) return true;
	return false;
}

/**
 * Normalize `prefer` soft edges against the selected task set and the hard
 * dependency graph. Keeps edges whose both ends are selected; drops self
 * edges, edges that duplicate or contradict a hard dependency (direct or
 * transitive), and the edges that close a cycle among the surviving soft
 * edges. Never throws on cycles.
 *
 * Cycle drops are deterministic: surviving candidates are processed in
 * canonical sorted order and greedily accepted, so the edge dropped for
 * closing a cycle is the `(after, before)` pair that sorts last among the
 * cycle's edges (`compareTaskIds` order). Both outputs are sorted
 * canonically, so the result is independent of `prefer` key order.
 *
 * @param {{
 *   prefer: Record<string, string[]>,
 *   selectedTaskIds: string[] | Set<string>,
 *   depsByTask?: Record<string, string[]>,
 * }} args
 * @returns {{ edges: SoftEdge[], dropped: DroppedSoftEdge[] }}
 */
export function normalizeSoftEdges({ prefer, selectedTaskIds, depsByTask }) {
	const selected = selectedTaskIds instanceof Set ? selectedTaskIds : new Set(selectedTaskIds ?? []);
	const hardDeps = depsByTask ?? {};

	const dropped = [];
	const survivors = [];
	for (const edge of collectCandidateEdges(prefer)) {
		if (!selected.has(edge.after) || !selected.has(edge.before)) {
			dropped.push({ ...edge, reason: 'not_selected' });
			continue;
		}
		if (edge.after === edge.before) {
			dropped.push({ ...edge, reason: 'self' });
			continue;
		}
		if (conflictsWithHardDeps(hardDeps, edge)) {
			dropped.push({ ...edge, reason: 'hard_edge_conflict' });
			continue;
		}
		survivors.push(edge);
	}

	// Cycle phase: precedence adjacency `before → after` over accepted edges.
	/** @type {Map<string, string[]>} */
	const adjacency = new Map();
	const edges = [];
	for (const edge of sortEdges(survivors)) {
		const { after, before } = edge;
		// Adding `before → after` closes a cycle iff `after` already reaches
		// `before` through accepted edges (i.e. `after` already precedes
		// `before` via soft edges).
		if (softReaches(adjacency, after, before)) {
			dropped.push({ after, before, reason: 'cycle' });
			continue;
		}
		if (!adjacency.has(before)) adjacency.set(before, []);
		/** @type {string[]} */ (adjacency.get(before)).push(after);
		edges.push(edge);
	}

	return { edges, dropped: dropped.sort(compareDroppedEdges) };
}

/**
 * @param {Map<string, string[]>} adjacency
 * @param {string} start
 * @param {string} target
 * @returns {boolean}
 */
function softReaches(adjacency, start, target) {
	const visited = new Set();
	const stack = [start];
	while (stack.length > 0) {
		const current = /** @type {string} */ (stack.pop());
		if (current === target) return true;
		if (visited.has(current)) continue;
		visited.add(current);
		for (const next of adjacency.get(current) ?? []) {
			if (!visited.has(next)) stack.push(next);
		}
	}
	return false;
}

/**
 * @param {DroppedSoftEdge} a
 * @param {DroppedSoftEdge} b
 * @returns {number}
 */
function compareDroppedEdges(a, b) {
	const byAfter = compareTaskIds(a.after, b.after);
	if (byAfter !== 0) return byAfter;
	const byBefore = compareTaskIds(a.before, b.before);
	if (byBefore !== 0) return byBefore;
	return String(a.reason).localeCompare(String(b.reason));
}

/**
 * Topological rank over soft edges: a preferred predecessor always gets a
 * lower rank than the tasks that prefer to follow it. For each task the
 * rank is the length of the longest chain of soft edges ending at that task
 * (as the `after` endpoint), computed level-by-level (Kahn). Tasks not in
 * any edge have no key — read them as 0 (`rank[taskId] ?? 0`); tasks stuck
 * in a cyclic `edges` input also stay at 0 instead of throwing.
 *
 * With empty or cyclic input the result is still a valid `Record` (ranks
 * 0 where no ordering can be established), never a throw.
 *
 * @param {Array<SoftEdge>} edges
 * @returns {Record<string, number>}
 */
export function softEdgeRank(edges) {
	/** @type {Map<string, string[]>} */
	const adjacency = new Map();
	const inDegree = new Map();
	const nodes = new Set();

	for (const edge of edges ?? []) {
		const { after, before } = edge;
		nodes.add(after);
		nodes.add(before);
		if (!adjacency.has(before)) adjacency.set(before, []);
		/** @type {string[]} */ (adjacency.get(before)).push(after);
		inDegree.set(after, (inDegree.get(after) ?? 0) + 1);
	}

	/** @type {Record<string, number>} */
	const rank = {};
	const sortedNodes = [...nodes].sort(compareTaskIds);
	let frontier = sortedNodes.filter((id) => (inDegree.get(id) ?? 0) === 0);
	for (const id of sortedNodes) rank[id] = 0;

	// Level-by-level Kahn: rank(frontier) is final when the level is reached.
	while (frontier.length > 0) {
		/** @type {string[]} */
		const next = [];
		for (const id of frontier) {
			for (const successor of adjacency.get(id) ?? []) {
				rank[successor] = Math.max(rank[successor] ?? 0, rank[id] + 1);
				const remaining = (inDegree.get(successor) ?? 0) - 1;
				inDegree.set(successor, remaining);
				if (remaining === 0) next.push(successor);
			}
		}
		frontier = next.sort(compareTaskIds);
	}

	// Canonical key order for tidy output; lookups are order-independent.
	return Object.fromEntries(sortedNodes.map((id) => [id, rank[id]]));
}
