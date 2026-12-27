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
 * SP-983 owns wave deferral (`deferSoftEdgeTasks`, applied to the `topoWaves`
 * output before `partitionReadySets`).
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
import { HONOR_SOFT_EDGES_MODES } from '../config/spine-config-schema.mjs';

/** @typedef {'not_selected' | 'self' | 'hard_edge_conflict' | 'cycle'} SoftEdgeDropReason */

/** @typedef {'tiebreak' | 'strict' | 'off'} HonorSoftEdgesMode */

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

	/** @type {DroppedSoftEdge[]} */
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
 * SP-994: param type widened from `DroppedSoftEdge` to a structural supertype
 * (reason as plain `string`) so this comparator can order both the
 * normalization drop list (`reason: SoftEdgeDropReason`) and the report's
 * `SoftEdge & { reason: string }` unhonored list. JSDoc-only change — no
 * runtime effect; surfacing the file in the tsconfig.batch typecheck project
 * exposed the latent inference error (see SP-994 STATUS Discoveries).
 *
 * @param {{ after: string, before: string, reason: string }} a
 * @param {{ after: string, before: string, reason: string }} b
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

/**
 * Result of deferring same-wave soft edges (SP-983 / #470).
 *
 * @typedef {Object} SoftEdgeDeferral
 * @property {string[][]} waves Topological waves after deferral; hard order preserved.
 * @property {Array<SoftEdge>} deferred Edges moved behind their preferred predecessor — satisfied by deferral.
 * @property {Array<SoftEdge>} blocked Edges a `tiebreak` deferral could not perform (reported as `would_add_wave`).
 */

/**
 * Index each task's source wave. Output waves are canonically sorted copies;
 * the input is never mutated. First occurrence wins for duplicates.
 *
 * @param {Array<string[]>} waves
 * @returns {{ waveOf: Map<string, number>, waveLists: string[][] }}
 */
function buildWavePositions(waves) {
	/** @type {Map<string, number>} */
	const waveOf = new Map();
	/** @type {string[][]} */
	const waveLists = [];
	for (let index = 0; index < waves.length; index++) {
		const taskIds = Array.isArray(waves[index]) ? waves[index].filter((id) => typeof id === 'string') : [];
		const list = [...taskIds].sort(compareTaskIds);
		waveLists.push(list);
		for (const taskId of list) {
			if (!waveOf.has(taskId)) waveOf.set(taskId, index);
		}
	}
	return { waveOf, waveLists };
}

/**
 * Direct dependents per task from a hard-dependency adjacency
 * (`depsByTask[taskId] = [dependencyTaskId, ...]`), deduplicated.
 *
 * @param {Record<string, string[]>} depsByTask
 * @returns {Map<string, Set<string>>}
 */
function buildDirectDependents(depsByTask) {
	/** @type {Map<string, Set<string>>} */
	const dependents = new Map();
	for (const [taskId, deps] of Object.entries(depsByTask ?? {})) {
		for (const dep of Array.isArray(deps) ? deps : []) {
			if (!dependents.has(dep)) dependents.set(dep, new Set());
			/** @type {Set<string>} */ (dependents.get(dep)).add(String(taskId));
		}
	}
	return dependents;
}

/**
 * `tiebreak` deferral: each same-wave edge gets one decision, processed in
 * canonical `(after, before)` order against the positions left by earlier
 * decisions. `after` moves to the next wave only when that wave already
 * exists and hosts none of `after`'s direct dependents — the wave count
 * never grows and the strict-earlier invariant holds. Transitive dependents
 * cannot sit in the immediately next wave (their chain needs an intermediate
 * wave strictly between), so a direct-dependent check is exhaustive here.
 *
 * @param {{ waveLists: string[][], waveOf: Map<string, number>, dependents: Map<string, Set<string>>, edges: Array<SoftEdge> }} args
 * @returns {{ deferred: Array<SoftEdge>, blocked: Array<SoftEdge> }}
 */
function deferTiebreak({ waveLists, waveOf, dependents, edges }) {
	/** @type {Array<SoftEdge>} */
	const deferred = [];
	/** @type {Array<SoftEdge>} */
	const blocked = [];
	for (const { after, before } of sortEdges(Array.isArray(edges) ? edges : [])) {
		const afterWave = waveOf.get(after);
		const beforeWave = waveOf.get(before);
		// Deferral scope: the pair currently shares a topological wave. Pairs
		// already separated (or with an end outside `waves`) need no move.
		if (afterWave === undefined || beforeWave === undefined || afterWave !== beforeWave) continue;
		const targetWave = beforeWave + 1;
		const target = targetWave < waveLists.length ? waveLists[targetWave] : null;
		let dependentInTarget = false;
		if (target !== null) {
			for (const dependent of dependents.get(after) ?? []) {
				if (waveOf.get(dependent) === targetWave) {
					dependentInTarget = true;
					break;
				}
			}
		}
		if (target === null || dependentInTarget) {
			blocked.push({ after, before });
			continue;
		}
		const source = waveLists[afterWave];
		const sourceIndex = source.indexOf(after);
		if (sourceIndex === -1) {
			// Position index and wave list disagree (duplicate task id); leave
			// the layout untouched rather than corrupting a neighbor's slot.
			blocked.push({ after, before });
			continue;
		}
		source.splice(sourceIndex, 1);
		target.push(after);
		source.sort(compareTaskIds);
		target.sort(compareTaskIds);
		waveOf.set(after, targetWave);
		deferred.push({ after, before });
	}
	return { deferred, blocked };
}

/**
 * Depth-first reachability over an adjacency of Sets; tolerates cycles.
 *
 * @param {Map<string, Set<string>>} adjacency
 * @param {string} start
 * @param {string} target
 * @returns {boolean}
 */
function constraintReaches(adjacency, start, target) {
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
 * `strict` deferral: every same-wave edge becomes a `before → after`
 * constraint ("`after` lands strictly behind `before`"), and Kahn layering
 * over hard dependencies plus accepted constraints assigns final waves. A
 * task's layer is `1 + max(layer of its predecessors)`, which reproduces the
 * `topoWaves` layout exactly for unconstrained tasks, moves constrained
 * pairs, and shifts transitive dependents as needed — the wave count may
 * grow. Accepted constraints are always satisfied in the final layering.
 *
 * A same-wave edge whose constraint would close a cycle in the combined
 * hard+soft graph (possible despite `normalizeSoftEdges`: its cycle check
 * only covers soft-soft paths) is left unconstrained and reported naturally.
 *
 * @param {{ waveOf: Map<string, number>, depsByTask: Record<string, string[]>, edges: Array<SoftEdge> }} args
 * @returns {{ waves: string[][], deferred: Array<SoftEdge>, blocked: Array<SoftEdge> }}
 */
function deferStrict({ waveOf, depsByTask, edges }) {
	/** @type {Map<string, Set<string>>} */
	const adjacency = new Map();
	/**
	 * @param {string} pred
	 * @param {string} succ
	 */
	const addConstraint = (pred, succ) => {
		if (!adjacency.has(pred)) adjacency.set(pred, new Set());
		/** @type {Set<string>} */ (adjacency.get(pred)).add(succ);
	};

	/** @type {Array<SoftEdge>} */
	const deferred = [];
	for (const { after, before } of sortEdges(Array.isArray(edges) ? edges : [])) {
		const afterWave = waveOf.get(after);
		const beforeWave = waveOf.get(before);
		if (afterWave === undefined || beforeWave === undefined || afterWave !== beforeWave) continue;
		// Adding `before → after` closes a cycle iff `after` already reaches
		// `before` through the combined graph (mirrors `normalizeSoftEdges`).
		if (constraintReaches(adjacency, after, before)) continue;
		addConstraint(before, after);
		deferred.push({ after, before });
	}

	// Hard dependency edges join the same adjacency; dependencies outside the
	// planned wave set do not constrain layering.
	for (const [taskId, deps] of Object.entries(depsByTask ?? {})) {
		if (!waveOf.has(String(taskId))) continue;
		for (const dep of Array.isArray(deps) ? deps : []) {
			if (waveOf.has(dep)) addConstraint(dep, String(taskId));
		}
	}

	/** @type {Map<string, number>} */
	const inDegree = new Map();
	for (const taskId of waveOf.keys()) inDegree.set(taskId, 0);
	for (const successors of adjacency.values()) {
		for (const succ of successors) {
			inDegree.set(succ, (inDegree.get(succ) ?? 0) + 1);
		}
	}

	const sortedTasks = [...waveOf.keys()].sort(compareTaskIds);
	/** @type {Map<string, number>} */
	const layer = new Map();
	let currentLayer = 0;
	let frontier = sortedTasks.filter((taskId) => (inDegree.get(taskId) ?? 0) === 0);
	while (frontier.length > 0) {
		/** @type {string[]} */
		const next = [];
		for (const taskId of frontier) {
			layer.set(taskId, currentLayer);
			for (const succ of adjacency.get(taskId) ?? []) {
				const remaining = (inDegree.get(succ) ?? 1) - 1;
				inDegree.set(succ, remaining);
				if (remaining === 0) next.push(succ);
			}
		}
		frontier = next.sort(compareTaskIds);
		currentLayer += 1;
	}

	const unassigned = sortedTasks.filter((taskId) => !layer.has(taskId));
	if (unassigned.length > 0) {
		// Unreachable with cycle-checked constraints over an acyclic hard
		// graph; fail fast rather than emit a wave layout missing tasks.
		throw new Error(
			'Soft-edge strict deferral produced an unsatisfiable constraint graph: ' +
				unassigned.join(', '),
		);
	}

	/** @type {Map<number, string[]>} */
	const byLayer = new Map();
	for (const taskId of sortedTasks) {
		const depth = /** @type {number} */ (layer.get(taskId));
		if (!byLayer.has(depth)) byLayer.set(depth, []);
		/** @type {string[]} */ (byLayer.get(depth)).push(taskId);
	}
	const layeredWaves = [...byLayer.keys()]
		.sort((a, b) => a - b)
		.map((depth) => /** @type {string[]} */ (byLayer.get(depth)));
	return { waves: layeredWaves, deferred, blocked: [] };
}

/**
 * SP-983 / #470: defer same-wave soft edges to later topological waves.
 *
 * Applied in `buildPlan` to the `topoWaves` output **before**
 * `partitionReadySets`. For every surviving soft edge whose `after` and
 * `before` share a topological wave:
 *
 * - `tiebreak` (default): `after` moves to the next wave only when that wave
 *   already exists **and** hosts none of `after`'s direct dependents — the
 *   wave count never grows and hard order holds.
 * - `strict`: `after` always moves behind `before`, shifting transitive
 *   dependents as needed — the wave count may grow.
 * - `off`: pass-through; the caller skips soft edges entirely in this mode.
 *
 * Edges whose ends do not share a wave (or are absent from `waves`) need no
 * deferral and are never deferred or blocked. Pure: the input `waves` array
 * and its entries are never mutated.
 *
 * @param {{
 *   waves: Array<string[]>,
 *   depsByTask: Record<string, string[]>,
 *   edges: Array<SoftEdge>,
 *   mode: HonorSoftEdgesMode,
 * }} args
 * @returns {SoftEdgeDeferral}
 */
export function deferSoftEdgeTasks({ waves, depsByTask, edges, mode }) {
	if (!HONOR_SOFT_EDGES_MODES.includes(mode)) {
		throw new Error(
			`waves.honorSoftEdges must be one of ${HONOR_SOFT_EDGES_MODES.map((value) => JSON.stringify(value)).join(' | ')}: ${JSON.stringify(mode)}`,
		);
	}
	const inputWaves = Array.isArray(waves) ? waves : [];
	const { waveOf, waveLists } = buildWavePositions(inputWaves);
	if (mode === 'off') {
		return { waves: waveLists, deferred: [], blocked: [] };
	}
	if (mode === 'strict') {
		return deferStrict({ waveOf, depsByTask, edges });
	}
	const dependents = buildDirectDependents(depsByTask);
	const { deferred, blocked } = deferTiebreak({ waveLists, waveOf, dependents, edges });
	// A wave can empty out when all of its tasks defer; dropping it keeps
	// `partitionReadySets` from emitting an empty wave. Renumbering preserves
	// relative order, so hard order and deferral results still hold.
	const nonEmptyWaves = waveLists.filter((taskIds) => taskIds.length > 0);
	return { waves: nonEmptyWaves, deferred, blocked };
}

/**
 * Where a task sits in a plan, for soft-edge reporting.
 *
 * @typedef {Object} TaskPosition
 * @property {number} waveIndex Position of the wave in the `waves` array.
 * @property {number} tickIndex Tick within the wave (0 when the wave has no `ticks`).
 * @property {number} laneIndex Lane within the tick.
 * @property {number} positionInLane Ordered slot of the task within its lane.
 */

/**
 * Index each task's position by scanning `wave.ticks[].lanes` (the shape
 * `buildPlan` emits). First occurrence wins. Waves without `ticks` fall
 * back to a single implicit lane ordered by `taskIds`, so minimal fixtures
 * work too.
 *
 * @param {Array<any>} waves
 * @returns {Map<string, TaskPosition>}
 */
function buildPositionIndex(waves) {
	/** @type {Map<string, TaskPosition>} */
	const positions = new Map();
	for (let waveIndex = 0; waveIndex < waves.length; waveIndex++) {
		const wave = waves[waveIndex];
		const ticks = Array.isArray(wave?.ticks) ? wave.ticks : null;
		if (ticks) {
			for (let tickIndex = 0; tickIndex < ticks.length; tickIndex++) {
				const lanes = Array.isArray(ticks[tickIndex]?.lanes) ? ticks[tickIndex].lanes : [];
				for (let laneIndex = 0; laneIndex < lanes.length; laneIndex++) {
					const lane = Array.isArray(lanes[laneIndex]) ? lanes[laneIndex] : [];
					for (let slot = 0; slot < lane.length; slot++) {
						const taskId = lane[slot];
						if (typeof taskId !== 'string' || positions.has(taskId)) continue;
						positions.set(taskId, { waveIndex, tickIndex, laneIndex, positionInLane: slot });
					}
				}
			}
			continue;
		}
		const taskIds = Array.isArray(wave?.taskIds) ? wave.taskIds : [];
		for (let slot = 0; slot < taskIds.length; slot++) {
			const taskId = taskIds[slot];
			if (typeof taskId !== 'string' || positions.has(taskId)) continue;
			positions.set(taskId, { waveIndex, tickIndex: 0, laneIndex: 0, positionInLane: slot });
		}
	}
	return positions;
}

/**
 * @param {TaskPosition} a
 * @param {TaskPosition} b
 * @returns {number}
 */
function compareLaneOrder(a, b) {
	if (a.tickIndex !== b.tickIndex) return a.tickIndex - b.tickIndex;
	if (a.laneIndex !== b.laneIndex) return a.laneIndex - b.laneIndex;
	return a.positionInLane - b.positionInLane;
}

/**
 * Report which soft edges the executed wave plan honored.
 *
 * An edge `{ after, before }` is **unhonored** when:
 * - it was dropped by `normalizeSoftEdges` (keeps its drop reason), or
 * - `after` landed in an earlier wave than `before` (`reason: 'earlier_wave'`), or
 * - `after` is ahead of `before` within the same lane of the same wave
 *   (`reason: 'lane_order'`).
 *
 * Same wave, different lanes counts as honored (lanes run concurrently).
 * An edge whose ends are missing from `waves` cannot show an observed
 * violation and counts as honored — the three unhonored conditions above
 * are exhaustive. Both outputs sort canonically by `(after, before)`.
 *
 * SP-983 / #470: `blocked` carries the `tiebreak` edges whose deferral was
 * attempted and refused (`deferSoftEdgeTasks`). When such an edge still ends
 * up violated (same wave, ahead in its lane), it stays unhonored with the
 * more precise reason `would_add_wave` instead of `lane_order` — the lane
 * violation is attributable to the wave deferral could not add. Blocked
 * edges observed honored (same wave, later lane slot) still count as
 * honored, matching the observational contract of this report.
 *
 * @param {{
 *   edges: Array<SoftEdge>,
 *   dropped: Array<DroppedSoftEdge>,
 *   waves: Array<any>,
 *   blocked?: Array<SoftEdge>,
 * }} args
 * @returns {{
 *   honored: SoftEdge[],
 *   unhonored: Array<SoftEdge & { reason: string }>,
 * }}
 */
export function reportSoftEdges({ edges, dropped, waves, blocked }) {
	const positions = buildPositionIndex(Array.isArray(waves) ? waves : []);
	const reportEdges = Array.isArray(edges) ? edges : [];
	const droppedEdges = Array.isArray(dropped) ? dropped : [];
	const blockedKeys = new Set(
		(Array.isArray(blocked) ? blocked : []).map(({ after, before }) => `${after}\u0000${before}`),
	);

	/** @type {Array<SoftEdge & { reason: string }>} */
	const unhonored = [];
	for (const { after, before, reason } of droppedEdges) {
		unhonored.push({ after, before, reason: String(reason) });
	}

	/** @type {SoftEdge[]} */
	const honored = [];
	for (const { after, before } of reportEdges) {
		const afterPos = positions.get(after);
		const beforePos = positions.get(before);
		if (!afterPos || !beforePos) {
			honored.push({ after, before });
			continue;
		}
		if (afterPos.waveIndex < beforePos.waveIndex) {
			unhonored.push({ after, before, reason: 'earlier_wave' });
			continue;
		}
		const sameLane =
			afterPos.waveIndex === beforePos.waveIndex && compareLaneOrder(afterPos, beforePos) < 0;
		if (sameLane) {
			// `after` runs ahead of its preferred predecessor in one lane. A
			// blocked `tiebreak` deferral reports the more precise root cause.
			const reason = blockedKeys.has(`${after}\u0000${before}`) ? 'would_add_wave' : 'lane_order';
			unhonored.push({ after, before, reason });
			continue;
		}
		honored.push({ after, before });
	}

	return { honored: sortEdges(honored), unhonored: unhonored.sort(compareDroppedEdges) };
}
