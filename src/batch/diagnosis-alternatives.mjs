/**
 * Alternative operator commands per diagnosis (extracted for module size budget).
 */
import { buildWorkerDoneMissingAlternatives } from "./diagnosis-worker-done-missing.mjs";
import { isPostIntegrateEvidenceTail } from "./diagnosis-tail-state.mjs";
import { isReviewInfraExitReason } from "./diagnosis-review-infra.mjs";

/**
 * @param {string} diagnosis
 * @param {object} [ctx]
 * @param {string|null} [ctx.failedTaskId]
 * @param {string|null} [ctx.batchId]
 * @param {string|null} [ctx.exitReason]
 * @param {object[]} [ctx.pendingLaneLandTasks]
 */
export function buildAlternatives(diagnosis, ctx = {}) {
	const common = ["spine status --diagnose"];

	// SP-821 / #334: needs_retry caused by a review-infrastructure exit reason
	// must take the labeled salvage-dry-run path below, even when the task also
	// sits in the pending-lane set — salvage --integrate stays forbidden there.
	const reviewInfraNeedsRetry = diagnosis === "needs_retry" && isReviewInfraExitReason(ctx.exitReason);

	if ((ctx.pendingLaneLandTasks?.length ?? 0) > 0 && !reviewInfraNeedsRetry) {
		return [
			ctx.batchId
				? `spine batch salvage --batch ${ctx.batchId} --dry-run`
				: "spine batch salvage --batch <batchId> --dry-run",
			...common,
		];
	}

	switch (diagnosis) {
		case "pending_lane_land":
			return [
				ctx.batchId
					? `spine batch salvage --batch ${ctx.batchId} --dry-run`
					: "spine batch salvage --batch <batchId> --dry-run",
				...common,
			];
		case "limbo_stale":
			return ["spine batch complete --detect-manual-merge", ...common];
		case "completed_manual":
			return ["spine batch complete --detect-manual-merge", "spine batch dismiss", ...common];
		case "human_base_diverged":
			return [
				"See operator-runbook §4.1 orch-first recovery",
				"git merge main",
				...common,
			];
		case "integrate_isolated_ok":
			return ["git pull", "spine batch complete", ...common];
		case "needs_retry":
			if (isReviewInfraExitReason(ctx.exitReason)) {
				// SP-821 / #334: salvage stays available as a dry-run inspection only,
				// explicitly labeled as landing unreviewed work.
				const salvageDryRun = ctx.batchId
					? `spine batch salvage --batch ${ctx.batchId} --dry-run (lands unreviewed work)`
					: "spine batch salvage --batch <batchId> --dry-run (lands unreviewed work)";
				return [salvageDryRun, "spine batch abort", ...common];
			}
			return ["spine batch abort", "/spine-skip-task", "/spine-resume --force", ...common];
		case "worker_orphaned":
			return ["spine batch abort", "spine batch resume --force", ...common];
		case "worker_done_missing":
			return buildWorkerDoneMissingAlternatives(ctx, common);
		case "engine_orphaned":
			return ctx.failedTaskId
				? [`spine batch retry ${ctx.failedTaskId}`, "spine batch abort", ...common]
				: ["spine batch abort", "spine batch resume --force", ...common];
		case "needs_merge":
			return ["/spine-status --diagnose", ...common];
		case "needs_integrate":
			return ["/spine-integrate", "/spine-gate", ...common];
		case "needs_replan":
			return ctx.failedTaskId
				? [`spine batch skip ${ctx.failedTaskId}`, "spine handoff", ...common]
				: ["spine handoff", ...common];
		case "running":
			// #463: the land work is already merged — batch complete is safe.
			if (isPostIntegrateEvidenceTail(ctx)) {
				return ["spine batch complete", ...common];
			}
			return ["/spine-pause", "/spine-abort", ...common];
		case "paused":
			return ["spine batch resume --force", "spine status --diagnose", ...common];
		case "failed":
			return ["/spine-retry-task", ...common];
		default:
			return common;
	}
}
