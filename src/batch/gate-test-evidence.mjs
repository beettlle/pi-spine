/** Fail-closed required test-evidence check for integrate gate opening (SP-1003). */

import fs from "node:fs";
import path from "node:path";
import { evidenceDir, resolveTestingCommands } from "./gate-evidence-read.mjs";
import { appendJournalEvent } from "./journal.mjs";

const TEST_EVIDENCE_REF = "evidence/test-output.txt";

/**
 * Reject a freshly opened gate when configured test evidence was not collected.
 * Mutates the gate before its final persistence; returns the operator-facing reason.
 *
 * @param {object} ctx
 * @param {string} ctx.projectRoot
 * @param {string} ctx.batchId
 * @param {{ status?: string, decidedAt?: string, decidedBy?: string, rejectionReason?: string, evidenceRefs?: string[], gateId?: string }} ctx.gate
 * @param {ReturnType<typeof import("../config/spine-config-load.mjs").loadSpineConfig>["config"]} [ctx.config]
 * @param {string|null} [ctx.extendedError]
 * @returns {string|null}
 */
export function rejectGateWithoutRequiredTestEvidence(ctx) {
	const { projectRoot, batchId, gate, config = null, extendedError = null } = ctx;
	const required = config?.gates?.collectTestEvidence !== false && Boolean(resolveTestingCommands(config, projectRoot).test);
	if (!required) return null;

	let evidenceExists = false;
	try {
		evidenceExists = fs.statSync(path.join(evidenceDir(projectRoot, batchId), "test-output.txt")).isFile();
	} catch {
		// Missing or unreadable evidence fails closed below.
	}
	if (evidenceExists && gate.evidenceRefs?.includes(TEST_EVIDENCE_REF)) return null;

	const reason = `Required test evidence ${TEST_EVIDENCE_REF} is missing${
		extendedError ? ` after evidence collection failed: ${extendedError}` : "; the configured testing.test command did not produce it"
	}`;
	gate.status = "rejected";
	gate.decidedAt = new Date().toISOString();
	gate.decidedBy = "system";
	gate.rejectionReason = reason;
	appendJournalEvent(projectRoot, batchId, "gate.test_evidence_missing", {
		gateId: gate.gateId,
		evidenceRef: TEST_EVIDENCE_REF,
		reason: reason.slice(0, 500),
	});
	return reason;
}
