import assert from 'node:assert/strict';
import test from 'node:test';

import { buildGraph, compareTaskPriority, computeTaskPriority, topoWaves } from '../../src/planner/graph.mjs';
import { partitionReadySets } from '../../src/planner/waves.mjs';

/**
 * Diamond DAG:
 *   SP-002, SP-003 depend on SP-001
 *   SP-004 depends on SP-002 and SP-003
 *   SP-005 depends on SP-004
 */
const DIAMOND_DEPS = {
	'SP-001': [],
	'SP-002': ['SP-001'],
	'SP-003': ['SP-001'],
	'SP-004': ['SP-002', 'SP-003'],
	'SP-005': ['SP-004'],
};

test('computeTaskPriority counts unique transitive dependents and longest downstream chain', () => {
	const priority = computeTaskPriority(buildGraph(DIAMOND_DEPS));

	// Leaf.
	assert.deepEqual(priority['SP-005'], { dependents: 0, chain: 0 });
	// Single dependent chain: SP-004 -> SP-005.
	assert.deepEqual(priority['SP-004'], { dependents: 1, chain: 1 });
	// Both mid nodes reach {SP-004, SP-005} with a 2-hop path to the leaf.
	assert.deepEqual(priority['SP-002'], { dependents: 2, chain: 2 });
	assert.deepEqual(priority['SP-003'], { dependents: 2, chain: 2 });
	// Diamond root reaches all four downstream tasks exactly once each (not 6);
	// longest path SP-001 -> SP-002 -> SP-004 -> SP-005 is 3 hops.
	assert.deepEqual(priority['SP-001'], { dependents: 4, chain: 3 });
});

test('computeTaskPriority handles a straight chain without diamond double-counting', () => {
	const priority = computeTaskPriority(
		buildGraph({
			'SP-001': [],
			'SP-002': ['SP-001'],
			'SP-003': ['SP-002'],
			'SP-004': ['SP-003'],
		}),
	);

	assert.deepEqual(priority['SP-001'], { dependents: 3, chain: 3 });
	assert.deepEqual(priority['SP-002'], { dependents: 2, chain: 2 });
	assert.deepEqual(priority['SP-003'], { dependents: 1, chain: 1 });
	assert.deepEqual(priority['SP-004'], { dependents: 0, chain: 0 });
});

test('computeTaskPriority throws on a cyclic graph instead of looping', () => {
	assert.throws(
		() =>
			computeTaskPriority(
				buildGraph({
					'SP-001': ['SP-002'],
					'SP-002': ['SP-001'],
				}),
			),
		/acyclic/,
	);
});

test('compareTaskPriority sorts by dependents desc, then chain desc, then task ID', () => {
	const priorityByTask = {
		'SP-001': { dependents: 4, chain: 3 },
		'SP-002': { dependents: 2, chain: 2 },
		'SP-003': { dependents: 2, chain: 2 },
		'SP-004': { dependents: 1, chain: 1 },
		'SP-005': { dependents: 0, chain: 0 },
	};
	const compare = compareTaskPriority(priorityByTask);

	assert.deepEqual(
		['SP-004', 'SP-001', 'SP-005', 'SP-003', 'SP-002'].sort(compare),
		['SP-001', 'SP-002', 'SP-003', 'SP-004', 'SP-005'],
	);
});

test('compareTaskPriority breaks ties by task ID, numerically aware', () => {
	const compare = compareTaskPriority({
		'SP-999': { dependents: 2, chain: 2 },
		'SP-1000': { dependents: 2, chain: 2 },
		'SP-099': { dependents: 2, chain: 2 },
	});

	assert.deepEqual(['SP-1000', 'SP-999', 'SP-099'].sort(compare), ['SP-099', 'SP-999', 'SP-1000']);
});

test('compareTaskPriority treats unknown task IDs as zero priority', () => {
	const compare = compareTaskPriority({ 'SP-001': { dependents: 0, chain: 0 } });

	// Both unknown rank 0/0; ID tiebreak puts SP-001 before SP-002.
	assert.deepEqual(['SP-002', 'SP-001'].sort(compare), ['SP-001', 'SP-002']);
});

test('partitionReadySets under split with maxTasks 1 packs the highest-dependency task into chunk 0', () => {
	const depsByTask = {
		'SP-001': [],
		'SP-002': [],
		'SP-003': [],
		'SP-100': ['SP-003'],
		'SP-101': ['SP-003'],
		'SP-102': ['SP-003'],
		'SP-103': ['SP-002'],
	};
	const graph = buildGraph(depsByTask);
	const priorityByTask = computeTaskPriority(graph);

	// Wave 0 is the full ready-set in plain ID order; SP-003 (highest ID, 3
	// dependents) must move to chunk 0 ahead of SP-001 and SP-002. Wave 1 holds
	// the dependents themselves.
	const { waves: topoWaves_ } = topoWaves(graph);
	assert.deepEqual(topoWaves_[0], ['SP-001', 'SP-002', 'SP-003']);

	const result = partitionReadySets({
		waves: [['SP-001', 'SP-002', 'SP-003']],
		priorityByTask,
		maxTasks: 1,
		mode: 'split',
	});

	assert.deepEqual(result.waves, [['SP-003'], ['SP-002'], ['SP-001']]);
	assert.deepEqual(result.waveMetadata, [
		{ sourceWaveIndex: 0, chunkIndex: 0, chunkCount: 3, chunkReason: 'count' },
		{ sourceWaveIndex: 0, chunkIndex: 1, chunkCount: 3, chunkReason: 'count' },
		{ sourceWaveIndex: 0, chunkIndex: 2, chunkCount: 3, chunkReason: null },
	]);
});

test('priority ordering also drives weighted packing, not just count slicing', () => {
	const depsByTask = {
		'SP-001': [],
		'SP-002': [],
		'SP-003': [],
		'SP-100': ['SP-003'],
		'SP-101': ['SP-003'],
		'SP-102': ['SP-003'],
	};
	const priorityByTask = computeTaskPriority(buildGraph(depsByTask));

	// maxTasks 3 alone would keep one chunk; the weight cap forces weighted
	// packing, which must follow the priority order (SP-003 first).
	const result = partitionReadySets({
		waves: [['SP-001', 'SP-002', 'SP-003']],
		tasksById: {
			'SP-001': { size: 'S' },
			'SP-002': { size: 'S' },
			'SP-003': { size: 'S' },
		},
		priorityByTask,
		maxTasks: 3,
		maxWeight: 1,
		mode: 'split',
	});

	assert.deepEqual(result.waves, [['SP-003'], ['SP-001'], ['SP-002']]);
});

test("omitted priorityByTask keeps today's sorted-ID ordering (count slicing)", () => {
	const result = partitionReadySets({
		waves: [['SP-001', 'SP-002', 'SP-003']],
		maxTasks: 1,
		mode: 'split',
	});

	assert.deepEqual(result.waves, [['SP-001'], ['SP-002'], ['SP-003']]);
	assert.deepEqual(result.waveMetadata, [
		{ sourceWaveIndex: 0, chunkIndex: 0, chunkCount: 3, chunkReason: 'count' },
		{ sourceWaveIndex: 0, chunkIndex: 1, chunkCount: 3, chunkReason: 'count' },
		{ sourceWaveIndex: 0, chunkIndex: 2, chunkCount: 3, chunkReason: null },
	]);
});

test("omitted priorityByTask keeps today's plain lexicographic ordering (weighted packing)", () => {
	const result = partitionReadySets({
		waves: [['SP-003', 'SP-001', 'SP-002']],
		tasksById: {
			'SP-001': { size: 'S' },
			'SP-002': { size: 'S' },
			'SP-003': { size: 'S' },
		},
		maxTasks: 3,
		maxWeight: 1,
		mode: 'split',
	});

	// Same result as before SP-971: plain sort normalizes discovery order.
	assert.deepEqual(result.waves, [['SP-001'], ['SP-002'], ['SP-003']]);
});
