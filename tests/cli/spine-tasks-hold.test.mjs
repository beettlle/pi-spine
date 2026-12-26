import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { destroyGitRepo, initGitRepo } from '../helpers/git-fixture.mjs';

const SPINE_BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'bin', 'spine.mjs');
const FIXTURE_TASK_ID = 'SP-900';

/**
 * @param {string[]} argv
 * @param {{ cwd?: string }} [options]
 */
function runSpine(argv, options = {}) {
	return spawnSync(process.execPath, [SPINE_BIN, ...argv], {
		cwd: options.cwd ?? process.cwd(),
		encoding: 'utf-8',
	});
}

/**
 * Create a minimal discovered task fixture (folder + PROMPT.md) in the repo.
 *
 * @param {string} projectRoot
 * @param {string} [taskId]
 */
function writeTaskFixture(projectRoot, taskId = FIXTURE_TASK_ID) {
	const folder = path.join(projectRoot, 'spine-tasks', `${taskId}-fixture`);
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(path.join(folder, 'PROMPT.md'), `# Task: ${taskId} — holds fixture\n`);
}

/**
 * Activate a fixture batch so hold/release journalling kicks in.
 *
 * @param {string} projectRoot
 * @param {string} [batchId]
 */
function writeActiveBatch(projectRoot, batchId = '20261226T120000-holdtest') {
	fs.mkdirSync(path.join(projectRoot, '.spine'), { recursive: true });
	fs.writeFileSync(
		path.join(projectRoot, '.spine', 'batch-state.json'),
		JSON.stringify({ batchId }),
	);
	return batchId;
}

/**
 * @param {string} projectRoot
 * @param {string} batchId
 * @returns {Array<Record<string, unknown>>}
 */
function readJournalEvents(projectRoot, batchId) {
	const eventsPath = path.join(projectRoot, '.spine', 'runtime', batchId, 'journal', 'events.jsonl');
	return fs
		.readFileSync(eventsPath, 'utf-8')
		.trim()
		.split('\n')
		.map((line) => JSON.parse(line));
}

test('CLI hold → holds lists it → release removes it', async () => {
	const projectRoot = await initGitRepo('spine-tasks-hold-');
	try {
		writeTaskFixture(projectRoot);

		const hold = runSpine(['tasks', 'hold', FIXTURE_TASK_ID, '--reason', 'device run'], { cwd: projectRoot });
		assert.equal(hold.status, 0, `hold stderr: ${hold.stderr}`);
		assert.match(hold.stdout, /Held SP-900/);

		const holdsPath = path.join(projectRoot, '.spine', 'task-holds.json');
		assert.equal(fs.existsSync(holdsPath), true, 'holds file written');

		const list = runSpine(['tasks', 'holds'], { cwd: projectRoot });
		assert.equal(list.status, 0);
		assert.match(list.stdout, /SP-900/);
		assert.match(list.stdout, /device run/);

		const jsonList = runSpine(['tasks', 'holds', '--json'], { cwd: projectRoot });
		assert.equal(jsonList.status, 0);
		const parsed = JSON.parse(jsonList.stdout);
		assert.equal(parsed.ok, true);
		assert.deepEqual(parsed.holds.map((hold) => hold.taskId), [FIXTURE_TASK_ID]);
		assert.equal(parsed.holds[0].reason, 'device run');

		const release = runSpine(['tasks', 'release', FIXTURE_TASK_ID], { cwd: projectRoot });
		assert.equal(release.status, 0, `release stderr: ${release.stderr}`);
		assert.match(release.stdout, /Released SP-900/);

		const afterRelease = JSON.parse(runSpine(['tasks', 'holds', '--json'], { cwd: projectRoot }).stdout);
		assert.deepEqual(afterRelease.holds, []);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('unknown task folder exits 1 with a clear error', async () => {
	const projectRoot = await initGitRepo('spine-tasks-hold-unknown-');
	try {
		writeTaskFixture(projectRoot);

		const hold = runSpine(['tasks', 'hold', 'SP-777', '--reason', 'x'], { cwd: projectRoot });
		assert.equal(hold.status, 1);
		assert.match(hold.stderr, /Unknown task folder for SP-777/);

		const release = runSpine(['tasks', 'release', 'SP-777'], { cwd: projectRoot });
		assert.equal(release.status, 1);
		assert.match(release.stderr, /Unknown task folder for SP-777/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('invalid task ID and empty reason exit 1 without writing holds', async () => {
	const projectRoot = await initGitRepo('spine-tasks-hold-invalid-');
	try {
		writeTaskFixture(projectRoot);

		const badId = runSpine(['tasks', 'hold', 'sp-1', '--reason', 'x'], { cwd: projectRoot });
		assert.equal(badId.status, 1);
		assert.match(badId.stderr, /Invalid task ID/);

		const emptyReason = runSpine(['tasks', 'hold', FIXTURE_TASK_ID, '--reason', '   '], { cwd: projectRoot });
		assert.equal(emptyReason.status, 1);
		assert.match(emptyReason.stderr, /non-empty reason/);

		const missingReason = runSpine(['tasks', 'hold', FIXTURE_TASK_ID], { cwd: projectRoot });
		assert.equal(missingReason.status, 1);
		assert.match(missingReason.stderr, /non-empty reason/);

		assert.equal(
			fs.existsSync(path.join(projectRoot, '.spine', 'task-holds.json')),
			false,
			'no holds file written on validation failures',
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('release of a task that is not held exits 0 with "not held"', async () => {
	const projectRoot = await initGitRepo('spine-tasks-hold-release-');
	try {
		writeTaskFixture(projectRoot);

		const result = runSpine(['tasks', 'release', FIXTURE_TASK_ID], { cwd: projectRoot });
		assert.equal(result.status, 0);
		assert.match(result.stdout, /SP-900 is not held/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('journal events appended when a fixture batch is active', async () => {
	const projectRoot = await initGitRepo('spine-tasks-hold-journal-');
	try {
		writeTaskFixture(projectRoot);
		const batchId = writeActiveBatch(projectRoot);

		runSpine(['tasks', 'hold', FIXTURE_TASK_ID, '--reason', 'hardware QA'], { cwd: projectRoot });
		runSpine(['tasks', 'release', FIXTURE_TASK_ID], { cwd: projectRoot });

		const events = readJournalEvents(projectRoot, batchId);
		assert.deepEqual(
			events.map((event) => event.type),
			['tasks.held', 'tasks.released'],
		);
		assert.deepEqual(events[0].payload, { taskId: FIXTURE_TASK_ID, reason: 'hardware QA' });
		assert.deepEqual(events[1].payload, { taskId: FIXTURE_TASK_ID });
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('no active batch → file only, no journal runtime dir', async () => {
	const projectRoot = await initGitRepo('spine-tasks-hold-nobatch-');
	try {
		writeTaskFixture(projectRoot);

		const hold = runSpine(['tasks', 'hold', FIXTURE_TASK_ID, '--reason', 'device run'], { cwd: projectRoot });
		assert.equal(hold.status, 0);
		assert.match(hold.stdout, /no active batch/);
		assert.equal(fs.existsSync(path.join(projectRoot, '.spine', 'runtime')), false);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('holds list fails closed on a malformed store', async () => {
	const projectRoot = await initGitRepo('spine-tasks-hold-malformed-');
	try {
		fs.mkdirSync(path.join(projectRoot, '.spine'), { recursive: true });
		fs.writeFileSync(path.join(projectRoot, '.spine', 'task-holds.json'), 'garbage');

		const list = runSpine(['tasks', 'holds'], { cwd: projectRoot });
		assert.equal(list.status, 1);
		assert.match(list.stderr, /Cannot parse task holds/);

		const jsonList = runSpine(['tasks', 'holds', '--json'], { cwd: projectRoot });
		assert.equal(jsonList.status, 1, '--json also fails closed');

		writeTaskFixture(projectRoot);
		const release = runSpine(['tasks', 'release', FIXTURE_TASK_ID], { cwd: projectRoot });
		assert.equal(release.status, 1, 'release refuses to rewrite an unreadable store');
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test('help text documents the holds subcommands', async () => {
	const projectRoot = await initGitRepo('spine-tasks-hold-help-');
	try {
		const help = runSpine(['help', 'tasks'], { cwd: projectRoot });
		assert.equal(help.status, 0);
		for (const fragment of ['tasks hold <ID>', '--reason', 'tasks release <ID>', 'tasks holds [--json]', 'task-holds.json', 'tasks.held']) {
			assert.match(help.stdout, new RegExp(fragment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `help mentions ${fragment}`);
		}
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
