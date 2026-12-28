/**
 * Diagnose signals for stale_engine_pid write refusals (#401 / SP-915).
 * Kept out of reconcile-batch.mjs to stay under the 500 LOC batch module cap.
 */

import fs from "node:fs";
import { readBatchEnginePid } from "./state.mjs";

const HEALTHY_DIAGNOSE_PHASES = new Set(["running", "completed"]);

/**
 * @param {unknown} value
 * @returns {number|null}
 */
export function diagnosePid(value) {
	const pid = Number(value);
	return Number.isFinite(pid) && pid > 0 ? pid : null;
}

/**
 * @param {unknown} value
 * @returns {number|null}
 */
function diagnoseTimestamp(value) {
	if (typeof value === "number") return Number.isFinite(value) ? value : null;
	if (typeof value !== "string" || !value) return null;
	const timestamp = Date.parse(value);
	return Number.isFinite(timestamp) ? timestamp : null;
}

/**
 * Convert the latest stale-owner write rejection into an operator-facing
 * signal. `onDiskPid` deliberately means top-level `enginePid`; the nested
 * resilience value stays separate so split PID bookkeeping is visible (#401).
 *
 * A newer persisted `updatedAt` proves that a state write succeeded after the
 * refusal. A running/completed batch diagnosed by its authoritative engine is
 * also healthy: `process.pid` must match, so a live foreign owner that is
 * actively refusing this writer still fails closed.
 *
 * @param {Array<Record<string, any>>} journalEvents
 * @param {Record<string, any>} raw
 * @returns {Record<string, any>|null}
 */
export function latestStaleEnginePidRefusal(journalEvents, raw) {
	for (let index = journalEvents.length - 1; index >= 0; index -= 1) {
		const event = journalEvents[index];
		if (event?.type !== "batch.state_write_rejected") continue;
		const payload =
			event.payload && typeof event.payload === "object" ? event.payload : {};
		if (payload.reason !== "stale_engine_pid") continue;

		const onDiskPid = diagnosePid(raw.enginePid);
		const resiliencePid = diagnosePid(raw.resilience?.enginePid);
		const authoritativePid = diagnosePid(payload.ownerPid) ?? readBatchEnginePid(raw);
		const refusalTimestamp = diagnoseTimestamp(event.timestamp);
		const lastSuccessfulWrite = diagnoseTimestamp(raw.updatedAt);
		const recoveredByLaterWrite =
			refusalTimestamp != null &&
			lastSuccessfulWrite != null &&
			lastSuccessfulWrite > refusalTimestamp;
		const recoveredOwnerIsDiagnosing =
			authoritativePid === process.pid && HEALTHY_DIAGNOSE_PHASES.has(String(raw.phase ?? ""));
		if (recoveredByLaterWrite || recoveredOwnerIsDiagnosing) return null;

		const pidLabel = (/** @type {number|null} */ pid) => (pid == null ? "absent" : String(pid));
		return {
			reason: "stale_engine_pid",
			authoritativePid,
			onDiskPid,
			resiliencePid,
			incomingPhase: String(payload.incomingPhase ?? ""),
			rejectedCount: Number(payload.rejectedCount ?? 1),
			timestamp: event.timestamp ?? null,
			summary: `State write refused (stale_engine_pid): authoritative PID ${pidLabel(authoritativePid)}; on-disk enginePid ${pidLabel(onDiskPid)}; resilience.enginePid ${pidLabel(resiliencePid)}`,
		};
	}
	return null;
}

/**
 * Refresh journal on verbose diagnose and attach any stale_engine_pid refusal.
 *
 * @param {object} args
 * @param {string} args.projectRoot
 * @param {string} args.batchId
 * @param {string} args.journalFile
 * @param {boolean} [args.verbose]
 * @param {Array<Record<string, any>>} args.journalEvents
 * @param {Record<string, any>} args.raw
 * @param {Record<string, any>} args.signals
 * @param {(projectRoot: string, batchId: string) => Array<Record<string, any>>} args.readJournalEvents
 * @param {(events: Array<Record<string, any>>) => unknown} args.extractJournalDiagnosisHints
 * @returns {{ journalEvents: Array<Record<string, any>>, stateWriteRefusal: Record<string, any>|null }}
 */
export function applyStaleEnginePidDiagnoseSignals({
	projectRoot,
	batchId,
	journalFile,
	verbose = false,
	journalEvents,
	raw,
	signals,
	readJournalEvents,
	extractJournalDiagnosisHints,
}) {
	let events = journalEvents;
	// Diagnose must include a refusal emitted by reconciliation itself, not only
	// one from an earlier process. This extra read is limited to verbose/diagnose.
	if (verbose && fs.existsSync(journalFile)) {
		events = readJournalEvents(projectRoot, batchId);
		signals.journalEvents = events;
		signals.journalHints = extractJournalDiagnosisHints(events);
	}
	const stateWriteRefusal = latestStaleEnginePidRefusal(events, raw ?? {});
	if (stateWriteRefusal) signals.stateWriteRefusal = stateWriteRefusal;
	return { journalEvents: events, stateWriteRefusal };
}

/**
 * @param {Record<string, any>} output
 * @param {Record<string, any>|null|undefined} stateWriteRefusal
 * @returns {Record<string, any>}
 */
export function appendStateWriteRefusalBackground(output, stateWriteRefusal) {
	if (!stateWriteRefusal) return output;
	return {
		...output,
		background: [...(output.background ?? []), stateWriteRefusal.summary],
	};
}
