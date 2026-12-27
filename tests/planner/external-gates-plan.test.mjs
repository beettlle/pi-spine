import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { buildPlan } from '../../src/planner/index.mjs';
import { formatPlanHuman } from '../../src/planner/format-plan.mjs';
import { loadExternalGates } from '../../src/planner/external-gates-load.mjs';
import { runSpinePlan } from '../../bin/spine-plan.mjs';

/**
 * SP-987 / #469: end-to-end plan gating. Fixtures are real packet folders in a
 * temp tasks root; the tracker resolver is injected (never the real `gh`).
 */

/**
 * Stub `resolveIssueState` (SP-995 contract): maps `provider#number` keys to
 * `{ state, error? }` results.
 *
 * @param {Record<string, { state: 'open'|'closed'|'unknown', error?: string }>} statesByRef
 * @returns {(ref: { provider: string|null, number: number }) => { state: 'open'|'closed'|'unknown', error?: string }}
 */
function stubResolver(statesByRef) {
	const key = (ref) => `${ref.provider ?? ''}#${ref.number}`;
	return (ref) => statesByRef[key(ref)] ?? { state: 'unknown', error: `unstubbed:${key(ref)}` };
}

/**
 * PROMPT.md body for a fixture task. Mirrors the proven smoke-task structure
 * plus the SP-984 gate header and optional prompt-level dependencies.
 *
 * @param {string} taskId
 * @param {{ blocked?: string[], dep?: string }} [options]
 * @returns {string}
 */
function fixturePrompt(taskId, { blocked = [], dep } = {}) {
	const deps = dep ? [`- **${dep}**`] : ['- **None**'];
	const blockedLine = blocked.length > 0 ? `\n**Blocked Until Closed:** ${blocked.join(', ')}\n` : '';
	return `# Task: ${taskId} — Fixture ${taskId}

## Mission
Fixture task for external-gate plan tests.

## Dependencies
${deps.join('\n')}
${blockedLine}
## File Scope
- \`src/${taskId.toLowerCase()}.mjs\`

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
}

/**
 * Write a fixture tasks root with one folder per task. Returns the tasks root
 * (a mkdtemp directory) — caller removes it.
 *
 * @param {Record<string, { blocked?: string[], dep?: string }>} tasks
 * @returns {string}
 */
function makeTasksRoot(tasks) {
	const tasksRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'spine-ext-gates-plan-'));
	for (const [taskId, options] of Object.entries(tasks)) {
		const folder = path.join(tasksRoot, `${taskId}-fixture`);
		fs.mkdirSync(folder, { recursive: true });
		fs.writeFileSync(path.join(folder, 'PROMPT.md'), fixturePrompt(taskId, options));
		fs.writeFileSync(path.join(folder, 'STATUS.md'), `# Status: ${taskId}\n`);
	}
	return tasksRoot;
}

/**
 * Plan a fixture set and clean the temp root up.
 *
 * @param {Record<string, { blocked?: string[], dep?: string }>} tasks
 * @param {string} scope
 * @param {object} [externalGates]
 * @returns {any}
 */
function planFixture(tasks, scope, externalGates) {
	const tasksRoot = makeTasksRoot(tasks);
	try {
		return buildPlan({
			scope,
			config: { lanes: { maxParallel: 2, queueExcess: true } },
			tasksRoot,
			projectRoot: path.dirname(tasksRoot),
			...(externalGates !== undefined ? { externalGates } : {}),
		});
	} finally {
		fs.rmSync(tasksRoot, { recursive: true, force: true });
	}
}

/**
 * Plan a fixture set and run `callback(plan)` while the tasks root still
 * exists. `formatPlanHuman` re-scans `plan.metadata.tasksRoot` for batch-size
 * guidance, so deleting the fixture first makes unstubbed `npm test` fail
 * with ENOENT.
 *
 * @template T
 * @param {Record<string, { blocked?: string[], dep?: string }>} tasks
 * @param {string} scope
 * @param {object | undefined} externalGates
 * @param {(plan: ReturnType<typeof buildPlan>) => T} callback
 * @returns {T}
 */
function withPlanFixture(tasks, scope, externalGates, callback) {
	const tasksRoot = makeTasksRoot(tasks);
	try {
		const plan = buildPlan({
			scope,
			config: { lanes: { maxParallel: 2, queueExcess: true } },
			tasksRoot,
			projectRoot: path.dirname(tasksRoot),
			...(externalGates !== undefined ? { externalGates } : {}),
		});
		return callback(plan);
	} finally {
		fs.rmSync(tasksRoot, { recursive: true, force: true });
	}
}

/**
 * Strip the two intentionally run-specific fields (`generatedAt` timestamp and
 * the temp `metadata.tasksRoot` path) so two plans can be compared.
 *
 * @param {any} plan
 */
function normalizePlan(plan) {
	const { generatedAt: _generatedAt, ...rest } = plan;
	const { tasksRoot: _tasksRoot, ...metadata } = rest.metadata ?? {};
	return { ...rest, metadata };
}

/** @param {any} plan */
function plannedWaveTaskIds(plan) {
	return plan.waves.flatMap((wave) => wave.taskIds ?? []);
}

test('#469: an open issue holds the task and its dependent; both leave the waves', () => {
	const plan = planFixture(
		{
			'SP-910': { blocked: ['#453'] },
			'SP-911': { dep: 'SP-910' },
			'SP-912': {},
		},
		'SP-910,SP-911,SP-912',
		{ holds: [], resolveIssueState: stubResolver({ '#453': { state: 'open' } }) },
	);

	assert.deepEqual(plan.held, [
		{
			taskId: 'SP-910',
			code: 'external_gate_open',
			blockers: [{ kind: 'issue', ref: { provider: null, number: 453 }, state: 'open' }],
		},
		{
			taskId: 'SP-911',
			code: 'held_by_dependency',
			blockers: [{ kind: 'dependency', taskId: 'SP-910' }],
		},
	]);
	// scope.taskIds keeps every selected ID, held or not.
	assert.deepEqual(plan.scope.taskIds, ['SP-910', 'SP-911', 'SP-912']);
	assert.deepEqual(Object.keys(plan.tasks), ['SP-910', 'SP-911', 'SP-912']);
	assert.deepEqual(plannedWaveTaskIds(plan), ['SP-912']);
});

test('#469: a closed issue releases the gate — the task is planned and held is empty', () => {
	const plan = planFixture(
		{ 'SP-910': { blocked: ['#453'] }, 'SP-912': {} },
		'SP-910,SP-912',
		{ holds: [], resolveIssueState: stubResolver({ '#453': { state: 'closed' } }) },
	);

	assert.deepEqual(plan.held, []);
	assert.deepEqual(plannedWaveTaskIds(plan), ['SP-910', 'SP-912']);
});

test('#469: a manual hold removes the task from the waves with its reason', () => {
	const plan = planFixture(
		{ 'SP-910': {}, 'SP-912': {} },
		'SP-910,SP-912',
		{ holds: [{ taskId: 'SP-910', reason: 'device run' }], resolveIssueState: stubResolver({}) },
	);

	assert.deepEqual(plan.held, [
		{
			taskId: 'SP-910',
			code: 'manual_hold',
			blockers: [{ kind: 'hold', reason: 'device run' }],
		},
	]);
	assert.deepEqual(plannedWaveTaskIds(plan), ['SP-912']);
});

test('#469: declared refs without a resolver are held fail-closed as no_resolver', () => {
	const plan = planFixture(
		{ 'SP-910': { blocked: ['#453'] }, 'SP-912': {} },
		'SP-910,SP-912',
	);

	assert.deepEqual(plan.held, [
		{
			taskId: 'SP-910',
			code: 'external_gate_open',
			blockers: [{ kind: 'issue', ref: { provider: null, number: 453 }, state: 'unknown', error: 'no_resolver' }],
		},
	]);
	assert.deepEqual(plannedWaveTaskIds(plan), ['SP-912']);
});

test('#469: a plan with no refs and no holds is byte-identical with and without gates', () => {
	const tasks = { 'SP-910': {}, 'SP-912': { dep: 'SP-910' } };
	const withoutGates = planFixture(tasks, 'SP-910,SP-912');
	const withEmptyGates = planFixture(tasks, 'SP-910,SP-912', {
		holds: [],
		resolveIssueState: stubResolver({}),
	});

	assert.equal('held' in withoutGates, false);
	assert.deepEqual(normalizePlan(withEmptyGates), normalizePlan(withoutGates));
});

test('#469: formatPlanHuman renders the Held (external gate) section with codes and blockers', () => {
	withPlanFixture(
		{
			'SP-910': { blocked: ['#453'] },
			'SP-911': { dep: 'SP-910' },
			'SP-913': { blocked: ['gitlab:7'] },
			'SP-914': {},
		},
		// Unsorted on purpose: plan.held must come back sorted by compareTaskIds.
		'SP-914,SP-911,SP-913,SP-910',
		{
			holds: [{ taskId: 'SP-914', reason: 'device run' }],
			resolveIssueState: stubResolver({
				'#453': { state: 'open' },
				'gitlab#7': { state: 'unknown', error: 'provider_unsupported:gitlab' },
			}),
		},
		(plan) => {
			// Sorted by compareTaskIds regardless of scope order.
			assert.deepEqual(
				plan.held.map((entry) => entry.taskId),
				['SP-910', 'SP-911', 'SP-913', 'SP-914'],
			);

			const output = formatPlanHuman(plan);
			assert.match(output, /Held \(external gate\):/);
			assert.match(output, /SP-910 {2}external_gate_open {2}#453 open/);
			assert.match(output, /SP-911 {2}held_by_dependency {2}SP-910/);
			assert.match(output, /SP-913 {2}external_gate_open {2}gitlab:7 unknown \(provider_unsupported:gitlab\)/);
			assert.match(output, /SP-914 {2}manual_hold {2}device run/);
			// Held tasks must not appear in any wave line.
			assert.doesNotMatch(output, /Lane 1: SP-910/);
		},
	);
});

test('#469: formatPlanHuman omits the held section when nothing is held', () => {
	withPlanFixture(
		{ 'SP-910': { blocked: ['#453'] } },
		'SP-910',
		{ holds: [], resolveIssueState: stubResolver({ '#453': { state: 'closed' } }) },
		(plan) => {
			const output = formatPlanHuman(plan);
			assert.doesNotMatch(output, /Held \(external gate\)/);
		},
	);
});

test('#469: an unreadable holds file holds every task and says why', () => {
	withPlanFixture(
		{ 'SP-910': {}, 'SP-912': {} },
		'SP-910,SP-912',
		{
			holds: [],
			holdsError: 'Cannot read task holds (/repo/.spine/task-holds.json): EACCES',
			resolveIssueState: stubResolver({}),
		},
		(plan) => {
			assert.deepEqual(plan.held, [
				{
					taskId: 'SP-910',
					code: 'manual_hold',
					blockers: [{ kind: 'hold', error: 'Cannot read task holds (/repo/.spine/task-holds.json): EACCES' }],
				},
				{
					taskId: 'SP-912',
					code: 'manual_hold',
					blockers: [{ kind: 'hold', error: 'Cannot read task holds (/repo/.spine/task-holds.json): EACCES' }],
				},
			]);
			assert.deepEqual(plannedWaveTaskIds(plan), []);

			const output = formatPlanHuman(plan);
			assert.match(output, /SP-910 {2}manual_hold {2}holds file unreadable \(Cannot read task holds/);
			assert.match(output, /SP-912 {2}manual_hold {2}holds file unreadable/);
		},
	);
});

test('#469: loadExternalGates reads holds from disk and fails closed on a malformed store', () => {
	const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'spine-ext-gates-load-'));
	try {
		// Missing store: ok, no holds, resolver still built (never invoked here,
		// so no `gh` call happens).
		const missing = loadExternalGates({ projectRoot, config: {} });
		assert.deepEqual(missing.holds, []);
		assert.equal(missing.holdsError, undefined);
		assert.equal(typeof missing.resolveIssueState, 'function');

		// Valid store: holds are read and sorted by task ID (SP-985 contract).
		fs.mkdirSync(path.join(projectRoot, '.spine'), { recursive: true });
		fs.writeFileSync(
			path.join(projectRoot, '.spine', 'task-holds.json'),
			JSON.stringify({
				version: 1,
				holds: { 'SP-914': { reason: 'device run', heldAt: '2026-12-27T00:00:00.000Z' } },
			}),
		);
		const loaded = loadExternalGates({ projectRoot, config: {} });
		assert.deepEqual(loaded.holds, [
			{ taskId: 'SP-914', reason: 'device run', heldAt: '2026-12-27T00:00:00.000Z' },
		]);
		assert.equal(loaded.holdsError, undefined);

		// Malformed store: fail closed — holdsError set, no holds released.
		fs.writeFileSync(
			path.join(projectRoot, '.spine', 'task-holds.json'),
			JSON.stringify({ version: 999, holds: {} }),
		);
		const malformed = loadExternalGates({ projectRoot, config: {} });
		assert.equal(malformed.holds.length, 0);
		assert.match(String(malformed.holdsError), /Malformed task holds/);
	} finally {
		fs.rmSync(projectRoot, { recursive: true, force: true });
	}
});

test('#469: runSpinePlan honors gates end-to-end — held task leaves the waves, no gh call', async () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), 'spine-ext-gates-cli-'));
	try {
		const tasksRoot = path.join(root, 'spine-tasks');
		fs.mkdirSync(tasksRoot, { recursive: true });
		// gitlab provider is unsupported (SP-995 fails closed without spawning
		// gh), so this end-to-end run never calls the real tracker.
		const folder = path.join(tasksRoot, 'SP-910-gate-fixture');
		fs.mkdirSync(folder, { recursive: true });
		fs.writeFileSync(path.join(folder, 'PROMPT.md'), fixturePrompt('SP-910', { blocked: ['gitlab:7'] }));
		fs.writeFileSync(path.join(folder, 'STATUS.md'), '# Status: SP-910\n');

		// Minimal spine config so runSpinePlan loads (same shape as
		// prompt-validation.test.mjs).
		fs.mkdirSync(path.join(root, '.spine'), { recursive: true });
		fs.writeFileSync(
			path.join(root, '.spine', 'spine-config.json'),
			JSON.stringify({
				configVersion: 1,
				project: { name: 'ext-gates-plan' },
				paths: { tasksRoot: 'spine-tasks' },
				baseBranch: 'main',
				testing: { commands: ['node --test'] },
				agents: { worker: { model: 'inherit', thinking: 'medium' } },
				lanes: { maxParallel: 1, queueExcess: true },
				gates: { requireBeforeIntegrate: true },
			}),
		);

		const { plan, output } = await runSpinePlan({ projectRoot: root, scope: 'SP-910' });
		assert.deepEqual(plan.scope.taskIds, ['SP-910']);
		assert.deepEqual(plan.waves, []);
		assert.deepEqual(
			plan.held.map((entry) => entry.taskId),
			['SP-910'],
		);
		assert.match(output, /Held \(external gate\):/);
		assert.match(output, /SP-910 {2}external_gate_open {2}gitlab:7 unknown \(provider_unsupported:gitlab\)/);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});
