import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
	getActiveBatchId,
	holdTask,
	journalHoldEvent,
	readTaskHolds,
	releaseTask,
	taskHoldsPath,
} from '../../src/tasks/holds.mjs';

/**
 * @param {string} prefix
 * @returns {string}
 */
function makeProjectRoot(prefix = 'spine-holds-') {
	return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

/**
 * @param {string} projectRoot
 * @returns {string}
 */
function holdsFilePath(projectRoot) {
	return taskHoldsPath(projectRoot);
}

test('readTaskHolds returns empty holds for a missing file', () => {
	const root = makeProjectRoot();
	try {
		const result = readTaskHolds(root);
		assert.deepEqual(result, { ok: true, holds: [] });
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test('holdTask → readTaskHolds round-trips reason and heldAt', () => {
	const root = makeProjectRoot();
	try {
		const held = holdTask(root, 'SP-356', 'device run');
		assert.equal(held.ok, true);
		assert.equal(held.alreadyHeld, false);

		const result = readTaskHolds(root);
		assert.equal(result.ok, true);
		assert.deepEqual(result.holds, [
			{ taskId: 'SP-356', reason: 'device run', heldAt: held.heldAt },
		]);
		assert.match(held.heldAt ?? '', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/, 'heldAt is ISO');

		const doc = JSON.parse(fs.readFileSync(holdsFilePath(root), 'utf-8'));
		assert.deepEqual(doc, {
			version: 1,
			holds: { 'SP-356': { reason: 'device run', heldAt: held.heldAt } },
		});
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test('releaseTask removes a held task; releasing a not-held task is ok:false→released:false', () => {
	const root = makeProjectRoot();
	try {
		holdTask(root, 'SP-356', 'device run');

		const released = releaseTask(root, 'SP-356');
		assert.equal(released.ok, true);
		assert.equal(released.released, true);
		assert.deepEqual(readTaskHolds(root), { ok: true, holds: [] });
		assert.equal(fs.existsSync(holdsFilePath(root)), true, 'file persists (now empty)');

		const notHeld = releaseTask(root, 'SP-356');
		assert.equal(notHeld.ok, true);
		assert.equal(notHeld.released, false);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test('holdTask rejects invalid task IDs without touching the store', () => {
	const root = makeProjectRoot();
	try {
		for (const bad of ['sp-356', 'SP-35', '356', 'SP_356', '']) {
			const result = holdTask(root, bad, 'reason');
			assert.equal(result.ok, false, `expected rejection for ${JSON.stringify(bad)}`);
			assert.match(result.error ?? '', /Invalid task ID/);
		}
		assert.equal(fs.existsSync(holdsFilePath(root)), false, 'no store written');
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test('holdTask requires a non-empty reason', () => {
	const root = makeProjectRoot();
	try {
		for (const reason of ['', '   ', undefined, null]) {
			// @ts-expect-error exercising non-string reasons
			const result = holdTask(root, 'SP-356', reason);
			assert.equal(result.ok, false);
			assert.match(result.error ?? '', /non-empty reason/);
		}
		assert.equal(fs.existsSync(holdsFilePath(root)), false, 'no store written');
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test('readTaskHolds fails closed on malformed JSON', () => {
	const root = makeProjectRoot();
	try {
		fs.mkdirSync(path.join(root, '.spine'), { recursive: true });
		fs.writeFileSync(holdsFilePath(root), '{not json');
		const result = readTaskHolds(root);
		assert.equal(result.ok, false);
		assert.match(result.error ?? '', /Cannot parse task holds/);
		assert.equal(result.holds, undefined, 'no holds array leaks on failure');
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test('readTaskHolds fails closed on structurally malformed documents', () => {
	const root = makeProjectRoot();
	fs.mkdirSync(path.join(root, '.spine'), { recursive: true });
	const malformed = [
		'[]', // array, not object
		'null',
		'{"holds":{}}', // missing version
		'{"version":2,"holds":{}}', // unknown version
		'{"version":1}', // missing holds
		'{"version":1,"holds":[]}', // holds not a record
		'{"version":1,"holds":{"SP-356":"device run"}}', // entry not an object
		'{"version":1,"holds":{"SP-356":{"heldAt":"2026-12-26T00:00:00.000Z"}}}', // missing reason
		'{"version":1,"holds":{"SP-356":{"reason":"device run"}}}', // missing heldAt
		'{"version":1,"holds":{"sp-356":{"reason":"x","heldAt":"2026-12-26T00:00:00.000Z"}}}', // bad ID key
	];
	try {
		for (const doc of malformed) {
			fs.writeFileSync(holdsFilePath(root), doc);
			const result = readTaskHolds(root);
			assert.equal(result.ok, false, `expected fail-closed for ${doc}`);
			assert.match(result.error ?? '', /Malformed task holds/);
		}
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test('releaseTask fails closed instead of rewriting an unreadable store', () => {
	const root = makeProjectRoot();
	fs.mkdirSync(path.join(root, '.spine'), { recursive: true });
	try {
		fs.writeFileSync(holdsFilePath(root), 'garbage');
		const result = releaseTask(root, 'SP-356');
		assert.equal(result.ok, false);
		assert.match(result.error ?? '', /Cannot parse task holds/);
		assert.equal(fs.readFileSync(holdsFilePath(root), 'utf-8'), 'garbage', 'store untouched');
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test('writes are atomic: no temp files survive hold/release', () => {
	const root = makeProjectRoot();
	try {
		holdTask(root, 'SP-356', 'device run');
		holdTask(root, 'SP-1000', 'hardware QA');
		releaseTask(root, 'SP-356');

		const spineDir = path.join(root, '.spine');
		const leftovers = fs.readdirSync(spineDir).filter((name) => name.includes('.tmp-'));
		assert.deepEqual(leftovers, []);

		const result = readTaskHolds(root);
		assert.deepEqual(
			result.holds?.map((hold) => hold.taskId),
			['SP-1000'],
		);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test('re-holding preserves the original heldAt and updates the reason', () => {
	const root = makeProjectRoot();
	try {
		const first = holdTask(root, 'SP-356', 'device run');
		const second = holdTask(root, 'SP-356', 'device run day 2');
		assert.equal(second.ok, true);
		assert.equal(second.alreadyHeld, true);
		assert.equal(second.heldAt, first.heldAt);
		assert.equal(second.reason, 'device run day 2');
		assert.deepEqual(readTaskHolds(root).holds, [
			{ taskId: 'SP-356', reason: 'device run day 2', heldAt: first.heldAt },
		]);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test('getActiveBatchId reads .spine/batch-state.json and degrades to null', () => {
	const root = makeProjectRoot();
	fs.mkdirSync(path.join(root, '.spine'), { recursive: true });
	try {
		assert.equal(getActiveBatchId(root), null, 'no batch state file');

		fs.writeFileSync(path.join(root, '.spine', 'batch-state.json'), JSON.stringify({ batchId: '  B-1  ' }));
		assert.equal(getActiveBatchId(root), 'B-1', 'trims the batch ID');

		fs.writeFileSync(path.join(root, '.spine', 'batch-state.json'), 'not json');
		assert.equal(getActiveBatchId(root), null, 'malformed batch state → null');

		fs.writeFileSync(path.join(root, '.spine', 'batch-state.json'), JSON.stringify({}));
		assert.equal(getActiveBatchId(root), null, 'batch state without an ID → null');
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test('journalHoldEvent is a no-op without an active batch', () => {
	const root = makeProjectRoot();
	fs.mkdirSync(path.join(root, '.spine'), { recursive: true });
	try {
		const result = journalHoldEvent(root, 'tasks.held', { taskId: 'SP-356', reason: 'device run' });
		assert.deepEqual(result, { journalled: false });
		assert.equal(fs.existsSync(path.join(root, '.spine', 'runtime')), false, 'no runtime dir created');
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});

test('journalHoldEvent appends tasks.held / tasks.released with { taskId, reason }', () => {
	const root = makeProjectRoot();
	fs.mkdirSync(path.join(root, '.spine'), { recursive: true });
	try {
		fs.writeFileSync(
			path.join(root, '.spine', 'batch-state.json'),
			JSON.stringify({ batchId: '20261226T120000-test' }),
		);

		const held = journalHoldEvent(root, 'tasks.held', { taskId: 'SP-356', reason: 'device run' });
		assert.equal(held.journalled, true);

		const released = journalHoldEvent(root, 'tasks.released', { taskId: 'SP-356' });
		assert.equal(released.journalled, true);

		const eventsPath = path.join(
			root,
			'.spine',
			'runtime',
			'20261226T120000-test',
			'journal',
			'events.jsonl',
		);
		const events = fs
			.readFileSync(eventsPath, 'utf-8')
			.trim()
			.split('\n')
			.map((line) => JSON.parse(line));

		assert.deepEqual(
			events.map((event) => event.type),
			['tasks.held', 'tasks.released'],
		);
		assert.deepEqual(events[0].payload, { taskId: 'SP-356', reason: 'device run' });
		assert.equal(events[0].taskId, 'SP-356');
		assert.deepEqual(events[1].payload, { taskId: 'SP-356' });
		assert.equal(events[0].batchId, '20261226T120000-test');
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});
