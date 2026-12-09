// @ts-nocheck
/**
 * Integrate gate approve / reject / posture auto-approve (SP-632 / FR-REL250-10 / #123).
 * Kept separate from gate.mjs so the open/check facade stays ≤500 LOC.
 */

import fs from "node:fs";
import path from "node:path";
import { resolveGatePostureConfig } from "../config/gate-posture-config.mjs";
import { loadSpineConfig } from "../config/spine-config-load.mjs";
import { writeJsonAtomic } from "../fs/atomic-write.mjs";
import { makeBlocker } from "./blocker-codes.mjs";
import { blocksGate, fail, pass, unknown } from "./check-result.mjs";
import { GATE_CATEGORIES, POSTURES } from "./gate-posture-defaults.mjs";
import { evaluateGatePosture } from "./gate-posture-evaluate.mjs";
import {
	gatePostureStreakPath,
	getCategoryStreak,
	incrementCategoryStreak,
	incrementKindStreak,
	resetCategoryStreak,
	resetKindStreak,
	withGatePostureStreakLock,
} from "./gate-posture-streak.mjs";
import {
	evidenceCompletePath,
	gateRecordPath,
	loadGateRecord,
} from "./gate-evidence-read.mjs";
import { appendJournalEvent } from "./journal.mjs";

/** @typedef {import("./gate-posture-defaults.mjs").GateCategory} GateCategory */
/** @typedef {import("./gate-posture-evaluate.mjs").GatePostureEvaluateResult} GatePostureEvaluateResult */

/** Fail-closed integrate default — mirrors DEFAULT_INTEGRATE_GATE_CATEGORY in gate.mjs. */
const INTEGRATE_DEFAULT_CATEGORY = /** @type {GateCategory} */ ("execute");

const CATEGORY_SET = new Set(/** @type {string[]} */ ([...GATE_CATEGORIES]));

/** Real streak I/O (SP-824). Tests may override any subset via `ctx.streakIo`. */
const DEFAULT_STREAK_IO = Object.freeze({
	incrementCategoryStreak,
	incrementKindStreak,
	resetCategoryStreak,
	resetKindStreak,
	removeStreakFile(projectRoot) {
		fs.rmSync(gatePostureStreakPath(projectRoot), { force: true });
	},
});

/**
 * @param {unknown} streakIo Optional partial override of streak I/O operations.
 * @returns {typeof DEFAULT_STREAK_IO}
 */
function resolveStreakIo(streakIo) {
	if (!streakIo || typeof streakIo !== "object" || Array.isArray(streakIo)) {
		return DEFAULT_STREAK_IO;
	}
	return { ...DEFAULT_STREAK_IO, ...streakIo };
}

/**
 * Best-effort journal record of a streak I/O failure (SP-824 / #314).
 * @param {string} projectRoot
 * @param {string|null|undefined} batchId
 * @param {Record<string, unknown>} payload
 */
function journalStreakIoFailure(projectRoot, batchId, payload) {
	if (typeof batchId !== "string" || batchId.trim() === "") return;
	try {
		appendJournalEvent(projectRoot, batchId, "gate.streak_io_failed", payload);
	} catch {
		// Journaling is best-effort — never throw out of a persisted gate decision.
	}
}

/** @param {unknown} error @returns {string} */
function errorMessage(error) {
	return error instanceof Error ? error.message : String(error);
}

/**
 * SP-824 / #314 — does ANY batch journal record a streak reset whose fail-closed
 * recovery (streak file removal) also failed? Streak state is project-wide while
 * journals are per-batch, so scan `.spine/runtime/<batchId>/journal/events.jsonl`
 * (substring pre-filter keeps JSON parsing to matching lines only).
 * @param {string} projectRoot
 * @returns {boolean}
 */
function journalHasUnrecoveredStreakReset(projectRoot) {
	const runtimeDir = path.join(projectRoot, ".spine", "runtime");
	/** @type {string[]} */
	let batchDirNames;
	try {
		batchDirNames = fs
			.readdirSync(runtimeDir, { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.map((entry) => entry.name);
	} catch {
		return false; // no runtime dir → no journals → no recorded unrecovered reset
	}
	return batchDirNames.some((batchId) => {
		/** @type {string} */
		let content;
		try {
			content = fs.readFileSync(path.join(runtimeDir, batchId, "journal", "events.jsonl"), "utf-8");
		} catch {
			return false; // unreadable journal — keep scanning the others
		}
		return content.split("\n").some((line) => {
			if (!line.includes("gate.streak_io_failed")) return false;
			try {
				const { type, payload } = JSON.parse(line);
				return (
					type === "gate.streak_io_failed" &&
					payload?.op === "reset" &&
					payload?.recovered === false
				);
			} catch {
				return false; // skip malformed journal line
			}
		});
	});
}

/**
 * @param {string} projectRoot
 * @param {object} gate
 */
function saveGateRecord(projectRoot, gate) {
	writeJsonAtomic(gateRecordPath(projectRoot, gate.batchId), gate);
}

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
	const gates = /** @type {{ postures?: unknown }} */ (config).gates;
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
 * Resolve category stamped on a gate, failing closed to the integrate default.
 *
 * @param {object|null|undefined} gate
 * @returns {GateCategory}
 */
function resolveGateCategory(gate) {
	const raw = gate && typeof gate === "object" ? gate.category : null;
	if (typeof raw === "string" && CATEGORY_SET.has(raw)) {
		return /** @type {GateCategory} */ (raw);
	}
	return INTEGRATE_DEFAULT_CATEGORY;
}

/**
 * Persist consecutive-approval streak after a successful approve.
 * Failures must not undo the gate FSM decision; they are journaled instead
 * (SP-824 / #314). A failed increment only delays auto-approval — the safe
 * direction — so no recovery is attempted.
 * @param {string} projectRoot
 * @param {object} gate
 * @param {string} batchId
 * @param {typeof DEFAULT_STREAK_IO} streakIo
 */
function recordApprovalStreak(projectRoot, gate, batchId, streakIo) {
	const category = resolveGateCategory(gate);
	const kind = typeof gate.kind === "string" && gate.kind.trim() !== "" ? gate.kind : null;
	try {
		streakIo.incrementCategoryStreak(projectRoot, category);
		if (kind !== null) {
			streakIo.incrementKindStreak(projectRoot, kind);
		}
	} catch (error) {
		// Streak I/O must not reverse an already-persisted approval.
		journalStreakIoFailure(projectRoot, batchId, {
			op: "increment",
			category,
			kind,
			error: errorMessage(error),
		});
	}
}

/**
 * Reset streak counters after a reject (breaks consecutive-approval chain).
 * A failed reset would leave a stale consecutive-approval count that could
 * unlock a later auto-approve despite the rejection, so this fails closed:
 * best-effort removal of the whole streak store (missing file → zero counts).
 * @param {string} projectRoot
 * @param {object} gate
 * @param {string} batchId
 * @param {typeof DEFAULT_STREAK_IO} streakIo
 */
function recordRejectStreakReset(projectRoot, gate, batchId, streakIo) {
	const category = resolveGateCategory(gate);
	const kind = typeof gate.kind === "string" && gate.kind.trim() !== "" ? gate.kind : null;
	try {
		streakIo.resetCategoryStreak(projectRoot, category);
		if (kind !== null) {
			streakIo.resetKindStreak(projectRoot, kind);
		}
	} catch (error) {
		// Streak reset failure must not reverse a persisted rejection.
		let recovered = true;
		let recoveryError;
		try {
			streakIo.removeStreakFile(projectRoot);
		} catch (rmError) {
			recovered = false;
			recoveryError = errorMessage(rmError);
		}
		journalStreakIoFailure(projectRoot, batchId, {
			op: "reset",
			category,
			kind,
			error: errorMessage(error),
			recovered,
			...(recovered ? {} : { recoveryError }),
		});
	}
}

/**
 * Required evidence completeness is a tri-state check. Missing evidence is a
 * normal failed check; an I/O error makes the outcome unknown. Both fail closed,
 * but only unknown carries an underlying operational error to the journal.
 *
 * @param {string} projectRoot
 * @param {string} batchId
 * @returns {boolean}
 */
function defaultEvidenceComplete(projectRoot, batchId) {
	try {
		return fs.statSync(evidenceCompletePath(projectRoot, batchId)).isFile();
	} catch (error) {
		if (typeof error === "object" && error !== null && error.code === "ENOENT") {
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
 * Block every auto-approval entry point on the same required-check result.
 * Human approval deliberately does not call this helper.
 *
 * @param {object} ctx
 * @param {string} ctx.projectRoot
 * @param {string} ctx.batchId
 * @param {object} gate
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
 * @param {object} ctx
 * @param {string} ctx.projectRoot
 * @param {string} ctx.batchId
 * @param {"human" | "auto"} [ctx.decidedBy]
 * @param {GatePostureEvaluateResult | null} [ctx.postureEvaluation]
 * @param {string} [ctx.synthesis] Optional operator readback note (SP-747 / #280); omitted stays absent.
 * @param {{ isComplete?: (projectRoot: string, batchId: string) => boolean }} [ctx.evidenceIo]
 * @param {{ evidence?: import("./check-result.mjs").CheckResult }} [ctx.requiredChecks] Internal precomputed checks
 */
export function approveIntegrateGate(ctx) {
	const { projectRoot, batchId, decidedBy = "human", postureEvaluation = null, synthesis } = ctx;
	const streakIo = resolveStreakIo(ctx.streakIo);
	const gate = loadGateRecord(projectRoot, batchId);

	if (!gate) {
		const error = "No integrate gate found for this batch";
		return {
			ok: false,
			exitCode: 1,
			error,
			headline: "Cannot approve — gate not opened",
			suggestedCommand: "spine status --diagnose",
			blockers: [makeBlocker("missing_gate", error)],
		};
	}

	if (gate.status === "approved") {
		return { ok: true, exitCode: 0, gate, headline: "Integrate gate already approved", alreadyDecided: true };
	}

	if (gate.status === "rejected") {
		const error = "Gate was rejected — reopen batch evidence or start a new gate cycle";
		return {
			ok: false,
			exitCode: 1,
			error,
			headline: "Cannot approve a rejected gate",
			suggestedCommand: "spine gate status",
			gate,
			blockers: [makeBlocker("gate_rejected", error)],
		};
	}

	if (decidedBy === "auto") {
		const evidenceCheck = ctx.requiredChecks?.evidence ?? checkRequiredEvidence(ctx);
		if (blocksGate(evidenceCheck)) {
			return blockAutoForRequiredEvidence(ctx, gate, evidenceCheck);
		}
	}

	const actor = decidedBy === "auto" ? "auto" : "human";
	gate.status = "approved";
	gate.decidedAt = new Date().toISOString();
	gate.decidedBy = actor;
	// SP-747 / #280: persist the operator's synthesis readback when provided.
	// Absent / empty flag leaves the field omitted (non-breaking null default);
	// auto-approve never passes synthesis, so automated records stay without one.
	const synthesisNote = typeof synthesis === "string" && synthesis.trim() !== "" ? synthesis : null;
	if (synthesisNote) gate.synthesis = synthesisNote;
	saveGateRecord(projectRoot, gate);
	recordApprovalStreak(projectRoot, gate, batchId, streakIo);

	/** @type {Record<string, unknown>} */
	const journalPayload = {
		gateId: gate.gateId,
		kind: gate.kind,
		category: gate.category ?? null,
		status: gate.status,
		decidedBy: actor,
	};
	if (postureEvaluation) {
		journalPayload.postureDecision = postureEvaluation.decision;
		journalPayload.postureReason = postureEvaluation.reason;
		journalPayload.postureTier = postureEvaluation.tier;
	}
	if (synthesisNote) {
		journalPayload.synthesis = synthesisNote;
	}

	appendJournalEvent(projectRoot, batchId, "gate.approved", journalPayload);

	return {
		ok: true,
		exitCode: 0,
		gate,
		headline: actor === "auto" ? "Integrate gate auto-approved" : "Integrate gate approved",
		suggestedCommand: "spine integrate",
		alternatives: ["/spine-integrate"],
		decidedBy: actor,
	};
}

/**
 * Evaluate posture and auto-approve a pending integrate gate when config opts in.
 * Default (no explicit `gates.postures[category]`) stays locked — never auto.
 * Does not bypass `validateSequenceAutoApproveGate` for the blunt CLI flag path.
 *
 * @param {object} ctx
 * @param {string} ctx.projectRoot
 * @param {string} ctx.batchId
 * @param {ReturnType<typeof loadSpineConfig>["config"]} [ctx.config]
 * @param {readonly string[]} [ctx.tags]
 * @param {{ isComplete?: (projectRoot: string, batchId: string) => boolean }} [ctx.evidenceIo]
 */
export function maybeAutoApproveIntegrateGate(ctx) {
	const { projectRoot, batchId, tags = [] } = ctx;
	const streakIo = resolveStreakIo(ctx.streakIo);
	const config = ctx.config ?? loadSpineConfig(projectRoot).config ?? null;
	const gate = loadGateRecord(projectRoot, batchId);

	if (!gate) {
		return { ok: true, approved: false, skipped: true, reason: "no_gate" };
	}
	if (gate.status === "approved") {
		return { ok: true, approved: false, skipped: true, reason: "already_approved", gate };
	}
	if (gate.status === "rejected") {
		return { ok: true, approved: false, skipped: true, reason: "rejected", gate };
	}
	if (gate.status !== "pending") {
		return { ok: true, approved: false, skipped: true, reason: "not_pending", gate };
	}

	const category = resolveGateCategory(gate);
	const optedIn = hasExplicitCategoryPostureOptIn(config, category);
	const postureConfig = resolveGatePostureConfig(config);
	const categoryEntry = optedIn
		? postureConfig.categories[category]
		: { posture: POSTURES.LOCKED, autoApproveAfterN: null };

	// SP-824 / #314 fail-closed: a journal-recorded unrecovered streak reset makes
	// the project-wide streak state untrustworthy — checked before reading it.
	if (journalHasUnrecoveredStreakReset(projectRoot)) {
		return {
			ok: true,
			approved: false,
			evaluation: { decision: "require-manual", reason: "streak_unreliable", tier: null },
			optedIn,
			category,
			consecutiveApprovals: null,
			reason: "streak_unreliable",
			gate,
		};
	}

	// SP-868 / #314: streak read → decision → auto-approve + increment must be
	// atomic against concurrent locked streak RMWs, or a stale high count read
	// before a reset could unlock auto-approve. Lock-acquisition failure
	// propagates (no auto-approve happened — fail-closed), matching batch-state
	// writer behavior; production streak I/O re-enters this hold harmlessly.
	return withGatePostureStreakLock(projectRoot, () => {
		const consecutiveApprovals = getCategoryStreak(projectRoot, category);
		const mergedTags = [...(Array.isArray(gate.tags) ? gate.tags : []), ...tags].filter(
			(tag) => typeof tag === "string",
		);

		const evaluation = evaluateGatePosture({
			category,
			posture: categoryEntry.posture,
			autoApproveAfterN: categoryEntry.autoApproveAfterN,
			consecutiveApprovals,
			tags: mergedTags,
			alwaysBreakOn: postureConfig.alwaysBreakOn,
		});

		if (evaluation.decision !== "allow-auto") {
			return {
				ok: true,
				approved: false,
				evaluation,
				optedIn,
				category,
				consecutiveApprovals,
				reason: evaluation.reason,
				gate,
			};
		}

		const evidenceCheck = checkRequiredEvidence(ctx);
		if (blocksGate(evidenceCheck)) {
			return {
				...blockAutoForRequiredEvidence(ctx, gate, evidenceCheck),
				optedIn,
				category,
				consecutiveApprovals,
				gate,
			};
		}

		const approved = approveIntegrateGate({
			projectRoot,
			batchId,
			decidedBy: "auto",
			postureEvaluation: evaluation,
			requiredChecks: { evidence: evidenceCheck },
			streakIo,
		});

		return {
			ok: approved.ok,
			exitCode: approved.exitCode,
			approved: approved.ok === true,
			evaluation,
			optedIn,
			category,
			decidedBy: "auto",
			gate: approved.gate ?? gate,
			headline: approved.headline,
			error: approved.error,
			blockers: approved.blockers,
		};
	});
}

/**
 * @param {object} ctx
 * @param {string} ctx.projectRoot
 * @param {string} ctx.batchId
 * @param {string} [ctx.reason]
 * @param {string} [ctx.synthesis] Optional operator readback note (SP-747 / #280).
 */
export function rejectIntegrateGate(ctx) {
	const { projectRoot, batchId, reason, synthesis } = ctx;
	const gate = loadGateRecord(projectRoot, batchId);

	if (!gate) {
		return {
			ok: false,
			exitCode: 1,
			error: "No integrate gate found for this batch",
			headline: "Cannot reject — gate not opened",
			suggestedCommand: "spine status --diagnose",
		};
	}

	if (gate.status === "rejected") {
		return { ok: true, exitCode: 0, gate, headline: "Integrate gate already rejected", alreadyDecided: true };
	}

	if (gate.status === "approved") {
		return {
			ok: false,
			exitCode: 1,
			error: "Gate already approved",
			headline: "Cannot reject an approved gate",
			suggestedCommand: "spine integrate",
			gate,
		};
	}

	gate.status = "rejected";
	gate.decidedAt = new Date().toISOString();
	gate.decidedBy = "human";
	if (reason) gate.rejectionReason = reason;
	// SP-747 / #280: same optional readback contract as approve — omit when absent.
	const synthesisNote = typeof synthesis === "string" && synthesis.trim() !== "" ? synthesis : null;
	if (synthesisNote) gate.synthesis = synthesisNote;
	saveGateRecord(projectRoot, gate);
	const streakIo = resolveStreakIo(ctx.streakIo);
	recordRejectStreakReset(projectRoot, gate, batchId, streakIo);

	appendJournalEvent(projectRoot, batchId, "gate.rejected", {
		gateId: gate.gateId,
		kind: gate.kind,
		category: gate.category ?? null,
		status: gate.status,
		reason: reason ?? null,
		...(synthesisNote ? { synthesis: synthesisNote } : {}),
		decidedBy: "human",
	});

	return {
		ok: true,
		exitCode: 0,
		gate,
		headline: "Integrate gate rejected",
		suggestedCommand: "spine status --diagnose",
		alternatives: ["/spine-gate status"],
	};
}
