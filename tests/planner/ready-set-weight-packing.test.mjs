import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { buildPlan } from '../../src/planner/index.mjs';
import {
	partitionReadySets,
	resolveTaskWeight,
	TASK_SIZE_WEIGHTS,
} from '../../src/planner/waves.mjs';
import { validateWavesConfig } from '../../src/config/spine-config-schema.mjs';
import { minimalValidPromptMarkdown } from '../helpers/smoke-task-prompt.mjs';

const TEMPLATE = JSON.parse(
	fs.readFileSync(new URL('../../templates/spine-config.json', import.meta.url), 'utf-8'),
);

/**
 * @param {string} tasksRoot
 * @param {string} taskId
 * @param {{ size?: 'S'|'M'|'L'|'XL', reviewLevel?: number, testCommand?: string }} [options]
 */
function writeWeightedTask(
	tasksRoot,
	taskId,
	{ size = 'S', reviewLevel = 0, testCommand = 'true' } = {},
) {
	const folder = path.join(tasksRoot, `${taskId}-weight-packing`);
	fs.mkdirSync(folder, { recursive: true });
	const title = `Weight ${taskId}`;
	const prompt = minimalValidPromptMarkdown(taskId, { title })
		.replace(
			`# Task: ${taskId} — ${title}`,
			`# Task: ${taskId} — ${title}\n\n**Size:** ${size}\n\n## Review Level: ${reviewLevel}`,
		)
		.replace(
			'## Steps',
			`## Contract\n| Field | Value |\n|-------|-------|\n| testCommand | \`${testCommand}\` |\n\n## Steps`,
		);
	fs.writeFileSync(path.join(folder, 'PROMPT.md'), prompt);
	fs.writeFileSync(path.join(folder, 'STATUS.md'), `# Status: ${taskId}\n`);
}

/**
 * @param {Array<{ id: string, size?: 'S'|'M'|'L'|'XL', reviewLevel?: number, testCommand?: string }>} tasks
 * @param {{ maxTasks?: number, maxWeight?: number|null, mode?: 'warn'|'split'|'fail' }} waves
 */
async function planWeightedTasks(tasks, waves) {
	const tasksRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'spine-weight-pack-'));
	try {
		for (const task of tasks) {
			const { id, ...options } = task;
			writeWeightedTask(tasksRoot, id, options);
		}
		return await buildPlan({
			scope: tasks.map((task) => task.id),
			tasksRoot,
			projectRoot: process.cwd(),
			config: { waves },
		});
	} finally {
		fs.rmSync(tasksRoot, { recursive: true, force: true });
	}
}

test('schema accepts omitted, null, and positive integer maxWeight values', () => {
	assert.equal(validateWavesConfig({ waves: {} }), null);
	assert.equal(validateWavesConfig({ waves: { maxWeight: null } }), null);
	assert.equal(validateWavesConfig({ waves: { maxWeight: 6 } }), null);
	assert.equal(TEMPLATE.waves.maxWeight, 6);
});

test('schema rejects malformed maxWeight values with a path-specific repair hint', () => {
	for (const maxWeight of [0, -1, 1.5, '6', true, Number.NaN, Number.POSITIVE_INFINITY]) {
		const error = validateWavesConfig({ waves: { maxWeight } });
		assert.equal(error?.code, 'CONFIG_WAVES_INVALID');
		assert.match(error?.message, /^waves\.maxWeight must be a positive integer or null/);
		assert.match(error?.suggestedCommand, /waves\.maxWeight 6/);
	}
});

test('task weights use size baselines and deterministic review/verify bumps', () => {
	assert.deepEqual(TASK_SIZE_WEIGHTS, { S: 1, M: 2, L: 3, XL: 4 });
	assert.equal(resolveTaskWeight({ size: 'S' }), 1);
	assert.equal(resolveTaskWeight({ size: 'M' }), 2);
	assert.equal(resolveTaskWeight({ size: 'L' }), 3);
	assert.equal(resolveTaskWeight({ size: 'XL' }), 4);
	assert.equal(resolveTaskWeight({ size: 'L', reviewLevel: 1 }), 3);
	assert.equal(resolveTaskWeight({ size: 'L', reviewLevel: 2 }), 4);
	assert.equal(resolveTaskWeight({ size: 'L', testCommand: 'node --test tests/unit.test.mjs' }), 3);
	assert.equal(resolveTaskWeight({ size: 'L', testCommand: 'npm test' }), 4);
	assert.equal(
		resolveTaskWeight({ size: 'L', reviewLevel: 3, testCommand: 'npm run coverage:check' }),
		5,
	);
	assert.equal(resolveTaskWeight({ size: null }), 1);
});

test('template default budget splits four L tasks into two deterministic chunks', async () => {
	const plan = await planWeightedTasks(
		[
			{ id: 'WT-004', size: 'L' },
			{ id: 'WT-002', size: 'L' },
			{ id: 'WT-001', size: 'L' },
			{ id: 'WT-003', size: 'L' },
		],
		TEMPLATE.waves,
	);

	assert.deepEqual(
		plan.waves.map((wave) => wave.taskIds),
		[
			['WT-001', 'WT-002'],
			['WT-003', 'WT-004'],
		],
	);
	assert.deepEqual(
		plan.waves.map(({ sourceWaveIndex, chunkIndex, chunkCount }) => ({
			sourceWaveIndex,
			chunkIndex,
			chunkCount,
		})),
		[
			{ sourceWaveIndex: 0, chunkIndex: 0, chunkCount: 2 },
			{ sourceWaveIndex: 0, chunkIndex: 1, chunkCount: 2 },
		],
	);
});

test('omitted and null maxWeight preserve count-only splitting', async () => {
	const tasks = Array.from({ length: 5 }, (_, index) => ({
		id: `WT-10${index}`,
		size: 'L',
	}));
	const expected = [
		['WT-100', 'WT-101', 'WT-102', 'WT-103'],
		['WT-104'],
	];

	for (const maxWeight of [undefined, null]) {
		const waves = { maxTasks: 4, mode: 'split' };
		if (maxWeight !== undefined) waves.maxWeight = maxWeight;
		const plan = await planWeightedTasks(tasks, waves);
		assert.deepEqual(
			plan.waves.map((wave) => wave.taskIds),
			expected,
		);
	}
});

test('weighted next-fit is deterministic and respects both caps', () => {
	const tasksById = {
		'WT-001': { size: 'L' },
		'WT-002': { size: 'S' },
		'WT-003': { size: 'M' },
		'WT-004': { size: 'L' },
		'WT-005': { size: 'M' },
		'WT-006': { size: 'S' },
	};
	const forward = ['WT-001', 'WT-002', 'WT-003', 'WT-004', 'WT-005', 'WT-006'];
	const reversed = [...forward].reverse();
	const args = { tasksById, maxTasks: 3, maxWeight: 4, mode: 'split' };
	const first = partitionReadySets({ ...args, waves: [forward] });
	const second = partitionReadySets({ ...args, waves: [reversed] });

	assert.deepEqual(first, second);
	assert.deepEqual(first.waves, [
		['WT-001', 'WT-002'],
		['WT-003'],
		['WT-004'],
		['WT-005', 'WT-006'],
	]);
	assert.ok(first.waves.every((chunk) => chunk.length <= 3));
});

test('weighted packing still closes chunks at maxTasks before the weight cap', () => {
	const taskIds = ['WT-001', 'WT-002', 'WT-003', 'WT-004', 'WT-005'];
	const tasksById = Object.fromEntries(taskIds.map((taskId) => [taskId, { size: 'S' }]));
	const result = partitionReadySets({
		waves: [taskIds],
		tasksById,
		maxTasks: 2,
		maxWeight: 100,
		mode: 'split',
	});
	assert.deepEqual(result.waves, [
		['WT-001', 'WT-002'],
		['WT-003', 'WT-004'],
		['WT-005'],
	]);
});

test('review and heavy verify bumps flow from task packets into packing', async () => {
	const plan = await planWeightedTasks(
		[
			{ id: 'WT-001', size: 'S', reviewLevel: 2, testCommand: 'npm test' },
			{ id: 'WT-002', size: 'S', reviewLevel: 2, testCommand: 'npm test' },
		],
		{ maxTasks: 4, maxWeight: 4, mode: 'split' },
	);
	assert.deepEqual(
		plan.waves.map((wave) => wave.taskIds),
		[['WT-001'], ['WT-002']],
	);
});

test('an individually overweight task remains as a singleton chunk', () => {
	const result = partitionReadySets({
		waves: [['WT-002', 'WT-001']],
		tasksById: {
			'WT-001': { size: 'L', reviewLevel: 3, testCommand: 'npm test' },
			'WT-002': { size: 'S' },
		},
		maxTasks: 4,
		maxWeight: 3,
		mode: 'split',
	});
	assert.deepEqual(result.waves, [['WT-001'], ['WT-002']]);
});

test('fail mode reports weight cap violations', () => {
	assert.throws(
		() =>
			partitionReadySets({
				waves: [['WT-001', 'WT-002']],
				tasksById: { 'WT-001': { size: 'L' }, 'WT-002': { size: 'L' } },
				maxTasks: 4,
				maxWeight: 4,
				mode: 'fail',
			}),
		/Wave size\/weight cap exceeded[\s\S]*Wave 0: 2 tasks; weight 6/,
	);
});
