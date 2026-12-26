import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { buildPlan } from '../../src/planner/index.mjs';
import { formatPlanHuman } from '../../src/planner/format-plan.mjs';

/**
 * SP-974 / #436 fixture: tasks with S/M sizes, a review-level-2 task, two
 * profiles, and a ready-set that splits under `waves.maxWeight`, so the new
 * JSON fields and human summary lines are all observable.
 */

/**
 * @param {string} tasksRoot
 * @param {string} taskId
 * @param {{ title?: string, size?: 'S'|'M', reviewLevel?: number, profile?: string|null }} [options]
 */
function writeWeightedTask(
	tasksRoot,
	taskId,
	{ title = `${taskId} weighted fixture`, size = 'S', reviewLevel = 0, profile = null } = {},
) {
	const folder = path.join(tasksRoot, `${taskId}-plan-output-weights`);
	fs.mkdirSync(folder, { recursive: true });
	const profileLine = profile ? `\n**Profile:** ${profile}\n` : '\n';
	const prompt = `# Task: ${taskId} — ${title}

**Size:** ${size}
${profileLine}
## Mission
Exercise the plan output weight fields.

## Dependencies
- **None**

## Review Level: ${reviewLevel}

## File Scope
- \`src/${taskId.toLowerCase()}.mjs\`

## Contract
| Field | Value |
|-------|-------|
| testCommand | \`node --test tests/${taskId.toLowerCase()}.test.mjs\` |

## Steps
### Step 0: Done
- [ ] one

### Step 1: Testing & Verification
- [ ] run tests

## Completion Criteria
- [ ] done

## Do NOT
- touch unrelated files
`;
	fs.writeFileSync(path.join(folder, 'PROMPT.md'), prompt);
	fs.writeFileSync(path.join(folder, 'STATUS.md'), `# Status: ${taskId}\n`);
}

// Weights: S=1, M=2; review level >= 2 adds one. 1 + 1 + 3 + 1 = 6.
const FIXTURE_TASKS = [
	{ id: 'TP-901', size: 'S', reviewLevel: 0, profile: 'alpha' },
	{ id: 'TP-902', size: 'S', reviewLevel: 0, profile: 'beta' },
	{ id: 'TP-903', size: 'M', reviewLevel: 2, profile: 'alpha' },
	{ id: 'TP-904', size: 'S', reviewLevel: 0, profile: null },
];

/**
 * Create the fixture tasksRoot, build the plan, run `callback(plan)` while the
 * directory still exists, then clean up. `formatPlanHuman` re-scans
 * `plan.metadata.tasksRoot` (batch-size guidance via `discoverTasks`), so the
 * fixture must stay alive through the callback — deleting it before that made
 * standalone `node --test` / `npm test` fail with ENOENT (final review
 * final-20261221T002315).
 *
 * @template T
 * @param {(plan: ReturnType<typeof buildPlan>) => T} callback
 * @returns {T}
 */
function withFixturePlan(callback) {
	const tasksRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'spine-plan-weights-'));
	try {
		for (const { id, ...options } of FIXTURE_TASKS) {
			writeWeightedTask(tasksRoot, id, options);
		}
		const plan = buildPlan({
			scope: FIXTURE_TASKS.map((task) => task.id),
			tasksRoot,
			projectRoot: process.cwd(),
			config: { waves: { maxTasks: 10, maxWeight: 3, mode: 'split' } },
		});
		return callback(plan);
	} finally {
		fs.rmSync(tasksRoot, { recursive: true, force: true });
	}
}

test('plan.tasks entries expose size, reviewLevel, profile, and weight', () => {
	const plan = withFixturePlan((fixturePlan) => fixturePlan);

	assert.deepEqual(plan.tasks['TP-901'], {
		taskId: 'TP-901',
		title: 'TP-901 weighted fixture',
		fileScope: ['src/tp-901.mjs'],
		dependencies: [],
		size: 'S',
		reviewLevel: 0,
		profile: 'alpha',
		// SP-984 / #469: plan.tasks entries carry blockedUntilClosed (empty without the header).
		blockedUntilClosed: [],
		weight: 1,
	});
	assert.deepEqual(plan.tasks['TP-903'], {
		taskId: 'TP-903',
		title: 'TP-903 weighted fixture',
		fileScope: ['src/tp-903.mjs'],
		dependencies: [],
		size: 'M',
		reviewLevel: 2,
		profile: 'alpha',
		blockedUntilClosed: [],
		weight: 3,
	});
	assert.equal(plan.tasks['TP-904'].profile, null);
	assert.equal(plan.tasks['TP-904'].weight, 1);
});

test('wave entries expose weight sums, L2 counts, profile counts, and chunkReason', () => {
	const plan = withFixturePlan((fixturePlan) => fixturePlan);

	// One ready-set (no dependencies) split by the weight cap into three waves.
	assert.equal(plan.waves.length, 3);
	assert.deepEqual(
		plan.waves.map((wave) => wave.chunkCount),
		[3, 3, 3],
	);

	const pairWave = plan.waves.find((wave) => wave.taskIds.length === 2);
	assert.ok(pairWave, 'expected a wave holding two S tasks');
	assert.equal(pairWave.weight, 2);
	assert.equal(pairWave.reviewLevel2Count, 0);
	assert.deepEqual(pairWave.profileCounts, { alpha: 1, beta: 1 });
	assert.equal(pairWave.chunkReason, 'weight');

	const l2Wave = plan.waves.find((wave) => wave.taskIds.includes('TP-903'));
	assert.ok(l2Wave, 'expected a wave holding the review-level-2 task');
	assert.equal(l2Wave.weight, 3);
	assert.equal(l2Wave.reviewLevel2Count, 1);
	assert.deepEqual(l2Wave.profileCounts, { alpha: 1 });
	assert.equal(l2Wave.chunkReason, 'weight');

	const lastWave = plan.waves[2];
	assert.deepEqual(lastWave.taskIds, ['TP-904']);
	assert.equal(lastWave.weight, 1);
	assert.equal(lastWave.reviewLevel2Count, 0);
	assert.deepEqual(lastWave.profileCounts, {});
	assert.equal(lastWave.chunkReason, null);
});

test('human output shows per-task weights and per-wave summary lines', () => {
	// formatPlanHuman runs inside the callback so the fixture tasksRoot it
	// re-scans still exists.
	const output = withFixturePlan((plan) => formatPlanHuman(plan));

	// Per-task weight next to the task id.
	assert.match(output, /TP-903 \(w3\) — TP-903 weighted fixture/);
	assert.match(output, /TP-901 \(w1\) — TP-901 weighted fixture/);

	// Split wave summary lines: weight · L2 · profiles · split reason.
	assert.match(output, /weight 2 · L2 0 · profiles alpha=1,beta=1 · split: weight/);
	assert.match(output, /weight 3 · L2 1 · profiles alpha=1 · split: weight/);

	// Unsplit final wave: no `split:` part, no `profiles` when the map is empty.
	assert.match(output, /weight 1 · L2 0$/m);
	assert.doesNotMatch(output, /split: null/);
	assert.doesNotMatch(output, /profiles $/m);
});

test('human output omits the summary line when no weight info exists', () => {
	const plan = {
		scope: { mode: 'pending' },
		metadata: { tasksSelected: 1 },
		laneConfig: { maxParallel: 1 },
		tasks: { 'TP-001': { title: 'Legacy fixture' } },
		waves: [{ index: 0, taskIds: ['TP-001'], ticks: [{ index: 0, lanes: [['TP-001']] }] }],
	};

	const output = formatPlanHuman(plan);
	assert.doesNotMatch(output, /weight \d/);
	assert.match(output, /Lane 1: TP-001 — Legacy fixture/);
});
