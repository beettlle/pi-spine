/**
 * Operator task holds (SP-985, partial #469).
 *
 * Holds are operator-local state for stages with no tracker signal (device
 * runs, hardware QA): persisted at `.spine/task-holds.json` (gitignored),
 * written atomically, and read fail-closed — an unreadable or malformed store
 * yields `{ ok: false, error }` so consumers treat holds as *unknown*, never
 * as "no holds" (deny-by-default, OWASP fail-secure).
 *
 * Consumers (planner/batch gating) land in SP-987; this module only stores.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { readBatchStateId } from "../batch/batch-state-io.mjs";
import { appendJournalEvent } from "../batch/journal.mjs";
import { TASK_ID_RE, compareTaskIds } from "./packet/discover.mjs";

/** On-disk schema version for `.spine/task-holds.json`. */
export const TASK_HOLDS_VERSION = 1;

export const TASK_HOLDS_FILENAME = "task-holds.json";

/**
 * @typedef {object} TaskHold
 * @property {string} taskId
 * @property {string} reason
 * @property {string} heldAt ISO timestamp of the original hold
 */

/**
 * @typedef {object} ReadTaskHoldsResult
 * @property {boolean} ok
 * @property {TaskHold[]} [holds] Sorted by task ID; only when `ok`.
 * @property {string} [error] Only when `!ok` (callers fail closed).
 */

/**
 * @typedef {object} HoldTaskResult
 * @property {boolean} ok
 * @property {string} [taskId]
 * @property {string} [reason]
 * @property {string} [heldAt]
 * @property {boolean} [alreadyHeld] True when the task was held before this call.
 * @property {string} [error] Only when `!ok`.
 */

/**
 * @typedef {object} ReleaseTaskResult
 * @property {boolean} ok
 * @property {string} [taskId]
 * @property {boolean} [released] False when the task was not held (not an error).
 * @property {string} [error] Only when `!ok`.
 */

/**
 * @param {string} projectRoot
 * @returns {string}
 */
export function taskHoldsPath(projectRoot) {
	return path.join(projectRoot, ".spine", TASK_HOLDS_FILENAME);
}

/**
 * Validate a parsed `.spine/task-holds.json` document and normalize it to a
 * sorted holds array. Returns null when the document is malformed — callers
 * must treat holds as unknown (fail closed), never as empty.
 *
 * @param {unknown} parsed
 * @returns {TaskHold[] | null}
 */
export function parseTaskHoldsDocument(parsed) {
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
	/** @type {Record<string, unknown>} */
	const doc = /** @type {Record<string, unknown>} */ (parsed);
	if (doc.version !== TASK_HOLDS_VERSION) return null;

	const holdsRecord = doc.holds;
	if (!holdsRecord || typeof holdsRecord !== "object" || Array.isArray(holdsRecord)) return null;

	/** @type {TaskHold[]} */
	const holds = [];
	for (const [taskId, entry] of Object.entries(holdsRecord)) {
		if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
		/** @type {Record<string, unknown>} */
		const hold = /** @type {Record<string, unknown>} */ (entry);
		if (typeof hold.reason !== "string" || typeof hold.heldAt !== "string") return null;
		if (!TASK_ID_RE.test(taskId)) return null;
		holds.push({ taskId, reason: hold.reason, heldAt: hold.heldAt });
	}

	holds.sort((a, b) => compareTaskIds(a.taskId, b.taskId));
	return holds;
}

/**
 * Read task holds. Missing file → `{ ok: true, holds: [] }`; unreadable or
 * malformed → `{ ok: false, error }` (callers fail closed).
 *
 * @param {string} projectRoot
 * @returns {ReadTaskHoldsResult}
 */
export function readTaskHolds(projectRoot) {
	const filePath = taskHoldsPath(projectRoot);

	let raw;
	try {
		raw = fs.readFileSync(filePath, "utf-8");
	} catch (err) {
		if (/** @type {NodeJS.ErrnoException} */ (err)?.code === "ENOENT") {
			return { ok: true, holds: [] };
		}
		const message = err instanceof Error ? err.message : String(err);
		return { ok: false, error: `Cannot read task holds (${filePath}): ${message}` };
	}

	let parsed;
	try {
		parsed = JSON.parse(raw);
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		return { ok: false, error: `Cannot parse task holds (${filePath}): ${message}` };
	}

	const holds = parseTaskHoldsDocument(parsed);
	if (!holds) {
		return {
			ok: false,
			error: `Malformed task holds (${filePath}): expected {"version":${TASK_HOLDS_VERSION},"holds":{"<task ID>":{"reason":string,"heldAt":ISO}}}`,
		};
	}
	return { ok: true, holds };
}

/**
 * Atomically write the holds document (temp file + rename) so readers never
 * observe a partial store.
 *
 * @param {string} projectRoot
 * @param {Record<string, { reason: string, heldAt: string }>} holdsRecord
 * @returns {void}
 */
function writeTaskHoldsRecord(projectRoot, holdsRecord) {
	const filePath = taskHoldsPath(projectRoot);
	const dir = path.dirname(filePath);
	fs.mkdirSync(dir, { recursive: true });

	const doc = { version: TASK_HOLDS_VERSION, holds: holdsRecord };
	const suffix = crypto.randomBytes(6).toString("hex");
	const tmpPath = `${filePath}.tmp-${process.pid}-${suffix}`;
	fs.writeFileSync(tmpPath, `${JSON.stringify(doc, null, "\t")}\n`, "utf-8");
	fs.renameSync(tmpPath, filePath);
}

/**
 * Rebuild the holds record from a successful read, preserving key order.
 *
 * @param {TaskHold[]} holds
 * @returns {Record<string, { reason: string, heldAt: string }>}
 */
function holdsRecordFrom(holds) {
	/** @type {Record<string, { reason: string, heldAt: string }>} */
	const record = {};
	for (const hold of holds) {
		record[hold.taskId] = { reason: hold.reason, heldAt: hold.heldAt };
	}
	return record;
}

/**
 * Validate a task ID against the canonical TASK_ID_RE.
 *
 * @param {unknown} taskId
 * @returns {string | null} Trimmed ID, or null when invalid.
 */
function validateTaskId(taskId) {
	const id = String(taskId ?? "").trim();
	return TASK_ID_RE.test(id) ? id : null;
}

/**
 * Hold a task. Validates the ID (TASK_ID_RE) and requires a non-empty reason.
 * Re-holding a held task updates the reason but preserves the original
 * `heldAt` (the hold started when it was first held).
 *
 * @param {string} projectRoot
 * @param {string} taskId
 * @param {string} reason
 * @returns {HoldTaskResult}
 */
export function holdTask(projectRoot, taskId, reason) {
	const id = validateTaskId(taskId);
	if (!id) {
		return {
			ok: false,
			error: `Invalid task ID: ${String(taskId ?? "(missing)")}. Expected PREFIX-### (e.g. SP-356).`,
		};
	}

	const text = String(reason ?? "").trim();
	if (!text) {
		return { ok: false, error: `A non-empty reason is required to hold ${id} (--reason "<text>").` };
	}

	// Fail closed: never overwrite an unreadable/malformed store.
	const existing = readTaskHolds(projectRoot);
	if (!existing.ok) return { ok: false, error: existing.error };

	const record = holdsRecordFrom(existing.holds ?? []);
	const alreadyHeld = Boolean(record[id]);
	const heldAt = alreadyHeld ? record[id].heldAt : new Date().toISOString();
	record[id] = { reason: text, heldAt };

	writeTaskHoldsRecord(projectRoot, record);
	return { ok: true, taskId: id, reason: text, heldAt, alreadyHeld };
}

/**
 * Release a held task. Releasing a task that is not held is not an error
 * (`released: false`) — the CLI reports "not held" and exits 0.
 *
 * @param {string} projectRoot
 * @param {string} taskId
 * @returns {ReleaseTaskResult}
 */
export function releaseTask(projectRoot, taskId) {
	const id = validateTaskId(taskId);
	if (!id) {
		return {
			ok: false,
			error: `Invalid task ID: ${String(taskId ?? "(missing)")}. Expected PREFIX-### (e.g. SP-356).`,
		};
	}

	// Fail closed: never rewrite a store we cannot fully read.
	const existing = readTaskHolds(projectRoot);
	if (!existing.ok) return { ok: false, error: existing.error };

	const record = holdsRecordFrom(existing.holds ?? []);
	if (!record[id]) return { ok: true, taskId: id, released: false };

	delete record[id];
	writeTaskHoldsRecord(projectRoot, record);
	return { ok: true, taskId: id, released: true };
}

/**
 * Resolve the active batch ID from `.spine/batch-state.json`, or null when
 * there is no active batch (file missing, unreadable, or no batch ID). A
 * malformed batch state degrades to file-only holds, never blocks them.
 *
 * @param {string} projectRoot
 * @returns {string | null}
 */
export function getActiveBatchId(projectRoot) {
	const statePath = path.join(projectRoot, ".spine", "batch-state.json");

	let parsed;
	try {
		parsed = JSON.parse(fs.readFileSync(statePath, "utf-8"));
	} catch {
		return null;
	}

	return readBatchStateId(parsed) || null;
}

/**
 * Append a hold/release event to the active batch journal. No active batch →
 * no-op (file-only holds). Journal failures are returned, not thrown, so the
 * already-applied hold/release is not masked by an observability error.
 *
 * @param {string} projectRoot
 * @param {"tasks.held" | "tasks.released"} type
 * @param {{ taskId: string, reason?: string }} payload
 * @returns {{ journalled: boolean, error?: string }}
 */
export function journalHoldEvent(projectRoot, type, payload) {
	const batchId = getActiveBatchId(projectRoot);
	if (!batchId) return { journalled: false };

	try {
		appendJournalEvent(projectRoot, batchId, type, {
			taskId: payload.taskId,
			payload: { taskId: payload.taskId, ...(payload.reason ? { reason: payload.reason } : {}) },
		});
		return { journalled: true };
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		return { journalled: false, error: message };
	}
}
