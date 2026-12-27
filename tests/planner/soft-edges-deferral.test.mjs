import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { buildPlan } from '../../src/planner/index.mjs';
import {
	deferSoftEdgeTasks,
	normalizeSoftEdges,
	reportSoftEdges,
} from '../../src/planner/soft-edges.mjs';
import { validateWavesConfig } from '../../src/config/spine-config-schema.mjs';
import { minimalValidPromptMarkdown } from '../helpers/smoke-task-prompt.mjs';

/**
 * SP-983 / #470: soft-edge wave deferral (`deferSoftEdgeTasks`) and the
 * `waves.honorSoftEdges` config (`tiebreak` | `strict` | `off`).
 *
 * The invariant under test everywhere: every hard dependency lands in a
 * strictly earlier wave than its dependent, in every mode.
 */

// --- helpers -------------------------------------------------------------

/**
 * A wave shaped like `buildPlan` output (`assignLanesToWaves`): `taskIds`
 * plus per-tick lanes. Extra buildPlan fields are irrelevant here.
 *
 * @param {number} index
 * @param {string[][]} lanes Lane groups for tick 0.
 * @returns {any}
 */
function makeWave(index, lanes) {
	return {
		index,
		taskIds: lanes.flat(),
		virtualLaneCount: lanes.length,
		ticks: [{ index: 0, lanes }],
	};
}

/**
 * Assert the hard-order invariant over a wave layout: every hard dependency
 * sits in a strictly earlier wave than its dependent.
 *
 * @param {Array<string[]>} waves
 * @param {Record<string, string[]>} depsByTask
 * @param {string} label
 */
function assertHardOrderInvariant(waves, depsByTask, label) {
	/** @type {Map<string, number>} */
	const waveOf = new Map();
	for (let index = 0; index < waves.length; index++) {
		for (const taskId of waves[index]) {
			if (!waveOf.has(taskId)) waveOf.set(taskId, index);
		}
	}
	for (const [taskId, deps] of Object.entries(depsByTask)) {
		for (const dep of deps) {
			const depWave = waveOf.get(dep);
			const taskWave = waveOf.get(taskId);
			assert.ok(
				depWave !== undefined && taskWave !== undefined && depWave < taskWave,
				`${label}: expected ${dep} (wave ${depWave}) strictly before ${taskId} (wave ${taskWave})`,
			);
		}
	}
}

/**
 * Same assertion over a `buildPlan` output (emitted waves carry `taskIds`).
 *
 * @param {any} plan
 * @param {Record<string, string[]>} hardDeps
 * @param {string} label
 */
function assertPlanHardOrderInvariant(plan, hardDeps, label) {
	/** @type {Record<string, string[]>} */
	const depsByTask = {};
	for (const [taskId, deps] of Object.entries(hardDeps)) {
		assert.ok(
			plan.tasks[taskId],
			`${label}: expected ${taskId} in the planned task set`,
		);
		depsByTask[taskId] = deps.filter((dep) => Boolean(plan.tasks[dep]));
	}
	assertHardOrderInvariant(
		plan.waves.map((/** @type {any} */ wave) => wave.taskIds),
		depsByTask,
		label,
	);
}

/**
 * Write a fixture tasks root with per-task file scopes, optional hard
 * dependencies and a `prefer` section. Returns the tasks root (mkdtemp) —
 * caller removes it.
 *
 * @param {Record<string, string>} tasksById taskId → file scope
 * @param {Record<string, string[]>} tasks hard dependencies (dependencies.json `tasks`)
 * @param {Record<string, string[]> | null} prefer `null` writes no prefer section at all
 * @returns {string}
 */
function makeTasksRoot(tasksById, tasks = {}, prefer = null) {
	const tasksRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'spine-soft-deferral-'));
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
		prefer === null ? { version: 1, tasks } : { version: 1, tasks, prefer };
	fs.writeFileSync(path.join(tasksRoot, 'dependencies.json'), JSON.stringify(dependenciesJson));
	return tasksRoot;
}

/**
 * Plan a fixture task set with `waves.honorSoftEdges` (or default when null).
 *
 * @param {Record<string, string>} tasksById
 * @param {Record<string, string[]>} tasks
 * @param {Record<string, string[]> | null} prefer
 * @param {'tiebreak' | 'strict' | 'off' | null} honorSoftEdges
 * @returns {any}
 */
function planFixture(tasksById, tasks, prefer, honorSoftEdges) {
	const tasksRoot = makeTasksRoot(tasksById, tasks, prefer);
	try {
		return buildPlan({
			scope: Object.keys(tasksById).join(','),
			config: {
				lanes: { maxParallel: 2, queueExcess: true },
				...(honorSoftEdges !== null ? { waves: { honorSoftEdges } } : {}),
			},
			tasksRoot,
			projectRoot: path.dirname(tasksRoot),
		});
	} finally {
		fs.rmSync(tasksRoot, { recursive: true, force: true });
	}
}

/**
 * Strip the two intentionally run-specific fields so two plans compare.
 *
 * @param {any} plan
 */
function normalizePlan(plan) {
	const { generatedAt: _generatedAt, ...rest } = plan;
	const { tasksRoot: _tasksRoot, ...metadata } = rest.metadata ?? {};
	return { ...rest, metadata };
}

/** Position of a task in a plan's emitted waves (first occurrence). */
function waveIndexByTask(plan, taskId) {
	let index = 0;
	for (const wave of plan.waves) {
		if (wave.taskIds.includes(taskId)) return index;
		index += 1;
	}
	return -1;
}

// --- config: waves.honorSoftEdges ----------------------------------------

test('config: waves.honorSoftEdges accepts omitted, null, and every mode', () => {
	assert.equal(validateWavesConfig({}), null);
	assert.equal(validateWavesConfig({ waves: null }), null);
	assert.equal(validateWavesConfig({ waves: {} }), null);
	assert.equal(validateWavesConfig({ waves: { honorSoftEdges: null } }), null);
	for (const mode of ['tiebreak', 'strict', 'off']) {
		assert.equal(validateWavesConfig({ waves: { honorSoftEdges: mode } }), null);
	}
});

test('config: waves.honorSoftEdges rejects unknown values with a repair hint', () => {
	for (const bad of ['always', 'TIEBREAK', true, 1]) {
		const error = validateWavesConfig({ waves: { honorSoftEdges: bad } });
		assert.ok(error, `expected rejection for ${JSON.stringify(bad)}`);
		assert.equal(error.code, 'CONFIG_WAVES_INVALID');
		assert.match(error.message, /waves\.honorSoftEdges must be one of/);
		assert.match(error.suggestedCommand, /spine settings set waves\.honorSoftEdges/);
	}
});

// --- deferSoftEdgeTasks: tiebreak ----------------------------------------

test('tiebreak: defers a same-wave pair for free when the next wave exists', () => {
	const waves = [
		['SP-700', 'SP-701'],
		['SP-750'],
	];
	const { waves: deferredWaves, deferred, blocked } = deferSoftEdgeTasks({
		waves,
		depsByTask: { 'SP-750': ['SP-700'] },
		edges: [{ after: 'SP-701', before: 'SP-700' }],
		mode: 'tiebreak',
	});

	// Wave count unchanged; SP-701 moved behind SP-700.
	assert.deepEqual(deferredWaves, [['SP-700'], ['SP-701', 'SP-750']]);
	assert.deepEqual(deferred, [{ after: 'SP-701', before: 'SP-700' }]);
	assert.deepEqual(blocked, []);
	assertHardOrderInvariant(deferredWaves, { 'SP-750': ['SP-700'] }, 'tiebreak free');
});

test('tiebreak: blocked when the next wave hosts a dependent of after', () => {
	const depsByTask = { 'SP-850': ['SP-801'] };
	const { waves: deferredWaves, deferred, blocked } = deferSoftEdgeTasks({
		waves: [
			['SP-800', 'SP-801'],
			['SP-850'],
		],
		depsByTask,
		edges: [{ after: 'SP-801', before: 'SP-800' }],
		mode: 'tiebreak',
	});

	// Moving SP-801 would strand SP-850's dependency in the same wave.
	assert.deepEqual(deferredWaves, [
		['SP-800', 'SP-801'],
		['SP-850'],
	]);
	assert.deepEqual(deferred, []);
	assert.deepEqual(blocked, [{ after: 'SP-801', before: 'SP-800' }]);
	assertHardOrderInvariant(deferredWaves, depsByTask, 'tiebreak blocked');
});

test('tiebreak: blocked when no next wave exists', () => {
	const { waves: deferredWaves, deferred, blocked } = deferSoftEdgeTasks({
		waves: [['SP-700', 'SP-701']],
		depsByTask: {},
		edges: [{ after: 'SP-701', before: 'SP-700' }],
		mode: 'tiebreak',
	});

	assert.deepEqual(deferredWaves, [['SP-700', 'SP-701']]);
	assert.deepEqual(deferred, []);
	assert.deepEqual(blocked, [{ after: 'SP-701', before: 'SP-700' }]);
});

test('tiebreak: deferral is deterministic under reversed edge input order', () => {
	const waves = [
		['A', 'B', 'C'],
		['D', 'E'],
		['F'],
	];
	const depsByTask = { D: ['A'], E: ['B'], F: ['D', 'E'] };
	const edges = [
		{ after: 'C', before: 'A' },
		{ after: 'E', before: 'D' },
	];
	const first = deferSoftEdgeTasks({ waves, depsByTask, edges, mode: 'tiebreak' });
	const reversed = deferSoftEdgeTasks({
		waves,
		depsByTask,
		edges: [...edges].reverse(),
		mode: 'tiebreak',
	});

	assert.deepEqual(reversed, first);
	// C defers to the next wave (no dependents there); E is blocked by F.
	assert.deepEqual(first.waves, [
		['A', 'B'],
		['C', 'D', 'E'],
		['F'],
	]);
	assert.deepEqual(first.deferred, [{ after: 'C', before: 'A' }]);
	assert.deepEqual(first.blocked, [{ after: 'E', before: 'D' }]);
});

test('tiebreak: never mutates the input waves', () => {
	const waves = [
		['SP-700', 'SP-701'],
		['SP-750'],
	];
	const snapshot = JSON.parse(JSON.stringify(waves));
	deferSoftEdgeTasks({
		waves,
		depsByTask: {},
		edges: [{ after: 'SP-701', before: 'SP-700' }],
		mode: 'tiebreak',
	});
	assert.deepEqual(waves, snapshot);
});

// --- deferSoftEdgeTasks: strict ------------------------------------------

test('strict: always defers and shifts the transitive dependent (may add waves)', () => {
	const depsByTask = { D: ['A'], E: ['B'], F: ['D', 'E'] };
	const { waves: strictWaves, deferred, blocked } = deferSoftEdgeTasks({
		waves: [
			['A', 'B', 'C'],
			['D', 'E'],
			['F'],
		],
		depsByTask,
		edges: [
			{ after: 'C', before: 'A' },
			{ after: 'E', before: 'D' },
		],
		mode: 'strict',
	});

	// Layering: A,B → 0; C (after A) and D (after A hard) → 1;
	// E (after D, after B) → 2; F (after D, E) → 3. Wave count grows 3 → 4.
	assert.deepEqual(strictWaves, [['A', 'B'], ['C', 'D'], ['E'], ['F']]);
	assert.deepEqual(deferred, [
		{ after: 'C', before: 'A' },
		{ after: 'E', before: 'D' },
	]);
	assert.deepEqual(blocked, []);
	assertHardOrderInvariant(strictWaves, depsByTask, 'strict');
});

test('strict: equals tiebreak when the deferral is already free', () => {
	const args = {
		waves: [
			['SP-700', 'SP-701'],
			['SP-750'],
		],
		depsByTask: { 'SP-750': ['SP-700'] },
		edges: [{ after: 'SP-701', before: 'SP-700' }],
	};
	const strict = deferSoftEdgeTasks({ ...args, mode: 'strict' });
	const tiebreak = deferSoftEdgeTasks({ ...args, mode: 'tiebreak' });
	assert.deepEqual(strict.waves, tiebreak.waves);
	assert.deepEqual(strict.deferred, tiebreak.deferred);
});

test('strict: leaves hard-only layouts untouched (edges in different waves)', () => {
	const waves = [['A'], ['B']];
	const { waves: strictWaves, deferred, blocked } = deferSoftEdgeTasks({
		waves,
		depsByTask: { B: ['A'] },
		edges: [{ after: 'B', before: 'A' }],
		mode: 'strict',
	});

	// The pair is already wave-separated; no constraint, no change.
	assert.deepEqual(strictWaves, waves);
	assert.deepEqual(deferred, []);
	assert.deepEqual(blocked, []);
});

test('deferSoftEdgeTasks: off passes the layout through untouched', () => {
	const waves = [
		['SP-700', 'SP-701'],
		['SP-750'],
	];
	const snapshot = JSON.parse(JSON.stringify(waves));
	const { waves: offWaves, deferred, blocked } = deferSoftEdgeTasks({
		waves,
		depsByTask: {},
		edges: [{ after: 'SP-701', before: 'SP-700' }],
		mode: 'off',
	});

	assert.deepEqual(offWaves, snapshot);
	assert.deepEqual(deferred, []);
	assert.deepEqual(blocked, []);
});

test('deferSoftEdgeTasks: throws on an unknown mode', () => {
	assert.throws(
		() =>
			deferSoftEdgeTasks({ waves: [['A']], depsByTask: {}, edges: [], mode: 'always' }),
		/waves\.honorSoftEdges must be one of/,
	);
});

// --- reporting: would_add_wave -------------------------------------------

test('report: a blocked tiebreak edge that is still violated reports would_add_wave', () => {
	const edges = [{ after: 'A', before: 'B' }];
	const waves = [makeWave(0, [['A'], ['B']])];

	const baseline = reportSoftEdges({ edges, dropped: [], waves });
	assert.deepEqual(baseline.unhonored, [{ after: 'A', before: 'B', reason: 'lane_order' }]);

	const blocked = reportSoftEdges({
		edges,
		dropped: [],
		waves,
		blocked: [{ after: 'A', before: 'B' }],
	});
	assert.deepEqual(blocked.unhonored, [{ after: 'A', before: 'B', reason: 'would_add_wave' }]);
	assert.deepEqual(blocked.honored, []);
});

test('report: a blocked tiebreak edge observed honored still counts as honored', () => {
	const edges = [{ after: 'A', before: 'B' }];
	const waves = [makeWave(0, [['B'], ['A']])];
	const report = reportSoftEdges({
		edges,
		dropped: [],
		waves,
		blocked: [{ after: 'A', before: 'B' }],
	});

	assert.deepEqual(report.honored, [{ after: 'A', before: 'B' }]);
	assert.deepEqual(report.unhonored, []);
});

test('report: a deferred edge (after in a later wave) counts as honored', () => {
	const report = reportSoftEdges({
		edges: [{ after: 'A', before: 'B' }],
		dropped: [],
		waves: [makeWave(0, [['B']]), makeWave(1, [['A']])],
	});

	assert.deepEqual(report.honored, [{ after: 'A', before: 'B' }]);
	assert.deepEqual(report.unhonored, []);
});

// --- buildPlan integration ------------------------------------------------

// Fixture A ("free"): SP-701 prefers to land after SP-700; SP-750 hard-depends
// on SP-700, so the topo layout is w0=[SP-700, SP-701], w1=[SP-750] and the
// deferral is free — SP-701 moves without adding a wave.
const FREE_TASKS = {
	'SP-700': 'src/seven-hundred.mjs',
	'SP-701': 'src/seven-one.mjs',
	'SP-750': 'src/seven-fifty.mjs',
};
const FREE_HARD_DEPS = { 'SP-750': ['SP-700'] };
const FREE_PREFER = { 'SP-701': ['SP-700'] };

// Fixture B ("blocked"): SP-801 prefers to land after SP-800; SP-850
// hard-depends on SP-801 and sits in the next wave, so `tiebreak` cannot
// defer without stranding the dependency — SP-801 stays with SP-800. SP-801
// also has higher critical-path priority, so it packs ahead of SP-800 within
// the wave and the refused edge surfaces as `would_add_wave`.
const BLOCKED_TASKS = {
	'SP-800': 'src/eight-hundred.mjs',
	'SP-801': 'src/eight-one.mjs',
	'SP-850': 'src/eight-fifty.mjs',
};
const BLOCKED_HARD_DEPS = { 'SP-850': ['SP-801'] };
const BLOCKED_PREFER = { 'SP-801': ['SP-800'] };

test('buildPlan: default mode defers a free pair without adding a wave', () => {
	const planned = planFixture(FREE_TASKS, FREE_HARD_DEPS, FREE_PREFER, null);
	const unplanned = planFixture(FREE_TASKS, FREE_HARD_DEPS, null, null);

	// The default (`tiebreak`, config key omitted) never adds waves.
	assert.equal(planned.waves.length, unplanned.waves.length);
	assert.equal(planned.waves.length, 2);
	// SP-701 landed behind SP-700 across the wave boundary.
	const waveOf = (taskId) => waveIndexByTask(planned, taskId);
	assert.equal(waveOf('SP-700'), 0);
	assert.equal(waveOf('SP-701'), 1);
	// Deferral satisfies the edge.
	assert.deepEqual(planned.softEdges.unhonored, []);
	assert.deepEqual(planned.softEdges.honored, [{ after: 'SP-701', before: 'SP-700' }]);
	assertPlanHardOrderInvariant(planned, FREE_HARD_DEPS, 'free deferral');
});

test('buildPlan: blocked deferral keeps the wave layout and reports would_add_wave', () => {
	const planned = planFixture(BLOCKED_TASKS, BLOCKED_HARD_DEPS, BLOCKED_PREFER, 'tiebreak');

	// No wave added: SP-801 stays in the first wave with SP-800, SP-850 holds
	// the second wave.
	assert.equal(planned.waves.length, 2);
	const waveOf = (taskId) => waveIndexByTask(planned, taskId);
	assert.equal(waveOf('SP-800'), 0);
	assert.equal(waveOf('SP-801'), 0);
	assert.equal(waveOf('SP-850'), 1);
	// The refused edge is unhonored with the deferral-specific reason.
	assert.deepEqual(planned.softEdges.unhonored, [
		{ after: 'SP-801', before: 'SP-800', reason: 'would_add_wave' },
	]);
	assert.deepEqual(planned.softEdges.honored, []);
	assertPlanHardOrderInvariant(planned, BLOCKED_HARD_DEPS, 'blocked deferral');
});

test('buildPlan: strict adds a wave and shifts the dependent behind it', () => {
	const planned = planFixture(BLOCKED_TASKS, BLOCKED_HARD_DEPS, BLOCKED_PREFER, 'strict');

	// The wave count grows 2 → 3: SP-801 moves behind SP-800 and SP-850
	// (SP-801's hard dependent) shifts to a later wave.
	assert.equal(planned.waves.length, 3);
	const waveOf = (taskId) => waveIndexByTask(planned, taskId);
	assert.equal(waveOf('SP-800'), 0);
	assert.equal(waveOf('SP-801'), 1);
	assert.equal(waveOf('SP-850'), 2);
	assert.deepEqual(planned.softEdges.unhonored, []);
	assert.deepEqual(planned.softEdges.honored, [{ after: 'SP-801', before: 'SP-800' }]);
	assertPlanHardOrderInvariant(planned, BLOCKED_HARD_DEPS, 'strict');
});

test('buildPlan: strict keeps the layout when the deferral is already free', () => {
	const tiebreak = planFixture(FREE_TASKS, FREE_HARD_DEPS, FREE_PREFER, 'tiebreak');
	const strict = planFixture(FREE_TASKS, FREE_HARD_DEPS, FREE_PREFER, 'strict');

	assert.equal(normalizePlan(strict).waves.length, normalizePlan(tiebreak).waves.length);
	const waveOf = (taskId) => waveIndexByTask(strict, taskId);
	assert.ok(waveOf('SP-700') < waveOf('SP-701'));
	assert.deepEqual(strict.softEdges.unhonored, []);
});

test('buildPlan: off equals the no-prefer plan (prefer ignored entirely)', () => {
	const off = planFixture(BLOCKED_TASKS, BLOCKED_HARD_DEPS, BLOCKED_PREFER, 'off');
	const withoutPrefer = planFixture(BLOCKED_TASKS, BLOCKED_HARD_DEPS, null, null);

	assert.deepEqual(normalizePlan(off), normalizePlan(withoutPrefer));
	assert.ok(!('softEdges' in off), 'off must omit the softEdges report key');
});

// --- normalizeSoftEdges still feeds the deferral pipeline ------------------

test('normalizeSoftEdges drops edges contradicting hard deps before deferral', () => {
	const { edges, dropped } = normalizeSoftEdges({
		prefer: {
			'SP-701': ['SP-700'],
			// Duplicates the hard path SP-750 → SP-700.
			'SP-750': ['SP-700'],
			// Contradicts it (prefers SP-700 after SP-750).
			'SP-700': ['SP-750'],
		},
		selectedTaskIds: ['SP-700', 'SP-701', 'SP-750'],
		depsByTask: { 'SP-750': ['SP-700'] },
	});

	// Only the unrelated edge survives into the deferral pipeline.
	assert.deepEqual(edges, [{ after: 'SP-701', before: 'SP-700' }]);
	assert.deepEqual(dropped, [
		{ after: 'SP-700', before: 'SP-750', reason: 'hard_edge_conflict' },
		{ after: 'SP-750', before: 'SP-700', reason: 'hard_edge_conflict' },
	]);
});
