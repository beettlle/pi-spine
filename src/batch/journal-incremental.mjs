/**
 * Incremental journal reader (SP-1017, partial #312).
 *
 * `readJournalEvents` re-reads and re-checksums the whole journal on every
 * call, so per-tick cost grows with total journal size. This leaf keeps
 * per-file state — consumed byte offset, consumed line count, buffered
 * torn-tail bytes, parsed events — and parses only the bytes appended since
 * the previous read. A full re-read happens only when the file is missing,
 * shrinks below the consumed offset (truncation), its inode changes
 * (rotation), or the leading bytes no longer match the cached prefix
 * (same-inode replacement after unlink+recreate on Linux).
 *
 * Chunk parsing reuses `parseJournalLines` from journal.mjs, so per-line
 * semantics (checksum verification, torn-line skipping, legacy
 * normalization) are identical to a full `readJournalEvents` read; tests
 * assert event parity across appends, truncation, and rotation.
 *
 * Not wired into reconcile or the supervisor tick — that is SP-1018.
 */

import fs from "node:fs";
import { journalPath, parseJournalLines } from "./journal.mjs";

const NEWLINE_BYTE = 0x0a;
/** Bytes of the file head cached to detect replacement when inode is reused. */
const PREFIX_BYTES = 256;

/**
 * Per-file incremental reader state.
 *
 * `byteOffset` is the next file byte to read. It is either 0, a line
 * boundary, or (after a full re-read that consumed a torn tail) the position
 * just past the consumed fragment. `partial` holds bytes of a trailing line
 * whose terminating newline has not been read yet; those bytes stay
 * unparsed until the line completes. `lineCount` counts newline bytes
 * consumed so far and serves as the 1-based line-number base for
 * skipped-line metadata.
 *
 * @typedef {object} IncrementalJournalState
 * @property {number} byteOffset Next byte offset to read from.
 * @property {Buffer} partial Unconsumed trailing bytes of an unterminated line.
 * @property {number} lineCount Number of newline-terminated lines consumed.
 * @property {number} dev Device id at last read (rotation detection).
 * @property {number} ino Inode number at last read (rotation detection).
 * @property {Buffer} prefix Leading file bytes at last full identity snapshot.
 * @property {object[]} events Parsed normalized events, in journal order.
 * @property {Array<{ lineNumber: number, byteOffset: number, reason: string }>} skippedLines File-absolute skipped-line metadata.
 * @property {number} bytesParsed Cumulative bytes passed through parseJournalLines.
 */

/** @type {Map<string, IncrementalJournalState>} */
const _readers = new Map();

/**
 * @param {string} filePath
 * @returns {fs.Stats|null} null when the file is missing or unreadable.
 */
function statOrNull(filePath) {
	try {
		return fs.statSync(filePath);
	} catch {
		return null;
	}
}

/**
 * @param {string} content
 * @returns {number} Number of newline bytes in content (= terminated lines).
 */
function countNewlines(content) {
	return content.split("\n").length - 1;
}

/**
 * Read up to PREFIX_BYTES from the start of the file. Used to detect
 * replacement when unlink+recreate reuses the same inode.
 *
 * @param {string} filePath
 * @param {number} size
 * @returns {Buffer}
 */
function readFilePrefix(filePath, size) {
	const want = Math.min(PREFIX_BYTES, size);
	if (want <= 0) return Buffer.alloc(0);
	const buf = Buffer.alloc(want);
	let total = 0;
	const fd = fs.openSync(filePath, "r");
	try {
		while (total < want) {
			const read = fs.readSync(fd, buf, total, want - total, total);
			if (read <= 0) break;
			total += read;
		}
	} finally {
		fs.closeSync(fd);
	}
	return buf.subarray(0, total);
}

/**
 * Build fresh state from a full file read. Used for the first read of a
 * file, after truncation, and after rotation. A torn tail (unterminated
 * trailing line) is consumed and skipped here, exactly as a full
 * `readJournalEvents` read would skip it.
 *
 * @param {string} filePath
 * @param {fs.Stats} stat
 * @returns {IncrementalJournalState|null} null when the file vanished mid-read.
 * @throws When the read fails for a reason other than ENOENT.
 */
function fullReadState(filePath, stat) {
	let content;
	try {
		content = fs.readFileSync(filePath, "utf-8");
	} catch (error) {
		if (/** @type {NodeJS.ErrnoException} */ (error).code === "ENOENT") return null;
		throw error;
	}
	const { events, skippedLines } = parseJournalLines(content);
	return {
		byteOffset: stat.size,
		partial: Buffer.alloc(0),
		lineCount: countNewlines(content),
		dev: stat.dev,
		ino: stat.ino,
		prefix: Buffer.from(content, "utf-8").subarray(
			0,
			Math.min(PREFIX_BYTES, Buffer.byteLength(content, "utf-8")),
		),
		events,
		skippedLines,
		bytesParsed: Buffer.byteLength(content, "utf-8"),
	};
}

/**
 * Store state and return a shallow copy of its events. Event objects are
 * shared between calls (do not mutate them) — the same contract as
 * `readJournalEventsCached`; the array itself is fresh per call, matching
 * `readJournalEvents`.
 *
 * @param {string} filePath
 * @param {IncrementalJournalState} state
 * @returns {object[]}
 */
function setStateAndReturn(filePath, state) {
	_readers.set(filePath, state);
	return state.events.slice();
}

/**
 * Incrementally read one journal file: parse only bytes appended since the
 * previous call. Returns the same normalized events a full
 * `readJournalEvents` read of the same path returns, with these recovery
 * rules:
 *
 * - file missing → state reset, `[]` (matches `readJournalEvents`)
 * - file shrank below the consumed offset (truncation) → full re-read
 * - file inode changed at the same path (rotation) → full re-read
 * - leading bytes differ from the cached prefix (same-inode replace) → full re-read
 * - trailing line without a newline (torn tail) → buffered unparsed until
 *   the line completes; events stay identical to a full read either way
 *
 * @param {string} filePath Journal file path.
 * @returns {object[]} Normalized events in journal order.
 * @throws When reading fails for a reason other than ENOENT.
 */
export function readJournalFileIncremental(filePath) {
	const stat = statOrNull(filePath);
	if (!stat) {
		_readers.delete(filePath);
		return [];
	}

	const prior = _readers.get(filePath);
	const inodeRotated = prior != null && (prior.dev !== stat.dev || prior.ino !== stat.ino);
	const consumed = prior != null ? prior.byteOffset + prior.partial.length : 0;
	const shrunk = prior != null && stat.size < consumed;
	// Prefix compare catches Linux unlink+recreate that reuses the inode while
	// growing the file, which neither the inode nor shrink rules would see.
	let prefixRotated = false;
	if (prior != null && !inodeRotated && !shrunk && prior.prefix.length > 0) {
		const currentPrefix = readFilePrefix(filePath, stat.size);
		const compareLen = Math.min(prior.prefix.length, currentPrefix.length);
		prefixRotated =
			compareLen === 0 ||
			!prior.prefix.subarray(0, compareLen).equals(currentPrefix.subarray(0, compareLen));
	}

	if (prior == null || inodeRotated || shrunk || prefixRotated) {
		const state = fullReadState(filePath, stat);
		if (state == null) {
			_readers.delete(filePath);
			return [];
		}
		return setStateAndReturn(filePath, state);
	}

	// No new bytes: nothing to parse (covers both a clean boundary and a
	// still-unterminated torn tail).
	if (stat.size === consumed) return prior.events.slice();

	// Read only the new bytes [consumed, stat.size) from the last-good offset.
	const wanted = stat.size - consumed;
	const fresh = Buffer.alloc(wanted);
	let total = 0;
	const fd = fs.openSync(filePath, "r");
	try {
		while (total < wanted) {
			const read = fs.readSync(fd, fresh, total, wanted - total, consumed + total);
			if (read <= 0) break;
			total += read;
		}
	} finally {
		fs.closeSync(fd);
	}

	if (total < wanted) {
		// File shrank between stat and read — fall back to a full re-read.
		const current = statOrNull(filePath);
		if (current == null) {
			_readers.delete(filePath);
			return [];
		}
		const state = fullReadState(filePath, current);
		if (state == null) {
			_readers.delete(filePath);
			return [];
		}
		return setStateAndReturn(filePath, state);
	}

	const combined = prior.partial.length === 0 ? fresh : Buffer.concat([prior.partial, fresh]);
	const newline = combined.lastIndexOf(NEWLINE_BYTE);

	if (newline === -1) {
		// No complete line yet — keep buffering; parsed events unchanged.
		prior.partial = Buffer.from(combined);
		return prior.events.slice();
	}

	const complete = combined.subarray(0, newline + 1);
	prior.partial = Buffer.from(combined.subarray(newline + 1));

	const chunk = complete.toString("utf-8");
	const { events: freshEvents, skippedLines: freshSkipped } = parseJournalLines(chunk);
	for (const event of freshEvents) prior.events.push(event);
	for (const skipped of freshSkipped) {
		prior.skippedLines.push({
			lineNumber: prior.lineCount + skipped.lineNumber,
			byteOffset: prior.byteOffset + skipped.byteOffset,
			reason: skipped.reason,
		});
	}
	prior.byteOffset += complete.length;
	prior.lineCount += countNewlines(chunk);
	prior.bytesParsed += complete.length;
	prior.dev = stat.dev;
	prior.ino = stat.ino;

	return prior.events.slice();
}

/**
 * Incremental variant of `readJournalEvents` keyed by journal file path.
 * Same return contract: normalized events in journal order, `[]` when the
 * journal is missing. Per-tick parse cost tracks appended bytes, not total
 * journal size.
 *
 * @param {string} projectRoot
 * @param {string} batchId
 * @returns {object[]}
 */
export function readJournalEventsIncremental(projectRoot, batchId) {
	return readJournalFileIncremental(journalPath(projectRoot, batchId));
}

/**
 * Snapshot of the incremental reader state for a journal file. Observability
 * surface (used by tests to assert parse cost tracks new bytes and by
 * diagnosis surfaces to inspect consumed offsets).
 *
 * @param {string} filePath
 * @returns {{ byteOffset: number, bufferedBytes: number, lineCount: number, eventCount: number, skippedLines: Array<{ lineNumber: number, byteOffset: number, reason: string }>, bytesParsed: number } | null}
 *   null when the file has no incremental reader state yet.
 */
export function getIncrementalJournalState(filePath) {
	const state = _readers.get(filePath);
	if (!state) return null;
	return {
		byteOffset: state.byteOffset,
		bufferedBytes: state.partial.length,
		lineCount: state.lineCount,
		eventCount: state.events.length,
		skippedLines: state.skippedLines.slice(),
		bytesParsed: state.bytesParsed,
	};
}

/**
 * Clear incremental reader state. Useful for test isolation and for callers
 * that know a journal was rewritten in place.
 *
 * @param {string} [filePath] Clear one journal file when given; otherwise clear all.
 */
export function clearIncrementalJournalCache(filePath) {
	if (filePath) _readers.delete(filePath);
	else _readers.clear();
}
