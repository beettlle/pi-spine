/**
 * spine wait --until validation and land-loop pseudo-diagnosis matching (SP-479, issue #105).
 */

import { DIAGNOSIS_TAXONOMY } from "../batch/diagnosis.mjs";
import { RUNNING_PHASES } from "../batch/reconcile-light-cache.mjs";

/** Operator-facing wait targets not in reconcile diagnosis taxonomy. */
export const WAIT_UNTIL_PSEUDO_DIAGNOSES = [
	"gate_open",
	"needs_approval",
	"post_merge_limbo",
];

/** @type {ReadonlySet<string>} */
export const VALID_UNTIL_DIAGNOSES = new Set([
	...DIAGNOSIS_TAXONOMY,
	...WAIT_UNTIL_PSEUDO_DIAGNOSES,
]);

/**
 * Steady-state diagnoses excluded from the `@any` catch-all group (#458): a wait
 * that asks for "everything actionable" must never wake immediately on the
 * idle/running states a healthy batch sits in between polls.
 *
 * @type {ReadonlySet<string>}
 */
export const WAIT_UNTIL_STEADY_STATES = new Set(["running", "engine_still_running"]);

/**
 * `--until` group aliases (#458, issue #458). Tokens starting with `@` expand to
 * fixed sets of `VALID_UNTIL_DIAGNOSES` entries before matching, and may be mixed
 * with plain names (`--until @gate,@done`, `--until @any,state_drift`). Members are
 * audited against the taxonomy on main at authoring time — stale names are dropped
 * from the literals rather than filtered at runtime, so a typo fails loudly in
 * review instead of silently shrinking a group.
 *
 * @type {Readonly<Record<string, ReadonlySet<string>>>}
 */
export const WAIT_UNTIL_GROUPS = Object.freeze({
	"@done": Object.freeze(
		new Set(["completed", "completed_manual", "failed", "aborted", "limbo_stale"]),
	),
	"@recovery": Object.freeze(
		new Set([
			"needs_retry",
			"worker_orphaned",
			"worker_done_missing",
			"engine_orphaned",
			"needs_replan",
			"human_base_diverged",
			"state_drift",
			"failed",
		]),
	),
	"@gate": Object.freeze(
		new Set([
			"needs_merge",
			"needs_integrate",
			"integrate_isolated_ok",
			"pending_lane_land",
			"gate_open",
			"needs_approval",
			"post_merge_limbo",
		]),
	),
	"@paused": Object.freeze(new Set(["paused", "aborted"])),
	// Computed by subtraction from VALID_UNTIL_DIAGNOSES so newly added diagnoses
	// are included automatically; steady states stay excluded.
	"@any": Object.freeze(
		new Set([...VALID_UNTIL_DIAGNOSES].filter((name) => !WAIT_UNTIL_STEADY_STATES.has(name))),
	),
});

/**
 * Comma-separated list for CLI error messages, with the group aliases appended
 * (#458) so an unknown-name error also advertises the shorthand.
 */
export function formatValidWaitUntilDiagnoses() {
	return `${[...DIAGNOSIS_TAXONOMY, ...WAIT_UNTIL_PSEUDO_DIAGNOSES].join(", ")}; groups: ${Object.keys(WAIT_UNTIL_GROUPS).join(", ")}`;
}

/**
 * Parse a raw `--until` value into display tokens (what the operator typed) and the
 * expanded diagnosis set (#458). `@`-prefixed tokens expand through `WAIT_UNTIL_GROUPS`;
 * plain tokens keep the existing taxonomy/pseudo validation. Overlapping groups dedupe
 * because expansion lands in one `Set` of concrete names.
 *
 * @param {string} raw
 * @returns {{ tokens: string[], diagnoses: Set<string> }}
 */
export function parseUntilSelection(raw) {
	const trimmed = String(raw).trim();
	if (trimmed.length === 0) {
		throw new Error("--until requires a comma-separated diagnosis list");
	}

	/** @type {string[]} */
	const tokens = [];
	/** @type {Set<string>} */
	const diagnoses = new Set();
	for (const part of trimmed.split(",")) {
		const token = part.trim();
		if (token.length === 0) {
			throw new Error("--until contains an empty diagnosis entry");
		}
		tokens.push(token);
		if (token.startsWith("@")) {
			const group = WAIT_UNTIL_GROUPS[token];
			if (group == null) {
				throw new Error(
					`Unknown group in --until: ${token} (valid groups: ${Object.keys(WAIT_UNTIL_GROUPS).join(", ")})`,
				);
			}
			for (const diagnosis of group) {
				diagnoses.add(diagnosis);
			}
		} else {
			if (!VALID_UNTIL_DIAGNOSES.has(token)) {
				throw new Error(
					`Unknown diagnosis in --until: ${token} (valid: ${formatValidWaitUntilDiagnoses()})`,
				);
			}
			diagnoses.add(token);
		}
	}

	return { tokens, diagnoses };
}

/**
 * @param {string} raw
 * @returns {Set<string>}
 */
export function parseUntilDiagnoses(raw) {
	return parseUntilSelection(raw).diagnoses;
}

/**
 * Derive land-loop pseudo-diagnoses from a reconcile snapshot.
 *
 * @param {import("../batch/reconcile.mjs").ReconciliationResult & Record<string, unknown>} result
 * @returns {Set<string>}
 */
export function deriveWaitPseudoDiagnoses(result) {
	/** @type {Set<string>} */
	const pseudo = new Set();
	const suggestedCommand = String(result.suggestedCommand ?? "");
	const headline = String(result.headline ?? "");
	const macroPhase = String(result.macroPhase ?? "");

	const gateOpened =
		suggestedCommand === "spine gate approve" || headline.includes("gate opened");
	if (gateOpened) {
		pseudo.add("gate_open");
		pseudo.add("needs_approval");
	}

	const postMergeLimbo =
		macroPhase === "gating" &&
		(suggestedCommand.includes("batch resume --force") ||
			headline.includes("gate not opened") ||
			headline.includes("finalizing land loop"));
	if (postMergeLimbo && !gateOpened) {
		pseudo.add("post_merge_limbo");
	}

	return pseudo;
}

/**
 * @param {string | null | undefined} diagnosis
 * @param {Set<string>} untilDiagnoses
 */
export function diagnosisMatchesUntil(diagnosis, untilDiagnoses) {
	if (diagnosis == null) {
		return false;
	}
	return untilDiagnoses.has(diagnosis);
}

/**
 * Partial-failure diagnoses that reconcile can report while sibling lane
 * workers are still running (#375). All three derive from reconcile's
 * `hasFailedTasks` branch, which fires on the first terminal-failure task —
 * even mid-batch — so waking a land loop on them while a sibling lane is
 * still live would pause/salvage/kill healthy lanes.
 *
 * @type {ReadonlySet<string>}
 */
export const WAIT_LIVE_SIBLING_GATED_DIAGNOSES = new Set([
	"needs_retry",
	"worker_done_missing",
	"needs_replan",
]);

/**
 * Whether any in-scope lane task is still live (#375). Prefers
 * `signals.hasRunningTasks` — the per-task running classification reconcile
 * itself derives — and only falls back to the batch phase when the result
 * carries no signals block (injected reconcile fns, non-verbose results):
 * the engine holds the phase in a live run state while lane workers are
 * active and transitions to failed/completed only after lanes settle.
 *
 * @param {import("../batch/reconcile.mjs").ReconciliationResult & Record<string, unknown>} result
 * @returns {boolean}
 */
export function hasLiveSiblingLaneWorker(result) {
	const signals = /** @type {Record<string, unknown> | null | undefined} */ (result?.signals);
	if (signals != null && typeof signals === "object") {
		return signals.hasRunningTasks === true;
	}
	return RUNNING_PHASES.has(String(result?.phase ?? ""));
}

/**
 * Resolve which `--until` entry (taxonomy diagnosis, `failed` phase alias, or
 * land-loop pseudo) a reconcile result matches; null when nothing matches.
 * Single source of truth for match order — `describeMatchedDiagnosis` in the
 * wait poll names the matched token through this helper.
 *
 * @param {import("../batch/reconcile.mjs").ReconciliationResult & Record<string, unknown>} result
 * @param {Set<string>} untilDiagnoses
 * @returns {string | null}
 */
export function matchReconciliationUntil(result, untilDiagnoses) {
	if (diagnosisMatchesUntil(result.diagnosis ?? null, untilDiagnoses)) {
		return result.diagnosis;
	}

	// `--until failed` must wake on terminal batch failure even when reconcile
	// reports a failure-class diagnosis (worker_done_missing, worker_orphaned,
	// engine_orphaned) instead of the literal "failed" token (#252). Explicit
	// diagnosis tokens still match directly via the check above.
	if (untilDiagnoses.has("failed") && result.phase === "failed") {
		return "failed";
	}

	for (const pseudo of deriveWaitPseudoDiagnoses(result)) {
		if (untilDiagnoses.has(pseudo)) {
			return pseudo;
		}
	}

	return null;
}

/**
 * @param {import("../batch/reconcile.mjs").ReconciliationResult & Record<string, unknown>} result
 * @param {Set<string>} untilDiagnoses
 */
export function reconciliationMatchesUntil(result, untilDiagnoses) {
	const matched = matchReconciliationUntil(result, untilDiagnoses);
	if (matched == null) {
		return false;
	}
	// Partial-failure hold (#375): needs_retry / worker_done_missing /
	// needs_replan fire on the first failed task even while sibling lane
	// workers are still running. Hold the match until the live siblings
	// settle; terminal aliases (`failed`), success/integrate diagnoses, and
	// gate pseudos keep their current behavior so a fully terminal batch
	// never waits on imaginary siblings.
	if (WAIT_LIVE_SIBLING_GATED_DIAGNOSES.has(matched) && hasLiveSiblingLaneWorker(result)) {
		return false;
	}
	return true;
}
