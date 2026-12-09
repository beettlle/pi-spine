// @ts-check
/** Auto-approval opt-in and required evidence checks (SP-930 / #361). */

import fs from "node:fs";
import { blocksGate, fail, pass, unknown } from "./check-result.mjs";
import { evidenceCompletePath } from "./gate-evidence-read.mjs";
import { appendJournalEvent } from "./journal.mjs";

/**
 * True when config explicitly overlays a posture for this category.
 * Integrate auto-approve requires opt-in — bare DEFAULT_POSTURES must not unlock.
 *
 * @param {unknown} config
 * @param {string} category
 * @returns {boolean}
 */
export function hasExplicitCategoryPostureOptIn(config, category) {
	if (!config || typeof config !== "object" || Array.isArray(config)) {
		return false;
	}
	const gates = /** @type {{ gates?: { postures?: unknown } }} */ (config).gates;
	if (!gates || typeof gates !== "object" || Array.isArray(gates)) {
		return false;
	}
	const postures = gates.postures;
	if (!postures || typeof postures !== "object" || Array.isArray(postures)) {
		return false;
	}
	if (typeof category !== "string" || category.trim() === "" || category === "alwaysBreakOn") {
		return false;
	}
	if (!(category in postures)) {
		return false;
	}
	const entry = /** @type {Record<string, unknown>} */ (postures)[category];
	return typeof entry === "object" && entry !== null && !Array.isArray(entry);
}

/**
 * Missing evidence is a failed check; an I/O error makes the outcome unknown.
 *
 * @param {string} projectRoot
 * @param {string} batchId
 * @returns {boolean}
 */
function defaultEvidenceComplete(projectRoot, batchId) {
	try {
		return fs.statSync(evidenceCompletePath(projectRoot, batchId)).isFile();
	} catch (error) {
		if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
			return false;
		}
		throw error;
	}
}

/**
 * @param {object} ctx
 * @param {string} ctx.projectRoot
 * @param {string} ctx.batchId
 * @param {{ isComplete?: (projectRoot: string, batchId: string) => boolean }} [ctx.evidenceIo]
 * @returns {import("./check-result.mjs").CheckResult}
 */
function checkRequiredEvidence(ctx) {
	const detail = { check: "evidence_complete" };
	try {
		const isComplete = ctx.evidenceIo?.isComplete ?? defaultEvidenceComplete;
		const complete = isComplete(ctx.projectRoot, ctx.batchId);
		if (complete === true) return pass(detail);
		if (complete === false) return fail("Evidence bundle is incomplete", detail);
		return unknown(
			`Evidence completeness check returned ${typeof complete}; expected boolean`,
			detail,
		);
	} catch (error) {
		return unknown(error ?? "Evidence completeness check failed without error detail", detail);
	}
}

/**
 * @param {object} ctx
 * @param {string} ctx.projectRoot
 * @param {string} ctx.batchId
 * @param {{ gateId?: string }} gate
 * @param {import("./check-result.mjs").CheckResult} evidenceCheck
 */
function blockAutoForRequiredEvidence(ctx, gate, evidenceCheck) {
	const isUnknown = evidenceCheck.status === "unknown";
	const error =
		evidenceCheck.error ??
		(isUnknown ? "Required evidence check outcome is unknown" : "Evidence bundle is incomplete");
	if (isUnknown) {
		appendJournalEvent(ctx.projectRoot, ctx.batchId, "gate.check_unknown", {
			gateId: gate.gateId,
			check: evidenceCheck.detail?.check ?? "evidence_complete",
			error,
			detail: evidenceCheck.detail ?? {},
		});
	}
	return {
		ok: false,
		approved: false,
		reason: isUnknown ? "required_check_unknown" : "required_check_failed",
		error,
		evidenceCheck,
		evaluation: {
			decision: "require-manual",
			reason: `Required evidence check ${evidenceCheck.status}: ${error}`,
			tier: null,
		},
		suggestedCommand: "spine gate approve",
		headline: "Auto-approval blocked — review the required evidence check and approve manually",
	};
}

/**
 * Return a manual-approval result for any non-pass evidence check, or null on pass.
 * Human approval does not call this auto-only guard.
 *
 * @param {object} ctx
 * @param {string} ctx.projectRoot
 * @param {string} ctx.batchId
 * @param {{ isComplete?: (projectRoot: string, batchId: string) => boolean }} [ctx.evidenceIo]
 * @param {{ gateId?: string }} gate
 * @param {Record<string, unknown>} [extra]
 */
export function autoApprovalEvidenceBlock(ctx, gate, extra = {}) {
	const evidenceCheck = checkRequiredEvidence(ctx);
	if (!blocksGate(evidenceCheck)) return null;
	return { ...blockAutoForRequiredEvidence(ctx, gate, evidenceCheck), ...extra };
}
