/**
 * Refresh live status rows in an existing gate evidence summary.
 * Keeps the remaining post-mortem and salvage wording byte-for-byte unchanged.
 */

import fs from "node:fs";
import path from "node:path";
import { writeTextAtomic } from "../fs/atomic-write.mjs";
import { evidenceDir } from "./gate-evidence-read.mjs";
import { readJournalEvents, readJournalTail } from "./journal.mjs";
import { describeGateStatus, describeIntegrateStatus } from "./postmortem.mjs";

/**
 * @param {object} ctx
 * @param {string} ctx.projectRoot
 * @param {string} ctx.batchId
 * @param {import("./reconcile.mjs").ReconciliationResult} ctx.reconciliation
 * @returns {void}
 */
export function refreshEvidenceSummaryLiveStatus(ctx) {
	const { projectRoot, batchId, reconciliation } = ctx;
	const summaryPath = path.join(evidenceDir(projectRoot, batchId), "summary.md");
	const journalTail = readJournalTail(readJournalEvents(projectRoot, batchId));
	const summary = fs
		.readFileSync(summaryPath, "utf-8")
		.replace(/^- \*\*Gate:\*\*.*$/m, () => `- **Gate:** ${describeGateStatus(projectRoot, batchId)}`)
		.replace(
			/^- \*\*Integrate:\*\*.*$/m,
			() => `- **Integrate:** ${describeIntegrateStatus(journalTail, reconciliation)}`,
		);
	writeTextAtomic(summaryPath, summary);
}
