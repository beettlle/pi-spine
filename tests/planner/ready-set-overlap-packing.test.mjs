import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { assignLanesToWaves, partitionReadySets, resolveTaskWeight } from '../../src/planner/waves.mjs';
import { buildOverlapComponents } from '../../src/planner/overlap-components.mjs';
import { fileScopesOverlap } from '../../src/planner/file-scope.mjs';
import { buildPlan } from '../../src/planner/index.mjs';
import { minimalValidPromptMarkdown } from '../helpers/smoke-task-prompt.mjs';

/**
 * #436-shaped ready-set: overlapping App/**, Features/**, and a transitive
 * Core/Playback ↔ Core/State component (via a bridging task) plus disjoint
 * singles, an S/M mix, and Review Level 2 bumps. 19 independent tasks.
 *
 * @returns {Record<string, { fileScope: string[], size?: string, reviewLevel?: number }>}
 */
function makeOverlapTasksById() {
	return {
		// App/** component: M+RL2 head keeps two S followers busy — weight 5 > laneCap 3 → cut.
		'OV-001': { fileScope: ['src/App/shell.mjs'], size: 'M', reviewLevel: 2 },
		'OV-002': { fileScope: ['src/App/nav.mjs', 'src/App/shell.mjs'] },
		'OV-003': { fileScope: ['src/App/nav.mjs'] },
		// Features/** component: four S tasks — weight 4 > 3 → cut 3+1.
		'OV-004': { fileScope: ['src/Features/list.mjs'] },
		'OV-005': { fileScope: ['src/Features/list.mjs', 'src/Features/detail.mjs'] },
		'OV-006': { fileScope: ['src/Features/detail.mjs'] },
		'OV-007': { fileScope: ['src/Features/detail.mjs'] },
		// Core/Playback ↔ Core/State transitive component: weight 3 ≤ laneCap → one whole segment.
		'OV-008': { fileScope: ['src/Core/Playback/engine.mjs'] },
		'OV-009': { fileScope: ['src/Core/Playback/engine.mjs', 'src/Core/State/store.mjs'] },
		'OV-010': { fileScope: ['src/Core/State/store.mjs'] },
		// Disjoint singles: S/M mix with one Review Level 2 bump.
		'OV-011': { fileScope: ['src/utils/log.mjs'] },
		'OV-012': { fileScope: ['src/utils/cli.mjs'] },
		'OV-013': { fileScope: ['src/utils/config.mjs'], size: 'M' },
		'OV-014': { fileScope: ['src/utils/format.mjs'] },
		'OV-015': { fileScope: ['src/utils/paths.mjs'] },
		'OV-016': { fileScope: ['src/utils/units.mjs'], reviewLevel: 2 },
		'OV-017': { fileScope: ['src/docs/README.mjs'] },
		'OV-018': { fileScope: ['src/docs/guide.mjs'] },
		'OV-019': { fileScope: ['src/docs/api.mjs'], size: 'M' },
	};
}

/**
 * Deterministic Fisher–Yates shuffle (mulberry32) so the determinism assertion
 * never depends on Math.random.
 *
 * @param {string[]} items
 * @param {number} seed
 * @returns {string[]}
 */
function seededShuffle(items, seed) {
	let state = seed;
	const random = () => {
		state |= 0;
		state = (state + 0x6d2b79f5) | 0;
		let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
		mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
		return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
	};
	const copy = [...items];
	for (let i = copy.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[copy[i], copy[j]] = [copy[j], copy[i]];
	}
	return copy;
}

/**
 * @param {Record<string, { fileScope: string[] }>} tasksById
 * @param {string[]} laneTaskIds
 * @returns {string[]}
 */
function laneFileScopes(tasksById, laneTaskIds) {
	return laneTaskIds.flatMap((taskId) => tasksById[taskId].fileScope ?? []);
}

/**
 * A lane is exempt from the lane-balance rule when it is a single segment of
 * one overlap component: all its tasks live in one component, form a
 * consecutive run of that component's task order, and weigh at most `laneCap`.
 *
 * @param {string[]} laneTaskIds
 * @param {Record<string, { fileScope?: string[], size?: string|null, reviewLevel?: number }>} tasksById
 * @param {string[]} sourceTaskIds Full ready-set the components were built from.
 * @param {number} laneCap
 * @returns {boolean}
 */
function isSingleSegmentOfOneComponent(laneTaskIds, tasksById, sourceTaskIds, laneCap) {
	if (laneTaskIds.length === 0) return true;
	const sourceComponents = buildOverlapComponents(sourceTaskIds, tasksById);
	const owner = sourceComponents.find((component) =>
		laneTaskIds.every((taskId) => component.taskIds.includes(taskId)),
	);
	if (!owner) return false;
	const start = owner.taskIds.indexOf(laneTaskIds[0]);
	const run = owner.taskIds.slice(start, start + laneTaskIds.length);
	if (run.length !== laneTaskIds.length || run.some((taskId, index) => taskId !== laneTaskIds[index])) {
		return false;
	}
	const weight = laneTaskIds.reduce((sum, taskId) => sum + resolveTaskWeight(tasksById[taskId]), 0);
	return weight <= laneCap;
}

/**
 * #436 lane-balance acceptance: no wave may leave a lane idle while another
 * lane carries more than 1.5× the wave's average lane weight (idle slots count
 * as weight 0), unless the heavy lane is a single segment of one component.
 *
 * @param {Array<ReturnType<typeof assignLanesToWaves>[number]>} lanePlan
 * @param {Record<string, { fileScope?: string[], size?: string|null, reviewLevel?: number }>} tasksById
 * @param {string[]} sourceTaskIds
 * @param {number} maxParallel
 * @param {number} laneCap
 * @returns {number} How many lanes needed the single-segment exemption.
 */
function assertLaneBalance(lanePlan, tasksById, sourceTaskIds, maxParallel, laneCap) {
	let exemptionUses = 0;
	for (const wave of lanePlan) {
		const lanes = wave.ticks.flatMap((tick) => tick.lanes);
		const totalWeight = lanes.reduce(
			(sum, lane) => sum + lane.reduce((acc, taskId) => acc + resolveTaskWeight(tasksById[taskId]), 0),
			0,
		);
		const average = totalWeight / maxParallel;
		const balanceCap = 1.5 * average;
		for (const lane of lanes) {
			const laneWeight = lane.reduce((sum, taskId) => sum + resolveTaskWeight(tasksById[taskId]), 0);
			if (laneWeight <= balanceCap) continue;
			if (isSingleSegmentOfOneComponent(lane, tasksById, sourceTaskIds, laneCap)) {
				exemptionUses += 1;
				continue;
			}
			assert.fail(
				`Wave ${wave.index} lane [${lane.join(', ')}] carries weight ${laneWeight} > 1.5× average (${balanceCap.toFixed(2)}) without being a single segment of one component`,
			);
		}
	}
	return exemptionUses;
}

/**
 * No two lanes sharing a tick may overlap — they run in parallel.
 *
 * @param {Array<ReturnType<typeof assignLanesToWaves>[number]>} lanePlan
 * @param {Record<string, { fileScope?: string[] }>} tasksById
 */
function assertNoOverlappingLanesInTick(lanePlan, tasksById) {
	for (const wave of lanePlan) {
		for (const tick of wave.ticks) {
			const nonEmpty = tick.lanes.filter((lane) => lane.length > 0);
			for (let i = 0; i < nonEmpty.length; i++) {
				for (let j = i + 1; j < nonEmpty.length; j++) {
					const scopesA = laneFileScopes(tasksById, nonEmpty[i]);
					const scopesB = laneFileScopes(tasksById, nonEmpty[j]);
					assert.equal(
						fileScopesOverlap(scopesA, scopesB),
						false,
						`Wave ${wave.index} tick ${tick.index}: lanes [${nonEmpty[i].join(', ')}] and [${nonEmpty[j].join(', ')}] overlap yet share a tick`,
					);
				}
			}
		}
	}
}

test('#436 replay: overlap-aware packing balances lanes and serializes components', () => {
	const tasksById = makeOverlapTasksById();
	const taskIds = Object.keys(tasksById);
	assert.equal(taskIds.length, 19);

	const args = {
		waves: [taskIds],
		tasksById,
		maxTasks: 6,
		maxWeight: 9,
		mode: 'split',
		maxParallel: 3,
	};
	const { waves, waveMetadata } = partitionReadySets(args);
	const lanePlan = assignLanesToWaves({ waves, tasksById, maxParallel: 3 });

	// Lane-balance acceptance criterion, no-overlap-per-tick, and the exemption path.
	const laneCap = Math.max(1, Math.floor(9 / 3));
	assertLaneBalance(lanePlan, tasksById, taskIds, 3, laneCap);
	assertNoOverlappingLanesInTick(lanePlan, tasksById);

	// Every task appears exactly once across the packed waves.
	const packed = waves.flat();
	assert.deepEqual([...packed].sort(), [...taskIds].sort());
	assert.equal(new Set(packed).size, packed.length);

	// Chunks never cross the source wave and respect both caps and lane slots.
	assert.ok(waveMetadata.every((meta) => meta.sourceWaveIndex === 0));
	assert.deepEqual(
		waveMetadata.map(({ chunkIndex, chunkCount }) => ({ chunkIndex, chunkCount })),
		Array.from({ length: 5 }, (_, chunkIndex) => ({ chunkIndex, chunkCount: 5 })),
	);
	for (const chunk of waves) {
		assert.ok(chunk.length <= 6, `chunk exceeds maxTasks: ${chunk.join(', ')}`);
		const weight = chunk.reduce((sum, taskId) => sum + resolveTaskWeight(tasksById[taskId]), 0);
		assert.ok(weight <= 9, `chunk exceeds maxWeight: ${chunk.join(', ')} (weight ${weight})`);
	}

	// chunkReason names the cap that closed each chunk; the last chunk is null.
	assert.deepEqual(
		waveMetadata.map(({ chunkReason }) => chunkReason),
		['overlap', 'overlap', 'overlap', 'overlap', null],
	);

	// Cut components stay serialized: App/** spans chunks 0 and 1, Features/** spans 0, 2.
	const waveOfTask = new Map();
	for (const [index, chunk] of waves.entries()) {
		for (const taskId of chunk) waveOfTask.set(taskId, index);
	}
	assert.equal(waveOfTask.get('OV-001'), 0);
	assert.equal(waveOfTask.get('OV-002'), 1);
	assert.equal(waveOfTask.get('OV-003'), 1);
	assert.equal(waveOfTask.get('OV-004'), 0);
	assert.equal(waveOfTask.get('OV-007'), 2);

	// Determinism: shuffled ready-set input yields identical waves and lane plans.
	const baseline = { waves, waveMetadata };
	for (const seed of [7, 1337]) {
		const shuffled = partitionReadySets({ ...args, waves: [seededShuffle(taskIds, seed)] });
		assert.deepEqual(shuffled, baseline);
		const shuffledLanes = assignLanesToWaves({ waves: shuffled.waves, tasksById, maxParallel: 3 });
		assert.deepEqual(shuffledLanes, lanePlan);
	}
});

test('#436 acceptance: an uncut heavy component next to light lanes uses the exemption', () => {
	const tasksById = {
		// Uncut component: weight 3 ≤ laneCap 3, one whole segment → one lane.
		'UC-001': { fileScope: ['src/Core/engine.mjs'] },
		'UC-002': { fileScope: ['src/Core/engine.mjs', 'src/Core/store.mjs'] },
		'UC-003': { fileScope: ['src/Core/store.mjs'] },
		'UC-004': { fileScope: ['src/utils/log.mjs'] },
		'UC-005': { fileScope: ['src/utils/cli.mjs'] },
	};
	const taskIds = Object.keys(tasksById);
	const { waves } = partitionReadySets({
		waves: [taskIds],
		tasksById,
		maxTasks: 9,
		maxWeight: 9,
		mode: 'split',
		maxParallel: 3,
	});
	const lanePlan = assignLanesToWaves({ waves, tasksById, maxParallel: 3 });

	// Lanes run (3, 1, 1): the component lane exceeds 1.5× average, which is only
	// legal through the single-segment-of-one-component exemption.
	const exemptionUses = assertLaneBalance(lanePlan, tasksById, taskIds, 3, 3);
	assert.ok(exemptionUses >= 1, 'expected the lane-balance exemption to be exercised');
	assertNoOverlappingLanesInTick(lanePlan, tasksById);
});

test('a component heavier than laneCap is cut and its segments never share a wave', () => {
	const tasksById = {
		// XL head is itself heavier than laneCap 1 → overweight singleton segment.
		'HC-001': { fileScope: ['src/app/monolith.mjs'], size: 'XL' },
		'HC-002': { fileScope: ['src/app/monolith.mjs'] },
	};
	const { waves, waveMetadata } = partitionReadySets({
		waves: [Object.keys(tasksById)],
		tasksById,
		maxTasks: 9,
		maxWeight: 4,
		mode: 'split',
		maxParallel: 3,
	});

	// The cut component's segments serialize into consecutive chunks.
	assert.deepEqual(waves, [['HC-001'], ['HC-002']]);
	assert.deepEqual(
		waveMetadata.map(({ chunkReason }) => chunkReason),
		['overlap', null],
	);
});

test('chunkReason records count when maxTasks closes a chunk', () => {
	const tasksById = Object.fromEntries(
		Array.from({ length: 10 }, (_, index) => [`CN-${String(index + 1).padStart(2, '0')}`, { fileScope: [`src/solo/${index}.mjs`] }]),
	);
	const { waves, waveMetadata } = partitionReadySets({
		waves: [Object.keys(tasksById)],
		tasksById,
		maxTasks: 2,
		maxWeight: null,
		mode: 'split',
		maxParallel: 8,
	});

	assert.deepEqual(waves, [
		['CN-01', 'CN-02'],
		['CN-03', 'CN-04'],
		['CN-05', 'CN-06'],
		['CN-07', 'CN-08'],
		['CN-09', 'CN-10'],
	]);
	assert.deepEqual(
		waveMetadata.map(({ chunkReason }) => chunkReason),
		['count', 'count', 'count', 'count', null],
	);
});

test('chunkReason records weight when maxWeight closes a chunk', () => {
	const tasksById = Object.fromEntries(
		Array.from({ length: 6 }, (_, index) => [`WM-${String(index + 1).padStart(2, '0')}`, { fileScope: [`src/solo/${index}.mjs`], size: 'M' }]),
	);
	const { waves, waveMetadata } = partitionReadySets({
		waves: [Object.keys(tasksById)],
		tasksById,
		maxTasks: 6,
		maxWeight: 6,
		mode: 'split',
		maxParallel: 4,
	});

	// Three weight-2 segments fill a chunk to maxWeight 6; the fourth refuses.
	assert.deepEqual(waves, [
		['WM-01', 'WM-02', 'WM-03'],
		['WM-04', 'WM-05', 'WM-06'],
	]);
	assert.deepEqual(
		waveMetadata.map(({ chunkReason }) => chunkReason),
		['weight', null],
	);
});

test('omitted maxParallel keeps legacy packing output and only adds chunkReason', () => {
	const tasksById = makeOverlapTasksById();
	const taskIds = Object.keys(tasksById);

	// Legacy weighted packing (no lanes.maxParallel in config → omitted here):
	// sorted next-fit under maxTasks 100 / maxWeight 9.
	const weighted = partitionReadySets({
		waves: [taskIds],
		tasksById,
		maxTasks: 100,
		maxWeight: 9,
		mode: 'split',
	});
	assert.deepEqual(weighted.waves, [
		['OV-001', 'OV-002', 'OV-003', 'OV-004', 'OV-005', 'OV-006', 'OV-007'],
		['OV-008', 'OV-009', 'OV-010', 'OV-011', 'OV-012', 'OV-013', 'OV-014', 'OV-015'],
		['OV-016', 'OV-017', 'OV-018', 'OV-019'],
	]);
	assert.deepEqual(
		weighted.waveMetadata.map(({ chunkReason }) => chunkReason),
		['weight', 'weight', null],
	);

	// Legacy count-only slicing: every slice but the last fills to maxTasks.
	const countOnly = partitionReadySets({
		waves: [taskIds],
		tasksById,
		maxTasks: 4,
		maxWeight: null,
		mode: 'split',
	});
	assert.deepEqual(countOnly.waves, [
		taskIds.slice(0, 4),
		taskIds.slice(4, 8),
		taskIds.slice(8, 12),
		taskIds.slice(12, 16),
		taskIds.slice(16, 19),
	]);
	assert.deepEqual(
		countOnly.waveMetadata.map(({ chunkReason }) => chunkReason),
		['count', 'count', 'count', 'count', null],
	);
});

test('unsplit waves and warn mode record chunkReason null', () => {
	const tasksById = {
		'US-001': { fileScope: ['src/a.mjs'] },
		'US-002': { fileScope: ['src/b.mjs'] },
	};
	for (const mode of ['warn', 'split']) {
		const { waves, waveMetadata } = partitionReadySets({
			waves: [Object.keys(tasksById)],
			tasksById,
			maxTasks: 4,
			maxWeight: 9,
			mode,
			maxParallel: 3,
		});
		assert.deepEqual(waves, [['US-001', 'US-002']]);
		assert.deepEqual(waveMetadata, [
			{ sourceWaveIndex: 0, chunkIndex: 0, chunkCount: 1, chunkReason: null },
		]);
	}
});

test('partitionReadySets rejects malformed maxParallel values', () => {
	const tasksById = { 'VP-001': { fileScope: ['src/a.mjs'] } };
	for (const maxParallel of [0, -1, 1.5, '3', true, Number.NaN, Number.POSITIVE_INFINITY]) {
		assert.throws(
			() =>
				partitionReadySets({
					waves: [['VP-001']],
					tasksById,
					maxTasks: 4,
					maxWeight: 9,
					mode: 'split',
					maxParallel,
				}),
			/maxParallel must be a positive integer or null/,
		);
	}
	for (const maxParallel of [null, undefined]) {
		assert.doesNotThrow(() =>
			partitionReadySets({
				waves: [['VP-001']],
				tasksById,
				maxTasks: 4,
				maxWeight: 9,
				mode: 'split',
				maxParallel,
			}),
		);
	}
});

test('buildPlan passes lanes.maxParallel so emitted waves carry chunkReason', async () => {
	const tasksRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'spine-overlap-pack-'));
	try {
		const planTasks = [
			// Overlapping pair: weight 3 ≤ laneCap 3 → one whole segment.
			{ id: 'BP-001', fileScope: 'src/pair/**', size: 'M' },
			{ id: 'BP-002', fileScope: 'src/pair/a.mjs' },
			// Disjoint singles.
			{ id: 'BP-003', fileScope: 'src/solo/c.mjs' },
			{ id: 'BP-004', fileScope: 'src/solo/d.mjs' },
		];
		for (const { id, fileScope, size } of planTasks) {
			const folder = path.join(tasksRoot, `${id}-overlap-pack`);
			fs.mkdirSync(folder, { recursive: true });
			const prompt = minimalValidPromptMarkdown(id, { title: `Overlap pack ${id}`, fileScope })
				.replace(
					`# Task: ${id} — Overlap pack ${id}`,
					`# Task: ${id} — Overlap pack ${id}\n\n**Size:** ${size ?? 'S'}`,
				);
			fs.writeFileSync(path.join(folder, 'PROMPT.md'), prompt);
			fs.writeFileSync(path.join(folder, 'STATUS.md'), `# Status: ${id}\n`);
		}

		const plan = buildPlan({
			scope: planTasks.map((task) => task.id),
			tasksRoot,
			projectRoot: process.cwd(),
			config: {
				lanes: { maxParallel: 3, queueExcess: true },
				waves: { maxTasks: 2, maxWeight: 9, mode: 'split' },
			},
		});

		// The component segment fills chunk 0 to maxTasks; singles close chunk 1.
		assert.deepEqual(
			plan.waves.map((wave) => wave.taskIds),
			[
				['BP-001', 'BP-002'],
				['BP-003', 'BP-004'],
			],
		);
		assert.deepEqual(
			plan.waves.map(({ sourceWaveIndex, chunkIndex, chunkCount, chunkReason }) => ({
				sourceWaveIndex,
				chunkIndex,
				chunkCount,
				chunkReason,
			})),
			[
				{ sourceWaveIndex: 0, chunkIndex: 0, chunkCount: 2, chunkReason: 'count' },
				{ sourceWaveIndex: 0, chunkIndex: 1, chunkCount: 2, chunkReason: null },
			],
		);
	} finally {
		fs.rmSync(tasksRoot, { recursive: true, force: true });
	}
});
