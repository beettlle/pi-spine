import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import test from 'node:test';

import { validateSpineConfig } from '../../src/config/spine-config-load.mjs';
import { validateWavesConfig } from '../../src/config/spine-config-schema.mjs';
import { formatPlanHuman } from '../../src/planner/format-plan.mjs';
import { buildPlan } from '../../src/planner/index.mjs';
import { partitionReadySets } from '../../src/planner/waves.mjs';
import { minimalValidPromptMarkdown } from '../helpers/smoke-task-prompt.mjs';

const TEMPLATE_PATH = path.join(process.cwd(), 'templates', 'spine-config.json');

function readTemplate() {
	return JSON.parse(fs.readFileSync(TEMPLATE_PATH, 'utf8'));
}

/**
 * SP-980 / #453: opt-in, default-off Review-Level-2 packer caps. Both keys
 * live in `waves.*`, validate in the config schema, and split ready-sets that
 * violate them regardless of `waves.mode`. `policy:*` chunk reasons name the
 * cap that closed each policy-caused chunk.
 */

const L2_TASKS_BY_ID = {
	'PL-A': { reviewLevel: 2 },
	'PL-B': { reviewLevel: 2 },
	'PL-C': { reviewLevel: 2 },
};

test('validateWavesConfig accepts unset, null, and valid policy caps', () => {
	assert.equal(validateWavesConfig({}), null);
	assert.equal(validateWavesConfig({ waves: null }), null);
	assert.equal(validateWavesConfig({ waves: {} }), null);
	assert.equal(validateWavesConfig({ waves: { maxReviewLevel2: null, reviewLevel2MaxPartners: null } }), null);
	assert.equal(validateWavesConfig({ waves: { maxReviewLevel2: 1, reviewLevel2MaxPartners: 0 } }), null);
	assert.equal(validateWavesConfig({ waves: { maxReviewLevel2: 3, reviewLevel2MaxPartners: 12 } }), null);
});

test('validateWavesConfig rejects malformed maxReviewLevel2 with a repair hint', () => {
	for (const maxReviewLevel2 of [0, -1, 1.5, '2', true, Number.NaN, Number.POSITIVE_INFINITY]) {
		const error = validateWavesConfig({ waves: { maxReviewLevel2 } });
		assert.equal(error?.code, 'CONFIG_WAVES_INVALID');
		assert.match(error?.message, /^waves\.maxReviewLevel2 must be a positive integer/);
		assert.match(error?.suggestedCommand, /waves\.maxReviewLevel2 1/);
	}
});

test('validateWavesConfig rejects malformed reviewLevel2MaxPartners with a repair hint', () => {
	for (const reviewLevel2MaxPartners of [-1, 1.5, '1', true, Number.NaN, Number.POSITIVE_INFINITY]) {
		const error = validateWavesConfig({ waves: { reviewLevel2MaxPartners } });
		assert.equal(error?.code, 'CONFIG_WAVES_INVALID');
		assert.match(error?.message, /^waves\.reviewLevel2MaxPartners must be a non-negative integer/);
		assert.match(error?.suggestedCommand, /waves\.reviewLevel2MaxPartners 1/);
	}
});

test('validateSpineConfig fails closed on a malformed policy cap in the config file', () => {
	const template = readTemplate();
	template.waves.maxReviewLevel2 = 0;
	const error = validateSpineConfig(template);
	assert.equal(error?.code, 'CONFIG_WAVES_INVALID');
	assert.match(error?.message, /^waves\.maxReviewLevel2/);
});

test('maxReviewLevel2 splits violating ready-sets in every waves.mode', () => {
	for (const mode of ['warn', 'split', 'fail']) {
		const result = partitionReadySets({
			waves: [['PL-A', 'PL-B', 'PL-C']],
			tasksById: L2_TASKS_BY_ID,
			maxTasks: 4,
			mode,
			maxReviewLevel2: 1,
		});
		assert.deepEqual(result.waves, [['PL-A'], ['PL-B'], ['PL-C']], `mode ${mode}`);
		assert.deepEqual(
			result.waveMetadata.map(({ sourceWaveIndex, chunkIndex, chunkCount }) => ({
				sourceWaveIndex,
				chunkIndex,
				chunkCount,
			})),
			[
				{ sourceWaveIndex: 0, chunkIndex: 0, chunkCount: 3 },
				{ sourceWaveIndex: 0, chunkIndex: 1, chunkCount: 3 },
				{ sourceWaveIndex: 0, chunkIndex: 2, chunkCount: 3 },
			],
			`mode ${mode}`,
		);
		assert.deepEqual(
			result.waveMetadata.map(({ chunkReason }) => chunkReason),
			['policy:reviewLevel2', 'policy:reviewLevel2', null],
			`mode ${mode}`,
		);
	}
});

test('maxReviewLevel2 keeps caller (critical-path) order across policy chunks', () => {
	const priorityByTask = {
		// Highest unblock-rank first: reverse lexicographic order on purpose.
		'PL-Z': { dependents: 9, chain: 9 },
		'PL-M': { dependents: 5, chain: 5 },
		'PL-A': { dependents: 1, chain: 1 },
	};
	const result = partitionReadySets({
		waves: [['PL-A', 'PL-M', 'PL-Z']],
		tasksById: { 'PL-A': { reviewLevel: 2 }, 'PL-M': { reviewLevel: 2 }, 'PL-Z': { reviewLevel: 2 } },
		maxTasks: 4,
		mode: 'warn',
		priorityByTask,
		maxReviewLevel2: 1,
	});
	assert.deepEqual(result.waves, [['PL-Z'], ['PL-M'], ['PL-A']]);
});

test('reviewLevel2MaxPartners caps non-L2 partners next to an L2 task', () => {
	const result = partitionReadySets({
		waves: [['PL-P', 'PA-a', 'PA-b', 'PA-c']],
		tasksById: { 'PL-P': { reviewLevel: 2 }, 'PA-a': {}, 'PA-b': {}, 'PA-c': {} },
		maxTasks: 4,
		mode: 'warn',
		reviewLevel2MaxPartners: 1,
	});
	assert.deepEqual(result.waves, [['PL-P', 'PA-a'], ['PA-b', 'PA-c']]);
	assert.deepEqual(
		result.waveMetadata.map(({ chunkReason }) => chunkReason),
		['policy:reviewLevel2Partners', null],
	);
});

test('a ready-set without L2 tasks is untouched by reviewLevel2MaxPartners', () => {
	const tasksById = { 'PA-a': {}, 'PA-b': {}, 'PA-c': {} };
	const result = partitionReadySets({
		waves: [Object.keys(tasksById)],
		tasksById,
		maxTasks: 4,
		mode: 'warn',
		reviewLevel2MaxPartners: 0,
	});
	assert.deepEqual(result.waves, [['PA-a', 'PA-b', 'PA-c']]);
	assert.deepEqual(result.waveMetadata.map(({ chunkReason }) => chunkReason), [null]);
});

test('both policy caps apply together and name the first breaching cap', () => {
	const result = partitionReadySets({
		waves: [['PL-P', 'PL-Q', 'PA-a', 'PA-b']],
		tasksById: { 'PL-P': { reviewLevel: 2 }, 'PL-Q': { reviewLevel: 2 }, 'PA-a': {}, 'PA-b': {} },
		maxTasks: 4,
		mode: 'warn',
		maxReviewLevel2: 1,
		reviewLevel2MaxPartners: 1,
	});
	assert.deepEqual(result.waves, [['PL-P'], ['PL-Q', 'PA-a'], ['PA-b']]);
	assert.deepEqual(
		result.waveMetadata.map(({ chunkReason }) => chunkReason),
		['policy:reviewLevel2', 'policy:reviewLevel2Partners', null],
	);
});

test('policy splits compose with count packing inside a policy group', () => {
	const result = partitionReadySets({
		waves: [['PL-P', 'PA-a', 'PA-b', 'PA-c', 'PA-d']],
		tasksById: {
			'PL-P': { reviewLevel: 2 },
			'PA-a': {},
			'PA-b': {},
			'PA-c': {},
			'PA-d': {},
		},
		maxTasks: 2,
		maxWeight: null,
		mode: 'split',
		reviewLevel2MaxPartners: 2,
	});
	// The first policy group [PL-P, PA-a, PA-b] exceeds maxTasks 2, so the
	// count packer splits it; the group boundary still records the policy cap.
	assert.deepEqual(result.waves, [['PL-P', 'PA-a'], ['PA-b'], ['PA-c', 'PA-d']]);
	assert.deepEqual(
		result.waveMetadata.map(({ chunkReason }) => chunkReason),
		['count', 'policy:reviewLevel2Partners', null],
	);
});

test('caps set but satisfied leave the ready-set on the uncapped path', () => {
	const result = partitionReadySets({
		waves: [['PL-A', 'PL-B', 'PL-C']],
		tasksById: L2_TASKS_BY_ID,
		maxTasks: 4,
		mode: 'warn',
		maxReviewLevel2: 3,
	});
	assert.deepEqual(result.waves, [['PL-A', 'PL-B', 'PL-C']]);
	assert.deepEqual(result.waveMetadata.map(({ chunkReason }) => chunkReason), [null]);
});

test('caps off (omitted or null) produce identical output', () => {
	const args = {
		waves: [['PL-A', 'PL-B', 'PL-C']],
		tasksById: L2_TASKS_BY_ID,
		maxTasks: 4,
		mode: 'warn',
	};
	assert.deepEqual(partitionReadySets({ ...args, maxReviewLevel2: null, reviewLevel2MaxPartners: null }), partitionReadySets(args));
});

test('partitionReadySets rejects malformed policy cap arguments', () => {
	assert.throws(
		() => partitionReadySets({ waves: [['a']], tasksById: {}, maxTasks: 1, mode: 'warn', maxReviewLevel2: 0 }),
		/maxReviewLevel2 must be a positive integer or null/,
	);
	assert.throws(
		() => partitionReadySets({ waves: [['a']], tasksById: {}, maxTasks: 1, mode: 'warn', reviewLevel2MaxPartners: -1 }),
		/reviewLevel2MaxPartners must be a non-negative integer or null/,
	);
});

/**
 * Fixture of independent Review-Level-2 tasks (distinct file scopes so lane
 * assignment keeps one lane per task).
 *
 * @param {{ count: number, reviewLevel?: number }} options
 */
async function createL2Fixture({ count, reviewLevel = 2 }) {
	const root = await mkdtemp(path.join(os.tmpdir(), 'spine-policy-caps-'));
	const tasksRoot = path.join(root, 'spine-tasks');
	fs.mkdirSync(tasksRoot, { recursive: true });
	fs.writeFileSync(
		path.join(tasksRoot, 'dependencies.json'),
		JSON.stringify({ version: 1, tasks: {} }, null, 2),
		'utf8',
	);

	const taskIds = Array.from({ length: count }, (_, index) => `PL-${String(index + 1).padStart(3, '0')}`);
	for (const taskId of taskIds) {
		const folder = path.join(tasksRoot, `${taskId}-policy-fixture`);
		fs.mkdirSync(folder, { recursive: true });
		const reviewLevelMarkdown = reviewLevel > 0 ? `## Review Level: ${reviewLevel}\n\n` : '';
		const body = minimalValidPromptMarkdown(taskId, {
			title: `${taskId} policy fixture`,
			fileScope: `src/policy/${taskId}.mjs`,
		}).replace('## Mission', `${reviewLevelMarkdown}## Mission`);
		fs.writeFileSync(path.join(folder, 'PROMPT.md'), body, 'utf8');
	}

	return { root, tasksRoot, taskIds };
}

test('buildPlan enforces maxReviewLevel2: three L2 tasks cap at one per wave', async () => {
	const { root, tasksRoot, taskIds } = await createL2Fixture({ count: 3 });
	try {
		const plan = buildPlan({
			scope: taskIds,
			config: {
				lanes: { maxParallel: 4, queueExcess: true },
				waves: { maxTasks: 4, mode: 'warn', maxReviewLevel2: 1 },
			},
			tasksRoot,
		});

		assert.equal(plan.waves.length, 3);
		assert.deepEqual(
			plan.waves.map((wave) => [wave.reviewLevel2Count, wave.chunkReason]),
			[
				[1, 'policy:reviewLevel2'],
				[1, 'policy:reviewLevel2'],
				[1, null],
			],
		);
		for (const wave of plan.waves) {
			assert.equal(wave.taskIds.length, 1);
			assert.ok(taskIds.includes(wave.taskIds[0]));
		}
		assert.deepEqual(
			plan.waves.map(({ sourceWaveIndex, chunkIndex, chunkCount }) => ({ sourceWaveIndex, chunkIndex, chunkCount })),
			[
				{ sourceWaveIndex: 0, chunkIndex: 0, chunkCount: 3 },
				{ sourceWaveIndex: 0, chunkIndex: 1, chunkCount: 3 },
				{ sourceWaveIndex: 0, chunkIndex: 2, chunkCount: 3 },
			],
		);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test('buildPlan with no caps deep-equals the uncapped baseline', async () => {
	const { root, tasksRoot, taskIds } = await createL2Fixture({ count: 3 });
	try {
		const shared = {
			scope: taskIds,
			config: { lanes: { maxParallel: 4, queueExcess: true }, waves: { maxTasks: 4, mode: 'warn' } },
			tasksRoot,
		};
		const baseline = buildPlan(shared);
		const withNullCaps = buildPlan({
			...shared,
			config: { ...shared.config, waves: { ...shared.config.waves, maxReviewLevel2: null, reviewLevel2MaxPartners: null } },
		});

		const stripTimestamp = ({ generatedAt: _generatedAt, ...plan }) => plan;
		assert.deepEqual(stripTimestamp(withNullCaps), stripTimestamp(baseline));
		assert.equal(baseline.waves.length, 1);
		assert.deepEqual(baseline.waves[0].taskIds, taskIds);
		assert.equal(baseline.waves[0].chunkReason, null);
		assert.equal(baseline.waves[0].reviewLevel2Count, 3);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test('human plan output prints the policy reason on policy-caused chunks', async () => {
	const { root, tasksRoot, taskIds } = await createL2Fixture({ count: 3 });
	try {
		const plan = buildPlan({
			scope: taskIds,
			config: {
				lanes: { maxParallel: 4, queueExcess: true },
				waves: { maxTasks: 4, mode: 'warn', maxReviewLevel2: 1 },
			},
			tasksRoot,
		});
		const output = formatPlanHuman(plan);
		assert.match(output, /split: policy:reviewLevel2/);
		assert.match(output, /Chunked from ready-set 0 · chunk 1 of 3/);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});
