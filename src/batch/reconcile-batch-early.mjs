/**
 * Early-exit responses for missing / unreadable batch state (SP-606 extract).
 * Kept separate so reconcile-batch.mjs stays under the 500 LOC batch module cap.
 */

import { macroPhaseLabel } from "./macro-phase.mjs";
import { clearLightReconcileCache } from "./reconcile-light-cache.mjs";

/**
 * @param {{ path?: string|null, raw?: object|null, parseError?: string|null }} loaded
 * @returns {Record<string, any>|null}
 */
export function reconcileBatchLoadFailure(loaded) {
	if (!loaded.path && !loaded.raw) {
		clearLightReconcileCache();
		return {
			diagnosis: null,
			headline: "No active batch — ready to plan or start",
			suggestedCommand: "spine preflight",
			alternatives: ["spine plan all"],
			batchId: null,
			batchStatePath: null,
			phase: null,
			macroPhase: "idle",
			macroPhaseLabel: macroPhaseLabel("idle"),
			signals: { idle: true, macroPhase: "idle" },
		};
	}

	if (loaded.parseError) {
		return {
			diagnosis: "failed",
			headline: `Cannot parse batch state: ${loaded.parseError}`,
			suggestedCommand: "spine status --diagnose",
			alternatives: ["spine doctor"],
			batchId: null,
			batchStatePath: loaded.path,
			phase: null,
			macroPhase: "failed",
			macroPhaseLabel: macroPhaseLabel("failed"),
			signals: { parseError: loaded.parseError, macroPhase: "failed" },
		};
	}

	return null;
}

/**
 * @param {{ path?: string|null }} loaded
 * @returns {Record<string, any>}
 */
export function reconcileBatchUnreadable(loaded) {
	return {
		diagnosis: "failed",
		headline: "Batch state is unreadable",
		suggestedCommand: "spine status --diagnose",
		batchId: null,
		batchStatePath: loaded.path,
		phase: null,
		macroPhase: "failed",
		macroPhaseLabel: macroPhaseLabel("failed"),
		signals: { unreadable: true, macroPhase: "failed" },
	};
}
