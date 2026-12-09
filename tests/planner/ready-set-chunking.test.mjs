import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import test from 'node:test';

import { WAVE_DEFAULTS } from '../../src/config/defaults.mjs';
import { applyConfigDefaults } from '../../src/config/merge-defaults.mjs';
import { validateSpineConfig } from '../../src/config/spine-config-load.mjs';
import { validateWavesConfig } from '../../src/config/spine-config-schema.mjs';
import { buildPlan } from '../../src/planner/index.mjs';
import { minimalValidPromptMarkdown } from '../helpers/smoke-task-prompt.mjs';

const TEMPLATE_PATH = path.join(process.cwd(), 'templates', 'spine-config.json');

function readTemplate() {
	return JSON.parse(fs.readFileSync(TEMPLATE_PATH, 'utf8'));
}

test('wave defaults preserve legacy warn behavior and merge without overwriting explicit values', () => {
	assert.deepEqual(WAVE_DEFAULTS, { maxTasks: 4, maxWeight: null, mode: 'warn' });

	const config = { waves: { mode: 'split' } };
	applyConfigDefaults(config);
	assert.deepEqual(config.waves, { maxTasks: 4, maxWeight: null, mode: 'split' });

	const defaulted = applyConfigDefaults({});
	assert.deepEqual(defaulted.waves, { maxTasks: 4, maxWeight: null, mode: 'warn' });
});

test('default template opts into split with four tasks per ready-set chunk', () => {
	const template = readTemplate();
	assert.deepEqual(template.waves, { maxTasks: 4, maxWeight: 6, mode: 'split' });
	assert.equal(validateSpineConfig(template), null);
});

test('validateWavesConfig accepts omitted config and all supported modes', () => {
	assert.equal(validateWavesConfig({}), null);
	assert.equal(validateWavesConfig({ waves: null }), null);
	assert.equal(validateWavesConfig({ waves: {} }), null);
	for (const mode of ['warn', 'split', 'fail']) {
		assert.equal(validateWavesConfig({ waves: { maxTasks: 1, mode } }), null);
	}
});

test('validateWavesConfig rejects malformed sections and maxTasks with path-specific errors', () => {
	for (const waves of [[], 'split', 4, true]) {
		const error = validateWavesConfig({ waves });
		assert.equal(error?.code, 'CONFIG_WAVES_INVALID');
		assert.match(error?.message, /^waves must be an object/);
	}

	for (const maxTasks of [0, -1, 1.5, '4', true, Number.NaN, Number.POSITIVE_INFINITY]) {
		const error = validateWavesConfig({ waves: { maxTasks } });
		assert.equal(error?.code, 'CONFIG_WAVES_INVALID');
		assert.match(error?.message, /^waves\.maxTasks must be a positive integer/);
		assert.match(error?.suggestedCommand, /waves\.maxTasks 4/);
	}
});

test('validateWavesConfig rejects invalid modes and load validation fails closed', () => {
	for (const mode of ['', 'Split', 'continue', 4, true]) {
		const error = validateWavesConfig({ waves: { mode } });
		assert.equal(error?.code, 'CONFIG_WAVES_INVALID');
		assert.match(error?.message, /^waves\.mode must be one of/);
		assert.match(error?.suggestedCommand, /waves\.mode/);
	}

	const template = readTemplate();
	template.waves.maxTasks = 0;
	const error = validateSpineConfig(template);
	assert.equal(error?.code, 'CONFIG_WAVES_INVALID');
	assert.match(error?.message, /^waves\.maxTasks/);
});

/**
 * @param {{ independentCount: number, dependencies?: Record<string, string[]> }} args
 */
async function createReadySetFixture({ independentCount, dependencies = {} }) {
	const root = await mkdtemp(path.join(os.tmpdir(), 'spine-ready-set-chunking-'));
	const tasksRoot = path.join(root, 'spine-tasks');
	fs.mkdirSync(tasksRoot, { recursive: true });
	fs.writeFileSync(
		path.join(tasksRoot, 'dependencies.json'),
		JSON.stringify({ version: 1, tasks: {} }, null, 2),
		'utf8',
	);

	const dependentIds = Object.keys(dependencies);
	const taskIds = [
		...Array.from(
			{ length: independentCount },
			(_, index) => `RS-${String(index + 1).padStart(3, '0')}`,
		),
		...dependentIds,
	].sort();

	for (const taskId of taskIds) {
		const folder = path.join(tasksRoot, `${taskId}-ready-set-fixture`);
		fs.mkdirSync(folder, { recursive: true });
		const deps = dependencies[taskId] ?? [];
		const depsMarkdown =
			deps.length > 0
				? `## Dependencies\n${deps.map((dep) => `- **${dep}**`).join('\n')}`
				: '## Dependencies\n- **None**';
		const body = minimalValidPromptMarkdown(taskId, {
			title: `${taskId} ready-set fixture`,
			fileScope: `src/ready-set/${taskId}.mjs`,
		}).replace('## Dependencies\n- **None**', depsMarkdown);
		fs.writeFileSync(path.join(folder, 'PROMPT.md'), body, 'utf8');
	}

	return { root, tasksRoot, taskIds };
}

/**
 * @param {string[]} taskIds
 * @param {'warn' | 'split' | 'fail'} mode
 * @param {number} maxTasks
 */
function waveConfig(taskIds, mode, maxTasks = 4) {
	return {
		scope: taskIds,
		config: {
			lanes: { maxParallel: 4, queueExcess: true },
			waves: { maxTasks, mode },
		},
	};
}

test('split partitions 12 independent pending tasks into three ordered waves of at most four', async () => {
	const { root, tasksRoot, taskIds } = await createReadySetFixture({ independentCount: 12 });
	try {
		const plan = buildPlan({ ...waveConfig(taskIds, 'split'), tasksRoot });

		assert.equal(plan.waves.length, 3);
		assert.deepEqual(plan.waves.map((wave) => wave.taskIds), [
			taskIds.slice(0, 4),
			taskIds.slice(4, 8),
			taskIds.slice(8, 12),
		]);
		assert.ok(plan.waves.every((wave) => wave.taskIds.length <= 4));
		assert.deepEqual(
			plan.waves.map(({ index, sourceWaveIndex, chunkIndex, chunkCount }) => ({
				index,
				sourceWaveIndex,
				chunkIndex,
				chunkCount,
			})),
			[
				{ index: 0, sourceWaveIndex: 0, chunkIndex: 0, chunkCount: 3 },
				{ index: 1, sourceWaveIndex: 0, chunkIndex: 1, chunkCount: 3 },
				{ index: 2, sourceWaveIndex: 0, chunkIndex: 2, chunkCount: 3 },
			],
		);
		assert.equal(plan.waveSizeWarnings, undefined);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test('split keeps dependents after dependencies across chunk and source-wave boundaries', async () => {
	const dependencies = {
		'RS-013': ['RS-001', 'RS-005', 'RS-009'],
		'RS-014': ['RS-013'],
	};
	const { root, tasksRoot, taskIds } = await createReadySetFixture({
		independentCount: 12,
		dependencies,
	});
	try {
		const plan = buildPlan({ ...waveConfig(taskIds, 'split'), tasksRoot });
		const waveIndexByTask = new Map();
		for (const wave of plan.waves) {
			for (const taskId of wave.taskIds) waveIndexByTask.set(taskId, wave.index);
		}

		assert.deepEqual(
			plan.waves.map((wave) => wave.sourceWaveIndex),
			[0, 0, 0, 1, 2],
		);
		for (const [dependent, deps] of Object.entries(dependencies)) {
			for (const dep of deps) {
				assert.ok(
					waveIndexByTask.get(dependent) > waveIndexByTask.get(dep),
					`${dependent} must be emitted after ${dep}`,
				);
			}
		}
		assert.deepEqual(
			plan.waves.slice(3).map(({ sourceWaveIndex, chunkIndex, chunkCount }) => ({
				sourceWaveIndex,
				chunkIndex,
				chunkCount,
			})),
			[
				{ sourceWaveIndex: 1, chunkIndex: 0, chunkCount: 1 },
				{ sourceWaveIndex: 2, chunkIndex: 0, chunkCount: 1 },
			],
		);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test('warn preserves the original ready-set and existing threshold warnings', async () => {
	const { root, tasksRoot, taskIds } = await createReadySetFixture({ independentCount: 9 });
	try {
		const plan = buildPlan({ ...waveConfig(taskIds, 'warn'), tasksRoot });

		assert.equal(plan.waves.length, 1);
		assert.deepEqual(plan.waves[0].taskIds, taskIds);
		assert.equal(plan.waves[0].sourceWaveIndex, 0);
		assert.equal(plan.waves[0].chunkIndex, 0);
		assert.equal(plan.waves[0].chunkCount, 1);
		assert.match(plan.waveSizeWarnings.join('\n'), /9 tasks/);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test('fail mode fail-closes with wave index, task count, and configured cap', async () => {
	const { root, tasksRoot, taskIds } = await createReadySetFixture({ independentCount: 5 });
	try {
		assert.throws(
			() => buildPlan({ ...waveConfig(taskIds, 'fail'), tasksRoot }),
			(error) => {
				assert.match(error.message, /Wave size cap exceeded/);
				assert.match(error.message, /waves\.maxTasks: 4/);
				assert.match(error.message, /Wave 0: 5 tasks/);
				assert.match(error.message, /waves\.mode "split"/);
				return true;
			},
		);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test('split does not chunk a ready-set exactly at maxTasks', async () => {
	const { root, tasksRoot, taskIds } = await createReadySetFixture({ independentCount: 4 });
	try {
		const plan = buildPlan({ ...waveConfig(taskIds, 'split'), tasksRoot });
		assert.equal(plan.waves.length, 1);
		assert.deepEqual(plan.waves[0].taskIds, taskIds);
		assert.deepEqual(
			{
				sourceWaveIndex: plan.waves[0].sourceWaveIndex,
				chunkIndex: plan.waves[0].chunkIndex,
				chunkCount: plan.waves[0].chunkCount,
			},
			{ sourceWaveIndex: 0, chunkIndex: 0, chunkCount: 1 },
		);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});
