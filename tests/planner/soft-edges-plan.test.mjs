import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { buildPlan } from '../../src/planner/index.mjs';
import { assignLanesToWaves } from '../../src/planner/waves.mjs';
import { compareTaskPriority } from '../../src/planner/graph.mjs';
import { formatPlanHuman } from '../../src/planner/format-plan.mjs';
import { minimalValidPromptMarkdown } from '../helpers/smoke-task-prompt.mjs';

/**
 * The #470 fixture set: independent tasks (no hard deps), so every ordering
 * decision below is a pure tie-break. SP-338/SP-345 share `src/shared.mjs` so
 * they serialize into one lane; everything else has a disjoint file scope.
 *
 * @returns {Record<string, string>}
 */
function makeFixtureTasks() {
	return {
		'SP-338': 'src/shared.mjs',
		'SP-341': 'src/alpha.mjs',
		'SP-345': 'src/shared.mjs',
		'SP-348': 'src/beta.mjs',
		'SP-350': 'src/gamma.mjs',
		'SP-358': 'src/delta.mjs',
	};
}

/**
 * Write a fixture tasks root with the #470 task set and a `prefer` section.
 * Returns the tasks root (a mkdtemp directory) — caller removes it.
 *
 * @param {Record<string, string[]> | null} prefer `null` writes no prefer section at all
 * @param {Record<string, string>} [tasksById]
 * @returns {string}
 */
function makeTasksRoot(prefer, tasksById = makeFixtureTasks()) {
	const tasksRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'spine-soft-edges-plan-'));
	for (const [taskId, fileScope] of Object.entries(tasksById)) {
		const folder = path.join(tasksRoot, `${taskId}-fixture`);
		fs.mkdirSync(folder, { recursive: true });
		fs.writeFileSync(
			path.join(folder, 'PROMPT.md'),
			minimalValidPromptMarkdown(taskId, { title: `Fixture ${taskId}`, fileScope }),
		);
		fs.writeFileSync(path.join(folder, 'STATUS.md'), `# Status: ${taskId}\n`);
	}
	const dependenciesJson =
		prefer === null ? { version: 1, tasks: {} } : { version: 1, tasks: {}, prefer };
	fs.writeFileSync(path.join(tasksRoot, 'dependencies.json'), JSON.stringify(dependenciesJson));
	return tasksRoot;
}

/**
 * Plan the whole fixture set on a fresh tasks root.
 *
 * @param {Record<string, string[]> | null} prefer
 * @param {Record<string, string>} [tasksById]
 * @returns {any}
 */
function planFixture(prefer, tasksById = makeFixtureTasks()) {
	const tasksRoot = makeTasksRoot(prefer, tasksById);
	try {
		return buildPlan({
			scope: Object.keys(tasksById).join(','),
			config: { lanes: { maxParallel: 2, queueExcess: true } },
			tasksRoot,
			projectRoot: path.dirname(tasksRoot),
		});
	} finally {
		fs.rmSync(tasksRoot, { recursive: true, force: true });
	}
}

/**
 * Build a fixture plan and run `callback(plan)` while the tasks root still
 * exists. `formatPlanHuman` re-scans `plan.metadata.tasksRoot` for batch-size
 * guidance, so deleting the fixture first makes unstubbed `npm test` fail
 * with ENOENT.
 *
 * @template T
 * @param {Record<string, string[]> | null} prefer
 * @param {Record<string, string>} tasksById
 * @param {(plan: ReturnType<typeof buildPlan>) => T} callback
 * @returns {T}
 */
function withPlanFixture(prefer, tasksById, callback) {
	const tasksRoot = makeTasksRoot(prefer, tasksById);
	try {
		const plan = buildPlan({
			scope: Object.keys(tasksById).join(','),
			config: { lanes: { maxParallel: 2, queueExcess: true } },
			tasksRoot,
			projectRoot: path.dirname(tasksRoot),
		});
		return callback(plan);
	} finally {
		fs.rmSync(tasksRoot, { recursive: true, force: true });
	}
}

/**
 * Strip the two intentionally run-specific fields (`generatedAt` timestamp
 * and the temp `metadata.tasksRoot` path) so two plans can be compared.
 *
 * @param {any} plan
 */
function normalizePlan(plan) {
	const { generatedAt: _generatedAt, ...rest } = plan;
	const { tasksRoot: _tasksRoot, ...metadata } = rest.metadata ?? {};
	return { ...rest, metadata };
}

/** @param {any} wave */
function serialLanes(wave) {
	return (wave.ticks ?? []).flatMap((tick) => tick.lanes).filter((lane) => lane.length > 1);
}

test('#470 case 1: SP-358 is ordered after SP-341/348/350 in the ready-set', () => {
	const plan = planFixture({ 'SP-358': ['SP-341', 'SP-348', 'SP-350'] });

	// One independent ready-set: everything fits in a single wave.
	assert.equal(plan.waves.length, 1);
	const order = plan.waves[0].taskIds;
	const positionOf = (taskId) => order.indexOf(taskId);
	for (const predecessor of ['SP-341', 'SP-348', 'SP-350']) {
		assert.ok(
			positionOf(predecessor) < positionOf('SP-358'),
			`expected ${predecessor} before SP-358, got ${order.join(', ')}`,
		);
	}
	// The rank tie-break is the only reason SP-358 (rank 1) stays behind the
	// rank-0 predecessors — it also sorts last under compareTaskIds.
	assert.equal(positionOf('SP-358'), order.length - 1);
	assert.deepEqual(plan.softEdges.unhonored, []);
	assert.deepEqual(
		plan.softEdges.honored.map(({ after, before }) => `${after}->${before}`),
		['SP-358->SP-341', 'SP-358->SP-348', 'SP-358->SP-350'],
	);
});

test('#470 case 2: SP-345 runs after SP-338 in one serial lane', () => {
	const plan = planFixture({
		'SP-358': ['SP-341', 'SP-348', 'SP-350'],
		'SP-345': ['SP-338'],
	});

	// The soft edge also demotes SP-345 behind the rank-0 ready-set members:
	// without it the tie-break order would be lexicographic
	// (338, 341, 345, 348, 350, 358).
	assert.deepEqual(plan.waves[0].taskIds, [
		'SP-338',
		'SP-341',
		'SP-348',
		'SP-350',
		'SP-345',
		'SP-358',
	]);

	const shared = serialLanes(plan.waves[0]).find((lane) => lane.includes('SP-345'));
	assert.ok(shared, 'expected SP-338/SP-345 to share a serialized lane');
	assert.deepEqual(shared, ['SP-338', 'SP-345']);
	assert.deepEqual(plan.softEdges.unhonored, []);
});

test('soft cycle is reported as unhonored without throwing', () => {
	// Disjoint scopes so the surviving edges can only be violated by the drop
	// itself, never by lane placement. 501 -> 502 -> 503 -> 501: the
	// (SP-503, SP-501) edge sorts last in the cycle and is the one dropped;
	// planning must not throw on it.
	const plan = planFixture(
		{
			'SP-501': ['SP-502'],
			'SP-502': ['SP-503'],
			'SP-503': ['SP-501'],
			},
		{ 'SP-501': 'src/x1.mjs', 'SP-502': 'src/x2.mjs', 'SP-503': 'src/x3.mjs' },
	);

	assert.deepEqual(plan.softEdges.honored, [
		{ after: 'SP-501', before: 'SP-502' },
		{ after: 'SP-502', before: 'SP-503' },
	]);
	assert.deepEqual(plan.softEdges.unhonored, [
		{ after: 'SP-503', before: 'SP-501', reason: 'cycle' },
	]);
});

test('no prefer section keeps the plan byte-identical and omits softEdges', () => {
	const withoutPrefer = planFixture(null);
	const withEmptyPrefer = planFixture({});

	// `generatedAt` and the temp `tasksRoot` are the only run-specific fields.
	assert.deepEqual(normalizePlan(withEmptyPrefer), normalizePlan(withoutPrefer));
	assert.ok(!('softEdges' in withoutPrefer));
	assert.ok(!('softEdges' in withEmptyPrefer));

	// Baseline ordering is the plain priority/lexicographic tie-break.
	assert.deepEqual(withoutPrefer.waves[0].taskIds, [
		'SP-338',
		'SP-341',
		'SP-345',
		'SP-348',
		'SP-350',
		'SP-358',
	]);
	// …and the shared-scope pair still serializes, in baseline order.
	const shared = serialLanes(withoutPrefer.waves[0]).find((lane) => lane.includes('SP-338'));
	assert.deepEqual(shared, ['SP-338', 'SP-345']);
});

test('formatPlanHuman prints the unhonored section with reasons', () => {
	withPlanFixture(
		{
			'SP-501': ['SP-502'],
			'SP-502': ['SP-503'],
			'SP-503': ['SP-501'],
		},
		{ 'SP-501': 'src/x1.mjs', 'SP-502': 'src/x2.mjs', 'SP-503': 'src/x3.mjs' },
		(plan) => {
			const output = formatPlanHuman(plan);

			assert.match(output, /Unhonored soft edges:/);
			assert.match(output, /SP-503 prefers to land after SP-501 \(cycle\)/);
		},
	);
});

test('formatPlanHuman omits the section when no soft edge is unhonored', () => {
	withPlanFixture({ 'SP-345': ['SP-338'] }, makeFixtureTasks(), (plan) => {
		const output = formatPlanHuman(plan);

		assert.doesNotMatch(output, /Unhonored soft edges/);
		// Legacy plans without the key behave the same way.
		const legacyOutput = formatPlanHuman({ ...plan, softEdges: undefined });
		assert.doesNotMatch(legacyOutput, /Unhonored soft edges/);
	});
});

test('compareTaskPriority: soft rank breaks ties ahead of the task-ID tiebreak', () => {
	const priority = {};
	const compare = compareTaskPriority(priority, { 'SP-990': 0, 'SP-001': 1 });

	// Lexicographically SP-001 < SP-990, but SP-990 is the preferred
	// predecessor (rank 0) so it must sort first.
	assert.ok(compare('SP-990', 'SP-001') < 0);
	assert.ok(compare('SP-001', 'SP-990') > 0);
	// Equal ranks fall through to compareTaskIds.
	const tie = compareTaskPriority(priority, { 'SP-001': 0, 'SP-990': 0 });
	assert.ok(tie('SP-001', 'SP-990') < 0);
	// Omitting the rank map keeps the original ordering.
	const plain = compareTaskPriority(priority);
	assert.ok(plain('SP-001', 'SP-990') < 0);
});

test('assignLanesToWaves: preferred predecessor runs first even when priority placed the follower earlier', () => {
	const tasksById = {
		// Follower first in the wave (higher critical-path priority), but it
		// prefers to land after SP-200 (rank 0 vs rank 1).
		'SP-100': { fileScope: ['src/overlap.mjs'] },
		'SP-200': { fileScope: ['src/overlap.mjs'] },
	};
	const waves = [['SP-100', 'SP-200']];
	const softRankByTask = { 'SP-200': 0, 'SP-100': 1 };

	const [planned] = assignLanesToWaves({ waves, tasksById, maxParallel: 1, softRankByTask });

	assert.deepEqual(planned.ticks[0].lanes[0], ['SP-200', 'SP-100']);
	// Lane assignments keep pointing at the same lane — only the run order
	// inside the lane changed.
	assert.deepEqual(planned.laneAssignments, {
		'SP-100': { virtualLane: 0, tick: 0, laneInTick: 0 },
		'SP-200': { virtualLane: 0, tick: 0, laneInTick: 0 },
	});

	// Without the rank map the greedy placement order is unchanged.
	const [baseline] = assignLanesToWaves({ waves, tasksById, maxParallel: 1 });
	assert.deepEqual(baseline.ticks[0].lanes[0], ['SP-100', 'SP-200']);
});
