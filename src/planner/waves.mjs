// @ts-nocheck
/**
 * Wave planning with file-scope overlap detection and lane serialization (SP-353 / issue #31).
 */

import { WAVE_MODES } from '../config/spine-config-schema.mjs';
import { compareTaskPriority } from './graph.mjs';
import { fileScopesOverlap, findWaveFileScopeOverlaps } from './file-scope.mjs';
import { deriveMatrixRowId } from './matrix.mjs';

/** Base ready-set packing weights (SP-919 / #406). Unknown sizes use the S weight. */
export const TASK_SIZE_WEIGHTS = Object.freeze({ S: 1, M: 2, L: 3, XL: 4 });

const HEAVY_VERIFY_COMMAND_RE =
	/(?:\bcoverage:check\b|\brelease:check\b|\b(?:npm|pnpm|yarn)(?:\s+run)?\s+test\b|\bplaywright\b|\be2e\b)/i;

/**
 * Resolve a task's deterministic packing weight from plan-time packet signals.
 * Review levels 2–3 and full-suite-style verification each add one point.
 *
 * @param {{ size?: string|null, reviewLevel?: number, testCommand?: string|null }} [task]
 * @returns {number}
 */
export function resolveTaskWeight(task = {}) {
	const baseWeight = TASK_SIZE_WEIGHTS[task.size] ?? TASK_SIZE_WEIGHTS.S;
	const reviewBump = task.reviewLevel >= 2 ? 1 : 0;
	const verifyBump = HEAVY_VERIFY_COMMAND_RE.test(task.testCommand ?? '') ? 1 : 0;
	return baseWeight + reviewBump + verifyBump;
}

/**
 * Next-fit pack one ready-set under both count and weight caps. Without priority
 * the plain lexicographic sort makes the result independent of discovery order;
 * with `priorityByTask` the caller has already ordered `taskIds`, so that order
 * is preserved. An individually overweight task forms a singleton rather than
 * being dropped or causing an unbounded retry loop.
 *
 * @param {string[]} taskIds
 * @param {Record<string, { size?: string|null, reviewLevel?: number, testCommand?: string|null }>} tasksById
 * @param {number} maxTasks
 * @param {number} maxWeight
 * @param {Record<string, import('./graph.mjs').TaskPriority> | null} [priorityByTask]
 * @returns {string[][]}
 */
function packWeightedReadySet(taskIds, tasksById, maxTasks, maxWeight, priorityByTask = null) {
	/** @type {string[][]} */
	const chunks = [];
	/** @type {string[]} */
	let chunk = [];
	let chunkWeight = 0;

	const ordered = priorityByTask ? [...taskIds] : [...taskIds].sort();
	for (const taskId of ordered) {
		const taskWeight = resolveTaskWeight(tasksById[taskId]);
		const countFull = chunk.length >= maxTasks;
		const weightFull = chunkWeight + taskWeight > maxWeight;
		if (chunk.length > 0 && (countFull || weightFull)) {
			chunks.push(chunk);
			chunk = [];
			chunkWeight = 0;
		}
		chunk.push(taskId);
		chunkWeight += taskWeight;
	}
	if (chunk.length > 0) chunks.push(chunk);
	return chunks;
}

/**
 * Partition independent tasks within each topological ready-set. Chunking never
 * moves tasks between source waves, so all dependencies remain in earlier waves.
 * A null/omitted maxWeight retains the original count-only slicing behavior.
 * When `priorityByTask` is given (SP-971 / #436), every ready-set is ordered by
 * critical-path priority before count slicing or weighted packing, so unblockers
 * land in the earliest chunk; when omitted, ordering is unchanged.
 *
 * @param {{ waves: string[][], tasksById?: Record<string, { size?: string|null, reviewLevel?: number, testCommand?: string|null }>, maxTasks: number, maxWeight?: number|null, mode: 'warn' | 'split' | 'fail', priorityByTask?: Record<string, import('./graph.mjs').TaskPriority> | null }} args
 * @returns {{ waves: string[][], waveMetadata: Array<{ sourceWaveIndex: number, chunkIndex: number, chunkCount: number }> }}
 */
export function partitionReadySets({ waves, tasksById = {}, maxTasks, maxWeight = null, mode, priorityByTask = null }) {
	if (typeof maxTasks !== 'number' || !Number.isInteger(maxTasks) || maxTasks < 1) {
		throw new Error('waves.maxTasks must be a positive integer');
	}
	if (maxWeight != null && (!Number.isInteger(maxWeight) || maxWeight < 1)) {
		throw new Error('waves.maxWeight must be a positive integer or null');
	}
	if (!WAVE_MODES.includes(mode)) {
		throw new Error(`waves.mode must be one of ${WAVE_MODES.join(', ')}`);
	}

	const partitionedWaves = [];
	const waveMetadata = [];
	const violations = [];

	for (let sourceWaveIndex = 0; sourceWaveIndex < waves.length; sourceWaveIndex++) {
		const taskIds = waves[sourceWaveIndex];
		const orderedTaskIds = priorityByTask
			? [...taskIds].sort(compareTaskPriority(priorityByTask))
			: taskIds;
		const totalWeight =
			maxWeight === null
				? null
				: taskIds.reduce((sum, taskId) => sum + resolveTaskWeight(tasksById[taskId]), 0);
		const overweight = totalWeight !== null && totalWeight > maxWeight;
		const oversized = taskIds.length > maxTasks || overweight;
		if (oversized && mode === 'fail') {
			violations.push({ sourceWaveIndex, taskCount: taskIds.length, totalWeight });
		}

		/** @type {string[][]} */
		let chunks = [[...orderedTaskIds]];
		if (oversized && mode === 'split') {
			if (maxWeight === null) {
				const chunkCount = Math.ceil(taskIds.length / maxTasks);
				chunks = Array.from({ length: chunkCount }, (_, chunkIndex) => {
					const offset = chunkIndex * maxTasks;
					return orderedTaskIds.slice(offset, offset + maxTasks);
				});
			} else {
				chunks = packWeightedReadySet(orderedTaskIds, tasksById, maxTasks, maxWeight, priorityByTask);
			}
		}

		const chunkCount = chunks.length;
		for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex++) {
			partitionedWaves.push(chunks[chunkIndex]);
			waveMetadata.push({ sourceWaveIndex, chunkIndex, chunkCount });
		}
	}

	if (mode === 'fail' && violations.length > 0) {
		const capDescription =
			maxWeight === null
				? `Wave size cap exceeded (waves.maxTasks: ${maxTasks} tasks per wave):`
				: `Wave size/weight cap exceeded (waves.maxTasks: ${maxTasks} tasks per wave; waves.maxWeight: ${maxWeight} weight per wave):`;
		const lines = [
			capDescription,
			...violations.map(({ sourceWaveIndex, taskCount, totalWeight }) => {
				const weightDetail = totalWeight === null ? '' : `; weight ${totalWeight}`;
				return `  Wave ${sourceWaveIndex}: ${taskCount} tasks${weightDetail}`;
			}),
			'Use waves.mode "split" or split the task scope into smaller ready-sets.',
		];
		throw new Error(lines.join('\n'));
	}

	return { waves: partitionedWaves, waveMetadata };
}

/**
 * @param {string[]} taskScope
 * @param {string[][]} laneTaskScopes
 * @returns {boolean}
 */
function taskOverlapsLane(taskScope, laneTaskScopes) {
	for (const laneScope of laneTaskScopes) {
		if (fileScopesOverlap(taskScope, laneScope)) return true;
	}
	return false;
}

/**
 * Greedy lane packing using glob-aware overlap checks from file-scope.mjs.
 *
 * @param {{ waves: string[][], tasksById: Record<string, { fileScope?: string[] }>, maxParallel: number, queueExcess?: boolean }} args
 * @returns {Array<{ index: number, taskIds: string[], virtualLaneCount: number, ticks: Array<{ index: number, lanes: string[][] }>, laneAssignments: Record<string, { virtualLane: number, tick: number, laneInTick: number }> }>}
 */
export function assignLanesToWaves({ waves, tasksById, maxParallel, queueExcess = true }) {
	const planned = [];

	for (let waveIndex = 0; waveIndex < waves.length; waveIndex++) {
		const rawWaveTaskIds = waves[waveIndex];
		const waveTaskIds = [];

		for (const taskId of rawWaveTaskIds) {
			const task = tasksById[taskId];
			if (!task) {
				throw new Error(`Missing task packet for ${taskId} during lane assignment`);
			}

			if (task.matrix && Array.isArray(task.matrix) && task.matrix.length > 0) {
				for (const row of task.matrix) {
					const rowId = deriveMatrixRowId(row, task.matrixColumns || []);
					const subTaskId = `${taskId}[${rowId}]`;
					waveTaskIds.push(subTaskId);
					if (!tasksById[subTaskId]) {
						tasksById[subTaskId] = {
							...task,
							taskId: subTaskId,
							matrixRow: row,
							parentTaskId: taskId
						};
					}
				}
			} else {
				waveTaskIds.push(taskId);
			}
		}

		/** @type {{ taskScopes: string[][], taskIds: string[] }} */
		const virtualLanes = [];

		/** @type {Record<string, { virtualLane: number, tick: number, laneInTick: number }>} */
		const laneAssignments = {};

		const virtualLaneForTask = {};

		for (const taskId of waveTaskIds) {
			const task = tasksById[taskId];

			const taskScope = Array.isArray(task.fileScope) ? task.fileScope : [];

			// Collect every virtual lane the task overlaps — not just the first
			// (SP-970 / #436). Lanes holding matrix rows of the same parent never
			// count as overlapping (rows of one parent stay parallel by design).
			const overlappedLaneIndices = [];
			for (let i = 0; i < virtualLanes.length; i++) {
				const lane = virtualLanes[i];

				const hasSameParent = lane.taskIds.some(id => {
					const other = tasksById[id];
					return other && other.parentTaskId && other.parentTaskId === task.parentTaskId;
				});

				if (!hasSameParent && taskOverlapsLane(taskScope, lane.taskScopes)) {
					overlappedLaneIndices.push(i);
				}
			}

			if (overlappedLaneIndices.length === 0) {
				// Zero overlaps: fresh virtual lane.
				virtualLanes.push({ taskScopes: [taskScope], taskIds: [taskId] });
				virtualLaneForTask[taskId] = virtualLanes.length - 1;
			} else {
				// One or several overlaps: merge every overlapped lane into the
				// lowest-indexed one so no two surviving lanes can overlap and
				// share a tick. Absorbed lanes keep their task order; the new
				// task is appended last.
				const target = virtualLanes[overlappedLaneIndices[0]];
				for (let k = 1; k < overlappedLaneIndices.length; k++) {
					const absorbed = virtualLanes[overlappedLaneIndices[k]];
					target.taskScopes.push(...absorbed.taskScopes);
					target.taskIds.push(...absorbed.taskIds);
				}
				// Remove absorbed lanes from the highest index down so the
				// remaining indices stay valid during removal.
				for (let k = overlappedLaneIndices.length - 1; k >= 1; k--) {
					virtualLanes.splice(overlappedLaneIndices[k], 1);
				}
				target.taskScopes.push(taskScope);
				target.taskIds.push(taskId);
				// Renumber the assignment map from the surviving lanes so virtual
				// lane indices stay dense and ordered for tick packing.
				for (let i = 0; i < virtualLanes.length; i++) {
					for (const id of virtualLanes[i].taskIds) {
						virtualLaneForTask[id] = i;
					}
				}
			}
		}

		const virtualLaneCount = virtualLanes.length;
		const tickCount = queueExcess ? Math.ceil(virtualLaneCount / maxParallel) : 1;

		const ticks = Array.from({ length: tickCount }, (_, t) => {
			return {
				index: t,
				lanes: Array.from({ length: maxParallel }, () => []),
			};
		});

		for (const taskId of waveTaskIds) {
			const virtualLane = virtualLaneForTask[taskId];
			const tick = queueExcess ? Math.floor(virtualLane / maxParallel) : 0;
			const laneInTick = virtualLane % maxParallel;
			laneAssignments[taskId] = { virtualLane, tick, laneInTick };
			ticks[tick].lanes[laneInTick].push(taskId);
		}

		planned.push({
			index: waveIndex,
			taskIds: waveTaskIds,
			virtualLaneCount,
			ticks,
			laneAssignments,
		});
	}

	return planned;
}

/**
 * @typedef {import('./file-scope.mjs').FileScopeOverlapPair} FileScopeOverlapPair
 */

/**
 * Detect same-wave file-scope overlaps and assign lanes that serialize conflicts.
 *
 * @param {{ waves: string[][], tasksById: Record<string, { fileScope?: string[] }>, maxParallel: number, queueExcess?: boolean }} args
 * @returns {{ waves: ReturnType<typeof assignLanesToWaves>, fileScopeOverlaps: FileScopeOverlapPair[] }}
 */
export function planWaves({ waves, tasksById, maxParallel, queueExcess = true }) {
	const fileScopeOverlaps = findWaveFileScopeOverlaps(waves, tasksById);
	const wavesWithLanes = assignLanesToWaves({
		waves,
		tasksById,
		maxParallel,
		queueExcess,
	});

	return { waves: wavesWithLanes, fileScopeOverlaps };
}

/**
 * Human-readable overlap report lines for plan output consumers.
 *
 * @param {FileScopeOverlapPair[]} overlaps
 * @returns {string[]}
 */
export function formatFileScopeOverlapWarnings(overlaps) {
	if (!Array.isArray(overlaps) || overlaps.length === 0) {
		return [];
	}

	const lines = ['File scope overlaps (tasks serialized to the same lane):'];
	for (const overlap of overlaps) {
		lines.push(`  Wave ${overlap.waveIndex}: ${overlap.taskA} ↔ ${overlap.taskB}`);
	}
	return lines;
}

/** Topological waves with more than this many tasks trigger a planner warning (FR-STA-12 / issue #143). */
export const WAVE_SIZE_WARN_THRESHOLD = 8;

/**
 * Collect warning lines when any wave exceeds the task limit.
 * Mega-waves stall pi workers (Phase 15 / SP-086–088).
 *
 * @param {string[][]} waves
 * @returns {string[]}
 */
export function collectWaveSizeWarnings(waves) {
	if (!Array.isArray(waves) || waves.length === 0) {
		return [];
	}

	/** @type {Array<{ waveIndex: number, taskCount: number }>} */
	const oversized = [];
	for (let waveIndex = 0; waveIndex < waves.length; waveIndex++) {
		const taskIds = waves[waveIndex];
		const taskCount = Array.isArray(taskIds) ? taskIds.length : 0;
		if (taskCount > WAVE_SIZE_WARN_THRESHOLD) {
			oversized.push({ waveIndex, taskCount });
		}
	}

	if (oversized.length === 0) {
		return [];
	}

	const lines = [
		`Wave size warning: ${oversized.length} wave(s) exceed ${WAVE_SIZE_WARN_THRESHOLD} tasks (mega-waves stall pi workers):`,
	];
	for (const { waveIndex, taskCount } of oversized) {
		lines.push(`  Wave ${waveIndex}: ${taskCount} tasks`);
	}
	lines.push(
		'  Split waves per create-spine-tasks guidance (prefer ≤4 M-sized tasks per wave; see skills/create-spine-tasks/SKILL.md).',
	);
	return lines;
}
