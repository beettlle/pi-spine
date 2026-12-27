import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import test from 'node:test';

import { validateSpineConfig } from '../../src/config/spine-config-load.mjs';
import { validateLanesMaxConcurrentByProfileConfig } from '../../src/config/spine-config-schema.mjs';
import { formatPlanHuman } from '../../src/planner/format-plan.mjs';
import { buildPlan } from '../../src/planner/index.mjs';
import { partitionReadySets } from '../../src/planner/waves.mjs';
import { minimalValidPromptMarkdown } from '../helpers/smoke-task-prompt.mjs';

const TEMPLATE_PATH = path.join(process.cwd(), 'templates', 'spine-config.json');

function readTemplate() {
	return JSON.parse(fs.readFileSync(TEMPLATE_PATH, 'utf8'));
}

/**
 * SP-993 / #453: `lanes.maxConcurrentByProfile`, the per-profile concurrency
 * cap on top of SP-980's policy-split mechanism. The map lives in `lanes.*`,
 * validates in the config schema, and splits ready-sets that violate it in
 * every `waves.mode`. `policy:profile:<name>` chunk reasons name the profile
 * cap that closed each policy-caused chunk. Default-off: with no cap
 * configured every existing plan stays byte-identical, and tasks without a
 * `**Profile:**` are never capped.
 */

const BUDGET_TASKS_BY_ID = {
	'PA-a': { profile: 'budget' },
	'PA-b': { profile: 'budget' },
	'PA-c': { profile: 'budget' },
};

// --- Config schema validation ---

test('validateLanesMaxConcurrentByProfileConfig accepts unset, null, empty, and valid maps', () => {
	assert.equal(validateLanesMaxConcurrentByProfileConfig({}), null);
	assert.equal(validateLanesMaxConcurrentByProfileConfig({ lanes: null }), null);
	assert.equal(validateLanesMaxConcurrentByProfileConfig({ lanes: {} }), null);
	assert.equal(validateLanesMaxConcurrentByProfileConfig({ lanes: { maxConcurrentByProfile: null } }), null);
	assert.equal(validateLanesMaxConcurrentByProfileConfig({ lanes: { maxConcurrentByProfile: {} } }), null);
	assert.equal(validateLanesMaxConcurrentByProfileConfig({ lanes: { maxConcurrentByProfile: { budget: 1 } } }), null);
	assert.equal(
		validateLanesMaxConcurrentByProfileConfig({
			lanes: { maxConcurrentByProfile: { budget: 2, 'worker.v2': 1, 'code-review_x': 12 } },
		}),
		null,
	);
});

test('validateLanesMaxConcurrentByProfileConfig rejects invalid profile names with a repair hint', () => {
	for (const profile of ['bad name', '', 'budget!', 'prof/ile', '🚀']) {
		const error = validateLanesMaxConcurrentByProfileConfig({
			lanes: { maxConcurrentByProfile: { [profile]: 2 } },
		});
		assert.equal(error?.code, 'CONFIG_LANES_INVALID', `profile ${JSON.stringify(profile)}`);
		assert.match(error?.message, /is not a valid profile name/, `profile ${JSON.stringify(profile)}`);
		assert.match(error?.message, /allowed characters: A-Z a-z 0-9 \. _ -/);
		assert.ok(error?.suggestedCommand, `profile ${JSON.stringify(profile)}`);
	}
});

test('validateLanesMaxConcurrentByProfileConfig rejects malformed caps with a repair hint', () => {
	for (const cap of [0, -1, 1.5, '2', true, null, Number.NaN, Number.POSITIVE_INFINITY]) {
		const error = validateLanesMaxConcurrentByProfileConfig({
			lanes: { maxConcurrentByProfile: { budget: cap } },
		});
		assert.equal(error?.code, 'CONFIG_LANES_INVALID', `cap ${String(cap)}`);
		assert.match(error?.message, /^lanes\.maxConcurrentByProfile\.budget must be a positive integer/, `cap ${String(cap)}`);
		assert.match(error?.suggestedCommand, /maxConcurrentByProfile/, `cap ${String(cap)}`);
	}
});

test('validateLanesMaxConcurrentByProfileConfig rejects non-object maps', () => {
	for (const map of [[], ['budget'], 2, 'budget', true]) {
		const error = validateLanesMaxConcurrentByProfileConfig({
			lanes: { maxConcurrentByProfile: map },
		});
		assert.equal(error?.code, 'CONFIG_LANES_INVALID', `map ${JSON.stringify(map)}`);
		assert.match(error?.message, /must be an object mapping profile names to positive integers/, `map ${JSON.stringify(map)}`);
	}
});

test('validateSpineConfig fails closed on a malformed profile cap in the config file', () => {
	const template = readTemplate();
	template.lanes = { ...template.lanes, maxConcurrentByProfile: { budget: 0 } };
	const error = validateSpineConfig(template);
	assert.equal(error?.code, 'CONFIG_LANES_INVALID');
	assert.match(error?.message, /^lanes\.maxConcurrentByProfile\.budget/);
});

// --- partitionReadySets enforcement ---

test('maxConcurrentByProfile splits violating ready-sets in every waves.mode', () => {
	for (const mode of ['warn', 'split', 'fail']) {
		const result = partitionReadySets({
			waves: [['PA-a', 'PA-b', 'PA-c']],
			tasksById: BUDGET_TASKS_BY_ID,
			maxTasks: 4,
			mode,
			maxConcurrentByProfile: { budget: 2 },
		});
		assert.deepEqual(result.waves, [['PA-a', 'PA-b'], ['PA-c']], `mode ${mode}`);
		assert.deepEqual(
			result.waveMetadata.map(({ sourceWaveIndex, chunkIndex, chunkCount }) => ({
				sourceWaveIndex,
				chunkIndex,
				chunkCount,
			})),
			[
				{ sourceWaveIndex: 0, chunkIndex: 0, chunkCount: 2 },
				{ sourceWaveIndex: 0, chunkIndex: 1, chunkCount: 2 },
			],
			`mode ${mode}`,
		);
		assert.deepEqual(
			result.waveMetadata.map(({ chunkReason }) => chunkReason),
			['policy:profile:budget', null],
			`mode ${mode}`,
		);
	}
});

test('tasks without a profile are never capped', () => {
	const unprofiled = { 'PA-a': {}, 'PA-b': {}, 'PA-c': {} };
	const result = partitionReadySets({
		waves: [Object.keys(unprofiled)],
		tasksById: unprofiled,
		maxTasks: 4,
		mode: 'warn',
		maxConcurrentByProfile: { budget: 1 },
	});
	assert.deepEqual(result.waves, [['PA-a', 'PA-b', 'PA-c']]);
	assert.deepEqual(result.waveMetadata.map(({ chunkReason }) => chunkReason), [null]);
});

test('tasks with a different profile are uncapped by a profile they do not carry', () => {
	const workers = {
		'PB-a': { profile: 'worker' },
		'PB-b': { profile: 'worker' },
		'PB-c': { profile: 'worker' },
	};
	const result = partitionReadySets({
		waves: [Object.keys(workers)],
		tasksById: workers,
		maxTasks: 4,
		mode: 'warn',
		maxConcurrentByProfile: { budget: 1 },
	});
	assert.deepEqual(result.waves, [['PB-a', 'PB-b', 'PB-c']]);
	assert.deepEqual(result.waveMetadata.map(({ chunkReason }) => chunkReason), [null]);
});

test('maxConcurrentByProfile keeps caller (critical-path) order across policy chunks', () => {
	const priorityByTask = {
		// Highest unblock-rank first: reverse lexicographic order on purpose.
		'PA-c': { dependents: 9, chain: 9 },
		'PA-b': { dependents: 5, chain: 5 },
		'PA-a': { dependents: 1, chain: 1 },
	};
	const result = partitionReadySets({
		waves: [['PA-a', 'PA-b', 'PA-c']],
		tasksById: BUDGET_TASKS_BY_ID,
		maxTasks: 4,
		mode: 'warn',
		priorityByTask,
		maxConcurrentByProfile: { budget: 1 },
	});
	assert.deepEqual(result.waves, [['PA-c'], ['PA-b'], ['PA-a']]);
	assert.deepEqual(
		result.waveMetadata.map(({ chunkReason }) => chunkReason),
		['policy:profile:budget', 'policy:profile:budget', null],
	);
});

test('per-profile caps are independent: one task of each profile shares a wave', () => {
	const tasksById = {
		'PA-a': { profile: 'budget' },
		'PB-b': { profile: 'worker' },
		'PA-c': { profile: 'budget' },
		'PB-d': { profile: 'worker' },
	};
	const result = partitionReadySets({
		waves: [['PA-a', 'PB-b', 'PA-c', 'PB-d']],
		tasksById,
		maxTasks: 4,
		mode: 'warn',
		maxConcurrentByProfile: { budget: 1, worker: 1 },
	});
	assert.deepEqual(result.waves, [['PA-a', 'PB-b'], ['PA-c', 'PB-d']]);
	assert.deepEqual(
		result.waveMetadata.map(({ chunkReason }) => chunkReason),
		['policy:profile:budget', null],
	);
});

test('profile cap combines with maxReviewLevel2 and names the first breaching cap', () => {
	const tasksById = {
		'PA-a': { profile: 'budget', reviewLevel: 2 },
		'PA-b': { profile: 'budget' },
		'PC-c': { profile: 'docs', reviewLevel: 2 },
		'PC-d': { profile: 'docs', reviewLevel: 2 },
	};
	const result = partitionReadySets({
		waves: [['PA-a', 'PA-b', 'PC-c', 'PC-d']],
		tasksById,
		maxTasks: 4,
		mode: 'split',
		maxReviewLevel2: 1,
		maxConcurrentByProfile: { budget: 1 },
	});
	// PA-a closes on the budget cap (PA-b would make two budget tasks); the
	// next run starts fresh at PA-b (unprofiled of L2), so L2 PC-c joins it and
	// that run closes on the L2 cap when PC-d would make a second L2 task.
	assert.deepEqual(result.waves, [['PA-a'], ['PA-b', 'PC-c'], ['PC-d']]);
	assert.deepEqual(
		result.waveMetadata.map(({ chunkReason }) => chunkReason),
		['policy:profile:budget', 'policy:reviewLevel2', null],
	);
});

test('cap set but satisfied leaves the ready-set on the uncapped path', () => {
	const result = partitionReadySets({
		waves: [['PA-a', 'PA-b']],
		tasksById: { 'PA-a': { profile: 'budget' }, 'PA-b': { profile: 'budget' } },
		maxTasks: 4,
		mode: 'warn',
		maxConcurrentByProfile: { budget: 2 },
	});
	assert.deepEqual(result.waves, [['PA-a', 'PA-b']]);
	assert.deepEqual(result.waveMetadata.map(({ chunkReason }) => chunkReason), [null]);
});

test('no cap configured produces identical output (omitted, null, and empty map)', () => {
	const args = {
		waves: [['PA-a', 'PA-b', 'PA-c']],
		tasksById: BUDGET_TASKS_BY_ID,
		maxTasks: 4,
		mode: 'warn',
	};
	const baseline = partitionReadySets(args);
	assert.deepEqual(partitionReadySets({ ...args, maxConcurrentByProfile: null }), baseline);
	assert.deepEqual(partitionReadySets({ ...args, maxConcurrentByProfile: {} }), baseline);
});

test('partitionReadySets rejects malformed maxConcurrentByProfile arguments', () => {
	const base = { waves: [['PA-a']], tasksById: {}, maxTasks: 1, mode: 'warn' };
	assert.throws(
		() => partitionReadySets({ ...base, maxConcurrentByProfile: 'budget' }),
		/maxConcurrentByProfile must be an object mapping profile names to positive integers or null/,
	);
	assert.throws(
		() => partitionReadySets({ ...base, maxConcurrentByProfile: ['budget'] }),
		/maxConcurrentByProfile must be an object mapping profile names to positive integers or null/,
	);
	assert.throws(
		() => partitionReadySets({ ...base, maxConcurrentByProfile: { 'bad name': 2 } }),
		/is not a valid profile name/,
	);
	assert.throws(
		() => partitionReadySets({ ...base, maxConcurrentByProfile: { budget: 0 } }),
		/must be a positive integer or null/,
	);
	assert.throws(
		() => partitionReadySets({ ...base, maxConcurrentByProfile: { budget: 1.5 } }),
		/must be a positive integer or null/,
	);
});

// --- buildPlan integration ---

/**
 * Fixture of independent profiled tasks (distinct file scopes so lane
 * assignment keeps one lane per task, and no dependencies so all three share
 * one ready-set).
 *
 * @param {{ count: number, profile?: string|null }} options
 */
async function createProfileFixture({ count, profile = 'budget' }) {
	const root = await mkdtemp(path.join(os.tmpdir(), 'spine-profile-caps-'));
	const tasksRoot = path.join(root, 'spine-tasks');
	fs.mkdirSync(tasksRoot, { recursive: true });
	fs.writeFileSync(
		path.join(tasksRoot, 'dependencies.json'),
		JSON.stringify({ version: 1, tasks: {} }, null, 2),
		'utf8',
	);

	const taskIds = Array.from({ length: count }, (_, index) => `PL-${String(index + 1).padStart(3, '0')}`);
	for (const taskId of taskIds) {
		const folder = path.join(tasksRoot, `${taskId}-profile-fixture`);
		fs.mkdirSync(folder, { recursive: true });
		const profileMarkdown = profile != null ? `**Profile:** ${profile}\n\n` : '';
		const body = minimalValidPromptMarkdown(taskId, {
			title: `${taskId} profile fixture`,
			fileScope: `src/profile/${taskId}.mjs`,
		}).replace('## Mission', `${profileMarkdown}## Mission`);
		fs.writeFileSync(path.join(folder, 'PROMPT.md'), body, 'utf8');
	}

	return { root, tasksRoot, taskIds };
}

test('buildPlan enforces maxConcurrentByProfile: three budget tasks cap at two per wave', async () => {
	const { root, tasksRoot, taskIds } = await createProfileFixture({ count: 3 });
	try {
		const plan = buildPlan({
			scope: taskIds,
			config: {
				lanes: { maxParallel: 4, queueExcess: true, maxConcurrentByProfile: { budget: 2 } },
				waves: { maxTasks: 4, mode: 'warn' },
			},
			tasksRoot,
		});

		assert.equal(plan.waves.length, 2);
		assert.deepEqual(
			plan.waves.map((wave) => [wave.taskIds.length, wave.chunkReason, wave.profileCounts]),
			[
				[2, 'policy:profile:budget', { budget: 2 }],
				[1, null, { budget: 1 }],
			],
		);
		for (const wave of plan.waves) {
			for (const taskId of wave.taskIds) {
				assert.ok(taskIds.includes(taskId));
			}
		}
		assert.deepEqual(
			plan.waves.map(({ sourceWaveIndex, chunkIndex, chunkCount }) => ({ sourceWaveIndex, chunkIndex, chunkCount })),
			[
				{ sourceWaveIndex: 0, chunkIndex: 0, chunkCount: 2 },
				{ sourceWaveIndex: 0, chunkIndex: 1, chunkCount: 2 },
			],
		);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test('buildPlan with no cap deep-equals the uncapped baseline', async () => {
	const { root, tasksRoot, taskIds } = await createProfileFixture({ count: 3 });
	try {
		const shared = {
			scope: taskIds,
			config: { lanes: { maxParallel: 4, queueExcess: true }, waves: { maxTasks: 4, mode: 'warn' } },
			tasksRoot,
		};
		const baseline = buildPlan(shared);
		const withNullCap = buildPlan({
			...shared,
			config: { ...shared.config, lanes: { ...shared.config.lanes, maxConcurrentByProfile: null } },
		});

		const stripTimestamp = ({ generatedAt: _generatedAt, ...plan }) => plan;
		assert.deepEqual(stripTimestamp(withNullCap), stripTimestamp(baseline));
		assert.equal(baseline.waves.length, 1);
		assert.deepEqual(baseline.waves[0].taskIds, taskIds);
		assert.equal(baseline.waves[0].chunkReason, null);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test('human plan output prints the profile policy reason on policy-caused chunks', async () => {
	const { root, tasksRoot, taskIds } = await createProfileFixture({ count: 3 });
	try {
		const plan = buildPlan({
			scope: taskIds,
			config: {
				lanes: { maxParallel: 4, queueExcess: true, maxConcurrentByProfile: { budget: 2 } },
				waves: { maxTasks: 4, mode: 'warn' },
			},
			tasksRoot,
		});
		const output = formatPlanHuman(plan);
		assert.match(output, /split: policy:profile:budget/);
		assert.match(output, /Chunked from ready-set 0 · chunk 1 of 2/);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});
