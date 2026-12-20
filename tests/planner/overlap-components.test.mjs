import assert from 'node:assert/strict';
import test from 'node:test';

import { buildOverlapComponents } from '../../src/planner/overlap-components.mjs';
import { resolveTaskWeight, TASK_SIZE_WEIGHTS } from '../../src/planner/waves.mjs';

/**
 * @param {{ fileScope?: string[], size?: 'S'|'M'|'L'|'XL', reviewLevel?: number, testCommand?: string|null }} [options]
 * @returns {{ fileScope: string[], size?: string, reviewLevel?: number, testCommand?: string|null }}
 */
function makeTask({ fileScope = [], size = 'S', reviewLevel = 0, testCommand = 'true' } = {}) {
	return { fileScope, size, reviewLevel, testCommand };
}

test('disjoint tasks form singletons', () => {
	const tasksById = {
		'SP-101': makeTask({ fileScope: ['src/a/**'] }),
		'SP-102': makeTask({ fileScope: ['src/b/**'] }),
		'SP-103': makeTask({ fileScope: ['docs/**'] }),
	};

	const components = buildOverlapComponents(Object.keys(tasksById), tasksById);

	assert.deepEqual(
		components.map((component) => component.taskIds),
		[['SP-101'], ['SP-102'], ['SP-103']],
	);
});

test('transitive chain A–B–C lands in one component even though A and C are disjoint', () => {
	const tasksById = {
		'SP-201': makeTask({ fileScope: ['src/a/**'] }),
		'SP-202': makeTask({ fileScope: ['src/a/**', 'src/c/**'] }),
		'SP-203': makeTask({ fileScope: ['src/c/**'] }),
		'SP-204': makeTask({ fileScope: ['src/isolated/**'] }),
	};

	const components = buildOverlapComponents(Object.keys(tasksById), tasksById);

	assert.deepEqual(
		components.map((component) => component.taskIds),
		[['SP-201', 'SP-202', 'SP-203'], ['SP-204']],
	);
});

test('empty and missing File Scopes are singletons', () => {
	const tasksById = {
		'SP-301': makeTask({ fileScope: [] }),
		// No fileScope property at all — exercises the undefined-scope path.
		'SP-302': { size: 'S', reviewLevel: 0, testCommand: 'true' },
		'SP-303': makeTask({ fileScope: ['src/shared/**'] }),
	};

	const components = buildOverlapComponents(Object.keys(tasksById), tasksById);

	assert.deepEqual(
		components.map((component) => component.taskIds),
		[['SP-301'], ['SP-302'], ['SP-303']],
	);
});

test('component weight sums resolveTaskWeight (S/M bases plus L2 bump)', () => {
	assert.equal(TASK_SIZE_WEIGHTS.S, 1);
	assert.equal(TASK_SIZE_WEIGHTS.M, 2);

	const tasksById = {
		// Two overlapping tasks: M (2) + S with reviewLevel 2 (1 + 1) → 4.
		'SP-401': makeTask({ fileScope: ['src/pair/**'], size: 'M' }),
		'SP-402': makeTask({ fileScope: ['src/pair/**'], reviewLevel: 2 }),
		// Singleton S with a heavy verify command: 1 + 1 → 2.
		'SP-403': makeTask({ fileScope: ['src/alone/**'], testCommand: 'npm run release:check' }),
	};

	const components = buildOverlapComponents(Object.keys(tasksById), tasksById);

	assert.deepEqual(components, [
		{ taskIds: ['SP-401', 'SP-402'], weight: 4 },
		{ taskIds: ['SP-403'], weight: 2 },
	]);
	for (const component of components) {
		const expected = component.taskIds.reduce(
			(sum, id) => sum + resolveTaskWeight(tasksById[id]),
			0,
		);
		assert.equal(component.weight, expected);
	}
});

test('components sort by weight descending, then by first task ID', () => {
	const tasksById = {
		// Weight-2 ties: S with L2 bump (2), M (2), and an S+S pair (1+1).
		'SP-501': makeTask({ fileScope: ['src/tie-one/**'], reviewLevel: 2 }),
		'SP-502': makeTask({ fileScope: ['src/tie-two/**'], size: 'M' }),
		'SP-503': makeTask({ fileScope: ['src/tie-three/**'] }),
		'SP-504': makeTask({ fileScope: ['src/tie-three/**'] }),
		// Heaviest: three overlapping S tasks → 3.
		'SP-505': makeTask({ fileScope: ['src/big/**'] }),
		'SP-506': makeTask({ fileScope: ['src/big/**'] }),
		'SP-507': makeTask({ fileScope: ['src/big/**'] }),
	};

	const components = buildOverlapComponents(Object.keys(tasksById), tasksById);

	assert.deepEqual(
		components.map((component) => [component.taskIds, component.weight]),
		[
			[['SP-505', 'SP-506', 'SP-507'], 3],
			[['SP-501'], 2],
			[['SP-502'], 2],
			[['SP-503', 'SP-504'], 2],
		],
	);
});

test('output is deterministic regardless of input order and collapses duplicates', () => {
	const tasksById = {
		'SP-601': makeTask({ fileScope: ['src/a/**'] }),
		'SP-602': makeTask({ fileScope: ['src/a/**', 'src/b/**'] }),
		'SP-603': makeTask({ fileScope: ['src/b/**'] }),
		'SP-604': makeTask({ fileScope: ['src/c/**'] }),
	};

	const orders = [
		['SP-601', 'SP-602', 'SP-603', 'SP-604'],
		['SP-604', 'SP-603', 'SP-602', 'SP-601'],
		['SP-602', 'SP-604', 'SP-601', 'SP-603'],
		['SP-601', 'SP-602', 'SP-601', 'SP-603', 'SP-603', 'SP-604'],
	];

	const [baseline] = orders.map((order) =>
		buildOverlapComponents(order, tasksById),
	);
	for (const order of orders) {
		assert.deepEqual(buildOverlapComponents(order, tasksById), baseline);
	}
	assert.deepEqual(baseline, [
		{ taskIds: ['SP-601', 'SP-602', 'SP-603'], weight: 3 },
		{ taskIds: ['SP-604'], weight: 1 },
	]);
});

test('empty taskIds yield no components', () => {
	assert.deepEqual(buildOverlapComponents([], {}), []);
});

test('custom compareTasks orders member IDs and breaks weight ties', () => {
	const tasksById = {
		'SP-701': makeTask({ fileScope: ['src/one/**'] }),
		'SP-702': makeTask({ fileScope: ['src/one/**'] }),
		'SP-703': makeTask({ fileScope: ['src/two/**'] }),
		'SP-704': makeTask({ fileScope: ['src/two/**'] }),
	};
	/** @param {string} a @param {string} b @returns {number} */
	const reverseCompare = (a, b) => -a.localeCompare(b);

	const components = buildOverlapComponents(Object.keys(tasksById), tasksById, {
		compareTasks: reverseCompare,
	});

	// Equal weights: reverse comparator puts SP-704/SP-703 before SP-702/SP-701,
	// and member IDs sort reversed inside each component.
	assert.deepEqual(
		components.map((component) => component.taskIds),
		[['SP-704', 'SP-703'], ['SP-702', 'SP-701']],
	);
});
