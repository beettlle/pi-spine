// @ts-nocheck
/**
 * Append-only orchestration journal (FR-JRN, PRD §11).
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
	appendJsonlLineSync,
	computeJournalChecksum,
	verifyJournalChecksum,
} from "./journal-checksum.mjs";
import { capPayloadBytes, redactSecretsDeep } from "../util/secret-redact.mjs";

export { verifyJournalChecksum };

export const JOURNAL_SCHEMA_VERSION = 1;
export const MAX_PAYLOAD_BYTES = 32 * 1024;

/**
 * Batch-state fields rebuildable from journal without cache seed (FR-SHIP-10, PRD §11.4 v2.2).
 * Other schema fields (e.g. taskFolder, resilience) may still fall back to cache or filesystem.
 */
export const JOURNAL_DERIVED_STRUCTURAL_FIELDS = Object.freeze([
	"batchId",
	"baseBranch",
	"orchBranch",
	"startedAt",
	"wavePlan",
	"totalWaves",
	"lanes",
	"tasks",
	"segments",
	"totalTasks",
	"mergeResults",
]);

/** Journal event types scanned when deriving structural batch-state rows. */
export const STRUCTURAL_JOURNAL_EVENT_TYPES = Object.freeze(
	new Set([
		"batch.started",
		"batch.resumed",
		"lane.provisioned",
		"lane.tasks_serialized",
		"task.started",
		"task.skipped_done_on_disk",
		"batch.merge_started",
		"batch.merge_completed",
		"lane.committed",
	]),
);

const META_KEYS = new Set(["correlationId", "laneId", "laneNumber", "taskId", "payload", "fsync"]);

/**
 * @param {string} projectRoot
 * @param {string} batchId
 */
export function journalPath(projectRoot, batchId) {
	return path.join(projectRoot, ".spine", "runtime", batchId, "journal", "events.jsonl");
}

/**
 * Redact secrets in a journal payload via the shared policy (SP-716):
 * denylisted keys are masked and string values are scanned for
 * value-shaped secrets (sk-, ghp_, bearer, connection strings, ...).
 *
 * @param {unknown} value
 * @returns {unknown}
 */
export function redactSecrets(value) {
	return redactSecretsDeep(value);
}

/**
 * Cap payload size by UTF-8 bytes (SP-716).
 *
 * @param {Record<string, unknown>} payload
 */
export function capPayloadSize(payload) {
	return capPayloadBytes(payload, MAX_PAYLOAD_BYTES);
}

/**
 * @param {Record<string, unknown>} options
 */
function extractPayload(options) {
	if (options.payload && typeof options.payload === "object" && !Array.isArray(options.payload)) {
		return { .../** @type {Record<string, unknown>} */ (options.payload) };
	}

	/** @type {Record<string, unknown>} */
	const payload = {};
	for (const [key, value] of Object.entries(options)) {
		if (!META_KEYS.has(key)) payload[key] = value;
	}
	return payload;
}

/**
 * @param {Record<string, unknown>} options
 */
function resolveLaneId(options) {
	if (typeof options.laneId === "string" && options.laneId) return options.laneId;
	if (options.laneNumber != null) return `lane-${options.laneNumber}`;
	return undefined;
}

/**
 * @param {object} line
 * @returns {object}
 */
export function normalizeJournalEvent(line) {
	if (!line || typeof line !== "object") return line;

	if (line.schemaVersion === JOURNAL_SCHEMA_VERSION) {
		return line;
	}

	/** @type {Record<string, unknown>} */
	const legacy = /** @type {Record<string, unknown>} */ (line);
	const { type, batchId, timestamp, correlationId, laneId, taskId, ...rest } = legacy;

	let isoTimestamp;
	if (typeof timestamp === "number") {
		isoTimestamp = new Date(timestamp).toISOString();
	} else if (typeof timestamp === "string") {
		isoTimestamp = timestamp;
	} else {
		isoTimestamp = new Date().toISOString();
	}

	return {
		schemaVersion: JOURNAL_SCHEMA_VERSION,
		eventId: typeof legacy.eventId === "string" ? legacy.eventId : `legacy-${isoTimestamp}`,
		type,
		timestamp: isoTimestamp,
		batchId,
		correlationId: typeof correlationId === "string" ? correlationId : undefined,
		laneId: typeof laneId === "string" ? laneId : resolveLaneId(legacy),
		taskId: typeof taskId === "string" ? taskId : undefined,
		payload: rest,
		_legacy: true,
	};
}

/**
 * @param {string} projectRoot
 * @param {string} batchId
 * @param {string} type
 * @param {Record<string, unknown>} [options]
 */
export function appendJournalEvent(projectRoot, batchId, type, options = {}) {
	const filePath = journalPath(projectRoot, batchId);

	const rawPayload = extractPayload(options);
	const payload = capPayloadSize(redactSecrets(rawPayload));

	const entry = {
		schemaVersion: JOURNAL_SCHEMA_VERSION,
		eventId: crypto.randomUUID(),
		type,
		timestamp: new Date().toISOString(),
		batchId,
		payload,
	};

	const correlationId = options.correlationId;
	if (typeof correlationId === "string" && correlationId) {
		entry.correlationId = correlationId;
	}

	const laneId = resolveLaneId(options);
	if (laneId) entry.laneId = laneId;

	const taskId = options.taskId;
	if (typeof taskId === "string" && taskId) entry.taskId = taskId;

	// checksum: SHA-256 hex of the canonical JSON of the entry without this
	// field. Added last so readers recompute by stripping `checksum` and
	// re-stringifying; absent on legacy lines.
	entry.checksum = computeJournalChecksum(entry);

	const line = `${JSON.stringify(entry)}\n`;

	// In-process serialization: appendJsonlLineSync is fully synchronous, so
	// concurrent event-loop callers cannot interleave partial jsonl lines.
	appendJsonlLineSync(filePath, line, { fsync: options.fsync !== false });
	return entry;
}

/**
 * @param {string} projectRoot
 * @param {string} batchId
 * @param {{ handoffPath: string, diagnosis: string, batchId?: string }} payload
 */
export function recordHandoffWritten(projectRoot, batchId, payload) {
	return appendJournalEvent(projectRoot, batchId, "handoff.written", payload);
}

/**
 * @param {string} projectRoot
 * @param {string} batchId
 * @returns {string|null} Raw jsonl journal content, or null when the file is missing.
 */
export function exportJournalJsonl(projectRoot, batchId) {
	const filePath = journalPath(projectRoot, batchId);
	if (!fs.existsSync(filePath)) return null;
	return fs.readFileSync(filePath, "utf-8");
}

/**
 * Parse jsonl journal content into normalized events, tolerating torn lines.
 * Each line is parsed in its own try/catch: a line that fails JSON.parse
 * (torn write from a crash or disk-full) or whose present checksum mismatches
 * is skipped (fail-closed per-line) without discarding the rest of the file;
 * legacy lines without checksum load as-is. Alongside the events, returns
 * skipped-line metadata (1-based lineNumber, byteOffset, reason) so diagnosis
 * surfaces can report corruption instead of losing every valid event.
 * @param {string} content Raw jsonl content.
 * @returns {{ events: object[], skippedLines: Array<{ lineNumber: number, byteOffset: number, reason: string }> }}
 */
export function parseJournalLines(content) {
	/** @type {object[]} */
	const events = [];
	/** @type {Array<{ lineNumber: number, byteOffset: number, reason: string }>} */
	const skippedLines = [];
	let byteOffset = 0;
	for (const [index, line] of content.split("\n").entries()) {
		if (line) {
			try {
				const parsed = JSON.parse(line);
				if (verifyJournalChecksum(parsed)) {
					events.push(normalizeJournalEvent(parsed));
				} else {
					skippedLines.push({ lineNumber: index + 1, byteOffset, reason: "checksum_mismatch" });
				}
			} catch {
				skippedLines.push({ lineNumber: index + 1, byteOffset, reason: "json_parse_error" });
			}
		}
		byteOffset += Buffer.byteLength(line, "utf-8") + 1;
	}
	return { events, skippedLines };
}

/**
 * @param {string} projectRoot
 * @param {string} batchId
 * @returns {object[]}
 */
export function readJournalEvents(projectRoot, batchId) {
	const filePath = journalPath(projectRoot, batchId);
	if (!fs.existsSync(filePath)) return [];

	return parseJournalLines(fs.readFileSync(filePath, "utf-8")).events;
}

/**
 * Module-level mtime-keyed journal read cache.
 * Shared across collectProgressSignals, attached milestone reporter, and dashboard snapshot.
 * @type {{ filePath: string | null, mtimeMs: number | null, events: object[] }}
 */
const _journalCache = { filePath: null, mtimeMs: null, events: [] };

/**
 * Read journal events with mtime-based cache invalidation.
 * Returns cached events when the journal file mtime has not changed, avoiding
 * redundant disk reads during idle orchestrator monitoring loops.
 *
 * @param {string} projectRoot
 * @param {string} batchId
 * @returns {object[]}
 */
export function readJournalEventsCached(projectRoot, batchId) {
	const filePath = journalPath(projectRoot, batchId);
	if (!fs.existsSync(filePath)) {
		_journalCache.filePath = null;
		_journalCache.mtimeMs = null;
		_journalCache.events = [];
		return [];
	}

	const stat = fs.statSync(filePath);
	if (filePath === _journalCache.filePath && stat.mtimeMs === _journalCache.mtimeMs) {
		return _journalCache.events;
	}

	const events = parseJournalLines(fs.readFileSync(filePath, "utf-8")).events;

	_journalCache.filePath = filePath;
	_journalCache.mtimeMs = stat.mtimeMs;
	_journalCache.events = events;

	return events;
}

/** Clear the journal read cache. Useful for test isolation. */
export function clearJournalCache() {
	_journalCache.filePath = null;
	_journalCache.mtimeMs = null;
	_journalCache.events = [];
}

/**
 * Invalidate the journal cache for a specific file path.
 * Forces the next readJournalEventsCached call to re-read from disk.
 *
 * @param {string} [filePath] If provided, only invalidate when matching. Otherwise clears unconditionally.
 */
export function invalidateJournalCache(filePath) {
	if (filePath && _journalCache.filePath !== filePath) return;
	_journalCache.filePath = null;
	_journalCache.mtimeMs = null;
	_journalCache.events = [];
}

/**
 * @param {object[]} events
 * @param {number} [limit]
 */
export function readJournalTail(events, limit = 50) {
	if (events.length <= limit) return events;
	return events.slice(-limit);
}

/**
 * @param {string} projectRoot
 * @param {string} batchId
 * @returns {object|null}
 */
export function readLastTaskFailedEvent(projectRoot, batchId) {
	const events = readJournalEvents(projectRoot, batchId);
	for (let index = events.length - 1; index >= 0; index -= 1) {
		if (events[index].type === "task.failed") return events[index];
	}
	return null;
}

/**
 * @param {object} event
 */
export function summarizeJournalEvent(event) {
	const payload = event.payload && typeof event.payload === "object" ? event.payload : {};
	const parts = [];

	if (payload.reason) parts.push(String(payload.reason));
	if (payload.error) parts.push(String(payload.error).slice(0, 80));
	if (payload.classification) parts.push(String(payload.classification));
	// SP-810 (partial #329): quota-fallback fields operators act on.
	if (payload.fromProfile && payload.toProfile) parts.push(`${payload.fromProfile} → ${payload.toProfile}`);
	if (payload.poolId) parts.push(`pool ${payload.poolId}`);
	if (Array.isArray(payload.exhaustedPools) && payload.exhaustedPools.length > 0) parts.push(`exhausted: ${payload.exhaustedPools.join(", ")}`);
	const quotaReset = payload.resetAtRaw;
	if (typeof quotaReset === "string" && quotaReset) {
		parts.push(`resets ${quotaReset}`);
	} else if (Array.isArray(quotaReset) && quotaReset.length > 0) {
		parts.push(`resets ${quotaReset.map((reset) => reset ?? "unknown").join(" / ")}`);
	}
	if (Array.isArray(payload.taskIds) && payload.taskIds.length > 0) parts.push(`task(s): ${payload.taskIds.join(", ")}`);
	if (payload.workerPhase) parts.push(`phase ${payload.workerPhase}`);
	if (payload.dirtyPathCount != null && event.type === "lane.progress_snapshot") {
		parts.push(`${payload.dirtyPathCount} dirty path(s)`);
	}
	if (payload.workerOutputLogRef) parts.push(`→ ${payload.workerOutputLogRef}`);
	if (payload.exitReason) parts.push(String(payload.exitReason));
	if (payload.rowId) parts.push(`row ${payload.rowId}`);
	if (Array.isArray(payload.failedRowIds) && payload.failedRowIds.length > 0) {
		parts.push(`failed row(s): ${payload.failedRowIds.join(", ")}`);
	}
	if (payload.mergeCommit) parts.push(`merge ${String(payload.mergeCommit).slice(0, 8)}`);
	if (payload.baseBranch && payload.orchBranch) {
		parts.push(`${payload.baseBranch} → ${payload.orchBranch}`);
	}
	if (payload.worktreePath) parts.push(String(payload.worktreePath).split("/").slice(-2).join("/"));
	if (payload.verdict) parts.push(String(payload.verdict));
	if (payload.reviewType) parts.push(`${payload.reviewType} review`);
	if (payload.honorSource) parts.push(`honor ${payload.honorSource}`);
	if (payload.reviewPassKind) parts.push(`pass ${payload.reviewPassKind}`);
	if (payload.diagnosis) parts.push(String(payload.diagnosis));
	if (payload.stallDeadline) parts.push(`stall deadline ${payload.stallDeadline}`);
	if (payload.logPath) parts.push(`→ ${payload.logPath}`);
	if (payload.changedFileCount != null) {
		parts.push(`${payload.changedFileCount} scoped file(s)`);
	}
	if (payload.commitSha) parts.push(`commit ${String(payload.commitSha).slice(0, 8)}`);
	if (payload.reason && payload.refused) parts.push(`refused: ${payload.reason}`);
	if (payload.retryCommand) parts.push(String(payload.retryCommand));
	if (payload.recommendedAction && !payload.retryCommand) {
		parts.push(String(payload.recommendedAction));
	}
	if (Array.isArray(payload.dirtyPaths) && payload.dirtyPaths.length > 0) {
		const listed = payload.dirtyPaths.slice(0, 3).join(", ");
		const more =
			payload.dirtyPaths.length > 3 ? ` (+${payload.dirtyPaths.length - 3} more)` : "";
		parts.push(`dirty: ${listed}${more}`);
	}
	if (payload.suggestion) parts.push(String(payload.suggestion).slice(0, 80));
	if (payload.mode === "auto" || payload.mode === "static") {
		const count = payload.pathCount ?? payload.paths?.length;
		if (count != null) parts.push(`${count} rule path(s)`);
		if (payload.manifestSource) parts.push(`manifest ${payload.manifestSource}`);
	}
	if (payload.capped) parts.push("selection capped");

	if (parts.length === 0 && Object.keys(payload).length > 0) {
		const preview = JSON.stringify(payload);
		return preview.length > 60 ? `${preview.slice(0, 57)}…` : preview;
	}

	return parts.join("; ") || "—";
}

const JOURNAL_HINT_RECENT_MS = 30 * 60 * 1000;

/**
 * @param {string|undefined} timestamp
 */
function isRecentJournalHint(timestamp) {
	if (!timestamp) return false;
	const ts = Date.parse(timestamp);
	if (Number.isNaN(ts)) return false;
	return Date.now() - ts < JOURNAL_HINT_RECENT_MS;
}

/**
 * @param {object[]} events
 */
export function extractJournalDiagnosisHints(events) {
	const tail = readJournalTail(events);
	const hints = [];

	const priority = [
		"batch.failed",
		"batch.merge_blocked",
		"task.failed",
		"matrix.task_failed",
		// SP-810 (partial #329): quota events decide retry-vs-wait — rank with failures.
		"batch.quota_fallback_applied",
		"batch.quota_fallback_exhausted",
		"batch.quota_fallback_cleared",
		"worker.quota_exhausted",
		// SP-835 (#340): override dropped by the agentSession backend — operator-visible, rank with quota events.
		"worker.profile_override_ignored",
		"review.crash_recovered",
		"review.skipped_fresh_artifact",
		"review.resumed",
		"lane.setup_hook.failed",
		"lane.stall_killed",
		"review.blocked",
		"review.failed",
		"review.baseline_missing",
		"lane.salvage_inspection",
		"lane.salvage_commit",
		"lane.checkpoint_warning",
		"lane.stall_warning",
		"lane.died",
	];
	for (const type of priority) {
		const match = [...tail].reverse().find((event) => {
			if (event.type !== type) return false;
			if (type === "lane.checkpoint_warning") return isRecentJournalHint(event.timestamp);
			return true;
		});
		if (match) {
			hints.push({
				type: match.type,
				timestamp: match.timestamp,
				summary: summarizeJournalEvent(match),
				eventId: match.eventId,
			});
		}
	}

	return hints;
}

/**
 * True when journal shows plan `review.failed` with `nested_spawn_blocked` for a task.
 * Stale PATH spine pre-SP-278 behavior (batch 20260619T020951 / issue #12).
 *
 * @param {object[]} journalEvents
 * @param {string|null} [taskId]
 */
export function findPlanReviewNestedSpawnBlockedFailure(journalEvents, taskId) {
	if (!Array.isArray(journalEvents) || journalEvents.length === 0) return false;
	for (let index = journalEvents.length - 1; index >= 0; index -= 1) {
		const event = journalEvents[index];
		if (event.type !== "review.failed") continue;
		const payload = event.payload && typeof event.payload === "object" ? event.payload : {};
		if (payload.reason !== "nested_spawn_blocked") continue;
		if (payload.reviewType !== "plan") continue;
		const eventTaskId = event.taskId ?? payload.taskId;
		if (taskId && eventTaskId && eventTaskId !== taskId) continue;
		return true;
	}
	return false;
}
