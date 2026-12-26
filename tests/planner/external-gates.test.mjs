import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveHeldTasks } from '../../src/planner/external-gates.mjs';

/**
 * Stub `resolveIssueState` (SP-995 contract): maps `provider#number` keys to
 * `{ state, error? }` results and counts calls for memoization-adjacent
 * assertions.
 *
 * @param {Record<string, { state: 'open'|'closed'|'unknown', error?: string }>} statesByRef
 * @returns {{ resolve: (ref: { provider: string|null, number: number }) => { state: 'open'|'closed'|'unknown', error?: string }, calls: number }}
 */
function stubResolver(statesByRef) {
	const key = (ref) => `${ref.provider ?? ''}#${ref.number}`;
	return {
		calls: 0,
		resolve(ref) {
			this.calls += 1;
			return statesByRef[key(ref)] ?? { state: 'unknown', error: `unstubbed:${key(ref)}` };
		},
	};
}

test('#469: an open issue holds SP-356 as external_gate_open and its dependent as held_by_dependency', () => {
	const tasksById = {
		'SP-356': { blockedUntilClosed: [{ provider: null, number: 356, raw: '#356' }] },
		'SP-400': {},
	};
	const resolver = stubResolver({ '#356': { state: 'open' } });

	const { held } = resolveHeldTasks({
		tasksById,
		depsByTask: { 'SP-400': ['SP-356'] },
		holds: [],
		resolveIssueState: (ref) => resolver.resolve(ref),
	});

	assert.deepEqual(held, {
		'SP-356': {
			code: 'external_gate_open',
			blockers: [{ kind: 'issue', ref: { provider: null, number: 356 }, state: 'open' }],
		},
		'SP-400': {
			code: 'held_by_dependency',
			blockers: [{ kind: 'dependency', taskId: 'SP-356' }],
		},
	});
});

test('#469: a closed issue releases the task and its dependents', () => {
	const tasksById = {
		'SP-356': { blockedUntilClosed: [{ provider: null, number: 356 }] },
		'SP-400': {},
	};
	const resolver = stubResolver({ '#356': { state: 'closed' } });

	const { held } = resolveHeldTasks({
		tasksById,
		depsByTask: { 'SP-400': ['SP-356'] },
		holds: [],
		resolveIssueState: (ref) => resolver.resolve(ref),
	});

	assert.deepEqual(held, {});
});

test('unknown issue state stays held and carries the resolver error', () => {
	const tasksById = { 'SP-356': { blockedUntilClosed: [{ provider: 'gitlab', number: 7 }] } };
	const resolver = stubResolver({ 'gitlab#7': { state: 'unknown', error: 'gh: timeout' } });

	const { held } = resolveHeldTasks({
		tasksById,
		depsByTask: {},
		holds: [],
		resolveIssueState: (ref) => resolver.resolve(ref),
	});

	assert.deepEqual(held['SP-356'], {
		code: 'external_gate_open',
		blockers: [{ kind: 'issue', ref: { provider: 'gitlab', number: 7 }, state: 'unknown', error: 'gh: timeout' }],
	});
});

test('a throwing resolver fails closed as unknown, not released', () => {
	const tasksById = { 'SP-356': { blockedUntilClosed: [{ provider: null, number: 356 }] } };

	const { held } = resolveHeldTasks({
		tasksById,
		depsByTask: {},
		holds: [],
		resolveIssueState: () => {
			throw new Error('resolver exploded');
		},
	});

	assert.deepEqual(held['SP-356'], {
		code: 'external_gate_open',
		blockers: [{ kind: 'issue', ref: { provider: null, number: 356 }, state: 'unknown', error: 'resolver exploded' }],
	});
});

test('a manual hold holds the task with its reason', () => {
	const tasksById = { 'SP-300': {}, 'SP-301': {} };

	const { held } = resolveHeldTasks({
		tasksById,
		depsByTask: {},
		holds: [{ taskId: 'SP-300', reason: 'device run' }],
		resolveIssueState: undefined,
	});

	assert.deepEqual(held, {
		'SP-300': { code: 'manual_hold', blockers: [{ kind: 'hold', reason: 'device run' }] },
	});
});

test('an unreadable holds file holds every task as manual_hold naming the error', () => {
	const tasksById = { 'SP-300': {}, 'SP-301': { blockedUntilClosed: [{ provider: null, number: 9 }] } };
	const resolver = stubResolver({ '#9': { state: 'closed' } });

	const { held } = resolveHeldTasks({
		tasksById,
		depsByTask: {},
		holds: [],
		holdsError: 'EACCES: .spine/task-holds.json',
		resolveIssueState: (ref) => resolver.resolve(ref),
	});

	assert.deepEqual(held['SP-300'], {
		code: 'manual_hold',
		blockers: [{ kind: 'hold', error: 'EACCES: .spine/task-holds.json' }],
	});
	// Fail closed: even the released gate cannot override the holds-file error,
	// and its (closed → released) state still leaves no issue blocker.
	assert.deepEqual(held['SP-301'], {
		code: 'manual_hold',
		blockers: [{ kind: 'hold', error: 'EACCES: .spine/task-holds.json' }],
	});
});

test('a missing resolver holds ref-declaring tasks with no_resolver; tasks without refs stay free', () => {
	const tasksById = {
		'SP-356': { blockedUntilClosed: [{ provider: null, number: 356 }, { provider: 'gitlab', number: 7 }] },
		'SP-301': {},
	};

	const { held } = resolveHeldTasks({ tasksById, depsByTask: {}, holds: [], resolveIssueState: undefined });

	assert.deepEqual(held['SP-356'], {
		code: 'external_gate_open',
		blockers: [
			{ kind: 'issue', ref: { provider: null, number: 356 }, state: 'unknown', error: 'no_resolver' },
			{ kind: 'issue', ref: { provider: 'gitlab', number: 7 }, state: 'unknown', error: 'no_resolver' },
		],
	});
	assert.equal('SP-301' in held, false);
});

test('a task with both a hold and an open issue keeps every blocker under manual_hold precedence', () => {
	const tasksById = { 'SP-356': { blockedUntilClosed: [{ provider: null, number: 356 }] } };
	const resolver = stubResolver({ '#356': { state: 'open' } });

	const { held } = resolveHeldTasks({
		tasksById,
		depsByTask: {},
		holds: [{ taskId: 'SP-356', reason: 'device run' }],
		resolveIssueState: (ref) => resolver.resolve(ref),
	});

	assert.deepEqual(held['SP-356'], {
		code: 'manual_hold',
		blockers: [
			{ kind: 'hold', reason: 'device run' },
			{ kind: 'issue', ref: { provider: null, number: 356 }, state: 'open' },
		],
	});
});

test('held_by_dependency propagates transitively and each task names its direct held dependency', () => {
	const tasksById = { 'SP-100': { blockedUntilClosed: [{ provider: null, number: 100 }] }, 'SP-200': {}, 'SP-300': {}, 'SP-400': {} };
	const resolver = stubResolver({ '#100': { state: 'open' } });

	const { held } = resolveHeldTasks({
		tasksById,
		depsByTask: { 'SP-200': ['SP-100'], 'SP-300': ['SP-200'], 'SP-400': ['SP-300'] },
		holds: [],
		resolveIssueState: (ref) => resolver.resolve(ref),
	});

	assert.deepEqual(held, {
		'SP-100': {
			code: 'external_gate_open',
			blockers: [{ kind: 'issue', ref: { provider: null, number: 100 }, state: 'open' }],
		},
		'SP-200': { code: 'held_by_dependency', blockers: [{ kind: 'dependency', taskId: 'SP-100' }] },
		'SP-300': { code: 'held_by_dependency', blockers: [{ kind: 'dependency', taskId: 'SP-200' }] },
		'SP-400': { code: 'held_by_dependency', blockers: [{ kind: 'dependency', taskId: 'SP-300' }] },
	});
});

test('dependency propagation is a fixpoint: an unheld cycle stays unheld', () => {
	const tasksById = { 'SP-100': {}, 'SP-200': {} };

	const { held } = resolveHeldTasks({
		tasksById,
		depsByTask: { 'SP-100': ['SP-200'], 'SP-200': ['SP-100'] },
		holds: [],
		resolveIssueState: undefined,
	});

	assert.deepEqual(held, {});
});

test('a gated task that also has a held dependency keeps both blockers under external_gate_open', () => {
	const tasksById = { 'SP-100': { blockedUntilClosed: [{ provider: null, number: 100 }] }, 'SP-200': { blockedUntilClosed: [{ provider: null, number: 200 }] } };
	const resolver = stubResolver({ '#100': { state: 'open' }, '#200': { state: 'open' } });

	const { held } = resolveHeldTasks({
		tasksById,
		depsByTask: { 'SP-200': ['SP-100'] },
		holds: [],
		resolveIssueState: (ref) => resolver.resolve(ref),
	});

	assert.deepEqual(held['SP-200'], {
		code: 'external_gate_open',
		blockers: [
			{ kind: 'issue', ref: { provider: null, number: 200 }, state: 'open' },
			{ kind: 'dependency', taskId: 'SP-100' },
		],
	});
});

test('holds naming unknown tasks and empty task sets are ignored', () => {
	assert.deepEqual(
		resolveHeldTasks({
			tasksById: { 'SP-300': {} },
			depsByTask: {},
			holds: [{ taskId: 'SP-999', reason: 'ghost' }],
			resolveIssueState: undefined,
		}).held,
		{},
	);
	assert.deepEqual(resolveHeldTasks({ tasksById: {}, depsByTask: {}, holds: [], resolveIssueState: undefined }).held, {});
});
