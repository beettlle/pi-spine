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
			scope: { mode: 'all', explicitTaskIds: [] },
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
