import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import test from "node:test";
import {
	appendJournalEvent,
	journalPath,
	parseJournalLines,
	readJournalEvents,
} from "../../src/batch/journal.mjs";
import { computeJournalChecksum } from "../../src/batch/journal-checksum.mjs";
import {
	clearIncrementalJournalCache,
	getIncrementalJournalState,
	readJournalEventsIncremental,
	readJournalFileIncremental,
} from "../../src/batch/journal-incremental.mjs";

const BATCH_ID = "20260703T120000";

/**
 * Fresh temp project root per test; cache cleared around each so per-file
 * state never leaks across tests.
 */
async function withRoot(run) {
	const root = await mkdtemp(path.join(os.tmpdir(), "spine-jincr-"));
	try {
		await run(root);
	} finally {
		clearIncrementalJournalCache();
		await rm(root, { recursive: true, force: true });
	}
}

/** Parity: incremental read matches a full readJournalEvents of the same file. */
function assertParity(root, batchId = BATCH_ID) {
	const incremental = readJournalEventsIncremental(root, batchId);
	const full = readJournalEvents(root, batchId);
	assert.deepStrictEqual(
		incremental,
		full,
		"incremental events must match a full readJournalEvents",
	);
	return incremental;
}

/** Append a raw byte fragment to the journal file without going through appendJournalEvent. */
function rawAppend(filePath, data) {
	fs.appendFileSync(filePath, Buffer.isBuffer(data) ? data : Buffer.from(data, "utf-8"));
}

test("incremental read matches full readJournalEvents across appends", async () => {
	await withRoot(async (root) => {
		assert.deepEqual(readJournalEventsIncremental(root, BATCH_ID), []);
		assert.equal(getIncrementalJournalState(journalPath(root, BATCH_ID)), null);

		appendJournalEvent(root, BATCH_ID, "batch.started", { baseBranch: "main" });
		let events = assertParity(root);
		assert.equal(events.length, 1);

		appendJournalEvent(root, BATCH_ID, "task.started", { taskId: "SP-001" });
		appendJournalEvent(root, BATCH_ID, "lane.progress_snapshot", { dirtyPathCount: 2 });
		events = assertParity(root);
		assert.equal(events.length, 3);
		assert.equal(events[1].type, "task.started");
	});
});

test("per-tick parse cost tracks new bytes, not total journal size", async () => {
	await withRoot(async (root) => {
		const filePath = journalPath(root, BATCH_ID);
		appendJournalEvent(root, BATCH_ID, "batch.started", { baseBranch: "main" });
		appendJournalEvent(root, BATCH_ID, "task.started", { taskId: "SP-001" });

		assertParity(root);
		const first = getIncrementalJournalState(filePath);
		assert.equal(first.bytesParsed, fs.statSync(filePath).size);

		// Read again without growth: no bytes parsed, same events.
		assertParity(root);
		const idle = getIncrementalJournalState(filePath);
		assert.equal(idle.bytesParsed, first.bytesParsed);
		assert.equal(idle.byteOffset, fs.statSync(filePath).size);

		// Each append adds exactly its own bytes to the parse cost. A reader
		// that re-parsed the whole journal per tick would accumulate the sum
		// of all cumulative sizes and overshoot the final size.
		for (let i = 0; i < 3; i += 1) {
			appendJournalEvent(root, BATCH_ID, "task.completed", { taskId: `SP-00${i}` });
			assertParity(root);
			const state = getIncrementalJournalState(filePath);
			assert.equal(state.bytesParsed, fs.statSync(filePath).size);
			assert.equal(state.byteOffset, fs.statSync(filePath).size);
			assert.equal(state.bufferedBytes, 0);
		}
	});
});

test("full re-read on truncation restores parity", async () => {
	await withRoot(async (root) => {
		const filePath = journalPath(root, BATCH_ID);
		for (let i = 0; i < 4; i += 1) {
			appendJournalEvent(root, BATCH_ID, "task.started", { taskId: `SP-00${i}` });
		}
		assertParity(root);

		// Truncate in place to the first two lines.
		const lines = fs.readFileSync(filePath, "utf-8").split("\n").filter(Boolean);
		fs.writeFileSync(filePath, `${lines.slice(0, 2).join("\n")}\n`);

		const events = assertParity(root);
		assert.equal(events.length, 2);
		const state = getIncrementalJournalState(filePath);
		assert.equal(state.byteOffset, fs.statSync(filePath).size);
		assert.equal(state.eventCount, 2);
	});
});

test("full re-read on inode change (rotation) restores parity", async () => {
	await withRoot(async (root) => {
		const filePath = journalPath(root, BATCH_ID);
		appendJournalEvent(root, BATCH_ID, "batch.started", { baseBranch: "main" });
		appendJournalEvent(root, BATCH_ID, "task.started", { taskId: "SP-001" });
		assertParity(root);

		// Rotate: replace the file with a larger journal. Linux overlay/ext4
		// can reuse the inode after unlink+recreate, so detection cannot
		// require inode inequality; prefix mismatch must also force a re-read.
		fs.unlinkSync(filePath);
		for (let i = 0; i < 4; i += 1) {
			appendJournalEvent(root, BATCH_ID, "task.started", { taskId: `R-${i}` });
		}

		const events = assertParity(root);
		assert.equal(events.length, 4);
		assert.equal(events[0].taskId, "R-0");
		assert.equal(getIncrementalJournalState(filePath).eventCount, 4);
	});
});

test("full re-read on same-inode rewrite restores parity", async () => {
	await withRoot(async (root) => {
		const filePath = journalPath(root, BATCH_ID);
		appendJournalEvent(root, BATCH_ID, "batch.started", { baseBranch: "main" });
		appendJournalEvent(root, BATCH_ID, "task.started", { taskId: "SP-001" });
		assertParity(root);
		const inoBefore = fs.statSync(filePath).ino;

		const replacementId = "20260703T120099";
		for (let i = 0; i < 4; i += 1) {
			appendJournalEvent(root, replacementId, "task.started", { taskId: `R-${i}` });
		}
		fs.writeFileSync(filePath, fs.readFileSync(journalPath(root, replacementId)));
		assert.equal(fs.statSync(filePath).ino, inoBefore);

		const events = assertParity(root);
		assert.equal(events.length, 4);
		assert.equal(events[0].taskId, "R-0");
		assert.equal(getIncrementalJournalState(filePath).eventCount, 4);
	});
});

test("missing journal returns empty and resets state; recreate re-reads fully", async () => {
	await withRoot(async (root) => {
		const filePath = journalPath(root, BATCH_ID);
		appendJournalEvent(root, BATCH_ID, "batch.started", { baseBranch: "main" });
		assertParity(root);
		assert.ok(getIncrementalJournalState(filePath));

		fs.rmSync(filePath);
		assert.deepEqual(readJournalEventsIncremental(root, BATCH_ID), []);
		assert.equal(getIncrementalJournalState(filePath), null);

		appendJournalEvent(root, BATCH_ID, "task.started", { taskId: "SP-002" });
		const events = assertParity(root);
		assert.equal(events.length, 1);
		assert.equal(events[0].type, "task.started");
	});
});

test("torn tail is buffered without parsing; parity holds before and after completion", async () => {
	await withRoot(async (root) => {
		const filePath = journalPath(root, BATCH_ID);
		appendJournalEvent(root, BATCH_ID, "batch.started", { baseBranch: "main" });
		appendJournalEvent(root, BATCH_ID, "task.started", { taskId: "SP-001" });
		assertParity(root);

		// Simulate a torn write: an unterminated fragment of a JSON line.
		rawAppend(filePath, '{"schemaVersion":1,"type":"task.star');

		let events = assertParity(root);
		assert.equal(events.length, 2);
		const state = getIncrementalJournalState(filePath);
		assert.equal(state.bufferedBytes, Buffer.byteLength('{"schemaVersion":1,"type":"task.star'));
		assert.equal(state.bytesParsed, getIncrementalJournalState(filePath).bytesParsed);

		// appendJournalEvent isolates the torn tail (newline first), so the
		// fragment stays skipped and the new event lands on a fresh line.
		appendJournalEvent(root, BATCH_ID, "task.completed", { taskId: "SP-001" });
		events = assertParity(root);
		assert.equal(events.length, 3);
		assert.equal(events[2].type, "task.completed");
		assert.equal(getIncrementalJournalState(filePath).bufferedBytes, 0);
	});
});

test("partial line completed across reads parses once, including mid-codepoint splits", async () => {
	await withRoot(async (root) => {
		const filePath = journalPath(root, BATCH_ID);
		appendJournalEvent(root, BATCH_ID, "batch.started", { baseBranch: "main" });
		assertParity(root);

		// Build a valid checksummed event and split its line bytes mid-line,
		// deliberately inside a multi-byte UTF-8 codepoint.
		const entry = {
			schemaVersion: 1,
			eventId: "incr-1",
			type: "task.started",
			timestamp: "2026-07-03T12:00:00.000Z",
			batchId: BATCH_ID,
			payload: { taskId: "SP-9", note: "héllo 🎉 split" },
		};
		entry.checksum = computeJournalChecksum(entry);
		const lineBytes = Buffer.from(`${JSON.stringify(entry)}\n`, "utf-8");
		const emojiOffset = lineBytes.indexOf(Buffer.from("🎉", "utf-8"));
		assert.ok(emojiOffset > 0);
		const split = emojiOffset + 2; // continuation byte of the 4-byte sequence

		rawAppend(filePath, lineBytes.subarray(0, split));
		let events = assertParity(root); // full read skips the torn fragment
		assert.equal(events.length, 1);
		assert.ok(getIncrementalJournalState(filePath).bufferedBytes > 0);

		rawAppend(filePath, lineBytes.subarray(split));
		events = assertParity(root); // now the complete line parses in both
		assert.equal(events.length, 2);
		assert.equal(events[1].payload.note, "héllo 🎉 split");
		assert.equal(events[1].checksum, entry.checksum);
	});
});

test("corrupt lines are skipped identically with file-absolute skipped-line metadata", async () => {
	await withRoot(async (root) => {
		const filePath = journalPath(root, BATCH_ID);
		appendJournalEvent(root, BATCH_ID, "batch.started", { baseBranch: "main" });
		appendJournalEvent(root, BATCH_ID, "task.started", { taskId: "SP-001" });
		assertParity(root);

		// Garbage line (json_parse_error) and a checksum-tampered line
		// (checksum_mismatch) appended raw after the first read.
		rawAppend(filePath, "not-json\n");
		const tampered = JSON.parse(fs.readFileSync(filePath, "utf-8").split("\n")[0]);
		tampered.checksum = "0".repeat(64);
		rawAppend(filePath, `${JSON.stringify(tampered)}\n`);

		let events = assertParity(root);
		assert.equal(events.length, 2, "corrupt lines must not surface as events");

		appendJournalEvent(root, BATCH_ID, "task.completed", { taskId: "SP-001" });
		events = assertParity(root);
		assert.equal(events.length, 3);

		// Skipped-line metadata must match a full-content parse byte for byte.
		const state = getIncrementalJournalState(filePath);
		const expected = parseJournalLines(fs.readFileSync(filePath, "utf-8")).skippedLines;
		assert.deepStrictEqual(state.skippedLines, expected);
		assert.equal(state.skippedLines.length, 2);
	});
});

test("legacy lines without checksum normalize identically, including across chunk boundaries", async () => {
	await withRoot(async (root) => {
		const filePath = journalPath(root, BATCH_ID);
		appendJournalEvent(root, BATCH_ID, "batch.started", { baseBranch: "main" });
		assertParity(root);

		// Legacy line: numeric timestamp, no schemaVersion/checksum.
		const legacy = JSON.stringify({
			type: "task.started",
			batchId: BATCH_ID,
			timestamp: 1751544000000,
			baseBranch: "main",
		});
		const lineBytes = Buffer.from(`${legacy}\n`, "utf-8");
		const split = Math.floor(lineBytes.length / 2);
		rawAppend(filePath, lineBytes.subarray(0, split));
		assertParity(root);
		rawAppend(filePath, lineBytes.subarray(split));

		const events = assertParity(root);
		assert.equal(events.length, 2);
		assert.equal(events[1]._legacy, true);
		assert.equal(events[1].timestamp, new Date(1751544000000).toISOString());
		assert.equal(events[1].payload.baseBranch, "main");
	});
});

test("state is isolated per journal file path", async () => {
	await withRoot(async (root) => {
		const fileA = journalPath(root, "batch-a");
		const fileB = journalPath(root, "batch-b");
		appendJournalEvent(root, "batch-a", "batch.started", { baseBranch: "main" });
		appendJournalEvent(root, "batch-b", "batch.started", { baseBranch: "dev" });
		assertParity(root, "batch-a");
		assertParity(root, "batch-b");

		appendJournalEvent(root, "batch-a", "task.started", { taskId: "A-1" });
		const a = assertParity(root, "batch-a");
		assert.equal(a.length, 2);
		const aState = getIncrementalJournalState(fileA);
		assert.equal(aState.byteOffset, fs.statSync(fileA).size);

		// B unchanged: no bytes parsed, same events.
		const bBefore = getIncrementalJournalState(fileB);
		const b = assertParity(root, "batch-b");
		assert.equal(b.length, 1);
		const bAfter = getIncrementalJournalState(fileB);
		assert.equal(bAfter.bytesParsed, bBefore.bytesParsed);
		assert.equal(bAfter.eventCount, 1);
	});
});

test("clearIncrementalJournalCache forces a full re-parse (scoped and global)", async () => {
	await withRoot(async (root) => {
		const fileA = journalPath(root, "batch-a");
		const fileB = journalPath(root, "batch-b");
		appendJournalEvent(root, "batch-a", "batch.started", { baseBranch: "main" });
		appendJournalEvent(root, "batch-b", "batch.started", { baseBranch: "dev" });
		assertParity(root, "batch-a");
		assertParity(root, "batch-b");

		// Scoped clear: only batch-a state is dropped.
		clearIncrementalJournalCache(fileA);
		assert.equal(getIncrementalJournalState(fileA), null);
		const bBefore = getIncrementalJournalState(fileB).bytesParsed;
		assertParity(root, "batch-a");
		assertParity(root, "batch-b");
		const aAfter = getIncrementalJournalState(fileA);
		assert.equal(aAfter.bytesParsed, fs.statSync(fileA).size);
		assert.equal(getIncrementalJournalState(fileB).bytesParsed, bBefore);

		// Global clear: both reset; next reads are full parses again.
		clearIncrementalJournalCache();
		assert.equal(getIncrementalJournalState(fileA), null);
		assert.equal(getIncrementalJournalState(fileB), null);
		assertParity(root, "batch-a");
		assertParity(root, "batch-b");
	});
});

test("empty journal file matches a full read", async () => {
	await withRoot(async (root) => {
		const filePath = journalPath(root, BATCH_ID);
		fs.mkdirSync(path.dirname(filePath), { recursive: true });
		fs.writeFileSync(filePath, "");

		assert.deepEqual(readJournalEventsIncremental(root, BATCH_ID), []);
		assertParity(root);

		appendJournalEvent(root, BATCH_ID, "batch.started", { baseBranch: "main" });
		const events = assertParity(root);
		assert.equal(events.length, 1);
	});
});

test("readJournalFileIncremental mirrors readJournalEvents on a direct path", async () => {
	await withRoot(async (root) => {
		const filePath = journalPath(root, BATCH_ID);
		appendJournalEvent(root, BATCH_ID, "batch.started", { baseBranch: "main" });

		const incremental = readJournalFileIncremental(filePath);
		const full = readJournalEvents(root, BATCH_ID);
		assert.deepStrictEqual(incremental, full);
		assert.equal(getIncrementalJournalState(filePath).byteOffset, fs.statSync(filePath).size);
	});
});
