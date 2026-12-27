// @ts-nocheck
/**
 * Wave merge failure diagnosis helpers (SP-338 / GitHub #29).
 */

import {
	isGitignoredArtifactPath,
	listGitignoredArtifactRoots,
} from "./lane-dirty-check.mjs";
import { isGateReadyHeadlineContext } from "./diagnosis-gate-ready.mjs";

const GITIGNORED_MERGE_FAILURE_CLASSES = new Set(["merge_failed_gitignored", "GitignoredDirtyWorktree"]);

/** Diagnoses that outrank historical GitignoredDirtyWorktree / merge-gitignored remediation (#205). */
const PRIMARY_OVER_GITIGNORED_DIAGNOSES = new Set(["worker_orphaned", "engine_orphaned"]);

/**
 * Prefer gate-ready / orphan (latest primary failure) over stale gitignored merge headlines (#195 / #205).
 * Keep mergeGitignoredFailure in diagnose signals; only demote the headline/command preference.
 *
 * @param {string} diagnosis
 * @param {object} [ctx]
 * @returns {boolean}
 */
export function shouldPreferPrimaryOverGitignoredHeadline(diagnosis, ctx = {}) {
	if (isGateReadyHeadlineContext(diagnosis, ctx)) {
		return true;
	}
	if (PRIMARY_OVER_GITIGNORED_DIAGNOSES.has(diagnosis)) {
		return true;
	}
	return false;
}

/**
 * @param {object} [ctx]
 * @param {string|null} [ctx.exitReason]
 * @param {string|null} [ctx.failureClass]
 * @param {string|null} [ctx.lastError]
 * @param {object[]} [ctx.journalEvents]
 * @returns {boolean}
 */
export function inferMergeGitignoredFailure(ctx = {}) {
	const { exitReason, failureClass, lastError, journalEvents } = ctx;
	if (GITIGNORED_MERGE_FAILURE_CLASSES.has(exitReason ?? "")) return true;
	if (GITIGNORED_MERGE_FAILURE_CLASSES.has(failureClass ?? "")) return true;

	const haystackParts = [exitReason, failureClass, lastError];
	if (Array.isArray(journalEvents)) {
		for (const event of journalEvents) {
			if (event.type !== "batch.merge_failed" && event.type !== "task.failed") continue;
			const payload = event.payload && typeof event.payload === "object" ? event.payload : {};
			haystackParts.push(
				payload.failureClass,
				payload.classification,
				payload.error,
				payload.output,
			);
		}
	}
	const haystack = haystackParts.filter(Boolean).join("\n").toLowerCase();
	return (
		haystack.includes("gitignored dirty files only") ||
		haystack.includes("merge_failed_gitignored") ||
		haystack.includes("gitignoreddirtyworktree") ||
		(haystack.includes("git add") && haystack.includes("ignored"))
	);
}

/**
 * SP-992 / #461: build the gitignored-dirt repair from the classification the
 * engine already records — worktree-only artifacts are cleaned inside the lane
 * worktree, index-tracked paths are unstaged from the index on the lane branch.
 * Every git command is scoped with `git -C <laneWorktree>`: the lane branch is
 * checked out inside the lane worktree, so `git checkout <task-branch>` from
 * the operator checkout cannot work and must never be suggested.
 *
 * @param {string|null|undefined} taskBranch retained for call compatibility;
 *   no longer drives a `git checkout` hint (SP-992)
 * @param {string[]|null|undefined} gitignoredPaths
 * @param {object} [repairCtx]
 * @param {string|null} [repairCtx.laneWorktree] lane worktree path; falls back
 *   to a `<lane-worktree>` placeholder when unknown
 * @param {string|null} [repairCtx.failedTaskId]
 * @param {string|null} [repairCtx.taskStatus] "failed" → `spine batch retry`
 *   follow-up instead of `spine batch resume --force` (a failed task is not
 *   pending, so `resume --force` prints "No pending tasks to resume.")
 * @param {string|null} [repairCtx.classification] "index_tracked" |
 *   "worktree_only" | "mixed"
 * @param {string|null} [repairCtx.lastError] wording-based classification fallback
 * @returns {string}
 */
export function buildGitignoredMergeRepairCommand(taskBranch, gitignoredPaths, repairCtx = {}) {
	const worktreeHint =
		typeof repairCtx.laneWorktree === "string" && repairCtx.laneWorktree.trim().length > 0
			? repairCtx.laneWorktree
			: "<lane-worktree>";
	const paths =
		Array.isArray(gitignoredPaths) && gitignoredPaths.length > 0
			? gitignoredPaths.slice(0, GITIGNORED_REPAIR_PATH_LIMIT)
			: null;
	const repairKind = resolveGitignoredRepairKind(gitignoredPaths, repairCtx);
	const repairSteps = [];
	if (repairKind === "index_tracked" || repairKind === "mixed") {
		repairSteps.push(`git -C ${worktreeHint} rm -r --cached -- ${pathHintOr(paths)}`);
	}
	if (repairKind === "worktree_only" || repairKind === "mixed") {
		repairSteps.push(`git -C ${worktreeHint} clean -fdX -- ${pathHintOr(paths)}`);
	}
	return `${repairSteps.join(" && ")} && ${buildGitignoredFollowUpCommand(repairCtx)}`;
}

/**
 * @param {unknown[]} mergeResults
 * @param {string|null|undefined} lastError
 * @returns {{
 *   mergeFailed: boolean,
 *   failedMerges: number,
 *   failedWaveIndex: number | null,
 *   failedLane: number | null,
 *   lastError: string | null,
 * }}
 */
export function summarizeMergeFailures(mergeResults, lastError = null) {
	const results = Array.isArray(mergeResults) ? mergeResults : [];
	const failedEntries = results.filter(
		(entry) => String(entry?.status ?? "").toLowerCase() === "failed",
	);
	if (failedEntries.length === 0) {
		return {
			mergeFailed: false,
			failedMerges: 0,
			failedWaveIndex: null,
			failedLane: null,
			lastError: lastError ? String(lastError) : null,
		};
	}

	const latestFailed = failedEntries.reduce((latest, entry) => {
		const waveIndex = Number(entry?.waveIndex);
		if (!Number.isFinite(waveIndex)) return latest;
		if (!latest) return entry;
		return Number(latest.waveIndex) > waveIndex ? latest : entry;
	}, null);

	const failedWaveIndex = Number(latestFailed?.waveIndex);
	const failedLaneRaw = latestFailed?.failedLane;
	const failedLane =
		failedLaneRaw == null || failedLaneRaw === ""
			? null
			: Number(failedLaneRaw);
	const resolvedLastError =
		lastError ??
		latestFailed?.failureReason ??
		latestFailed?.error ??
		null;

	return {
		mergeFailed: true,
		failedMerges: failedEntries.length,
		failedWaveIndex: Number.isFinite(failedWaveIndex) ? failedWaveIndex : null,
		failedLane: Number.isFinite(failedLane) ? failedLane : null,
		lastError: resolvedLastError ? String(resolvedLastError) : null,
	};
}

/**
 * Repair classifications for gitignored dirt (SP-992 / #461).
 *
 * - "worktree_only": files exist only in the lane worktree (never in the git
 *   index) — remove with `git clean -fdX` inside the lane worktree.
 * - "index_tracked": files are tracked in the lane branch index despite being
 *   ignored — unstage with `git rm -r --cached` inside the lane worktree.
 * - "mixed": both variants are present — both commands are needed.
 */
const GITIGNORED_REPAIR_CLASSIFICATIONS = new Set(["index_tracked", "worktree_only", "mixed"]);

const GITIGNORED_REPAIR_PATH_LIMIT = 5;

/** Legacy stet heuristic (#288): runtime artifacts are never index-tracked. */
const STET_RUNTIME_CLEAN_ROOTS = new Set([".review", ".spine/runtime"]);

/** Wording markers in `formatGitignoredRemediationMessage` / journal payloads. */
const GITIGNORED_CLEAN_HINT_MARKERS = ["git clean -fdx", "not in git index", "worktree-only artifacts"];
const GITIGNORED_CACHE_HINT_MARKERS = ["git rm --cached", "remove from the index", "index-tracked paths"];

/**
 * @param {unknown} text
 * @param {string[]} markers
 * @returns {boolean}
 */
function gitignoredTextHasAnyMarker(text, markers) {
	const haystack = String(text ?? "").toLowerCase();
	return markers.some((marker) => haystack.includes(marker));
}

/**
 * @param {unknown} text
 * @returns {string|null}
 */
function classifyGitignoredRepairText(text) {
	if (!text) return null;
	const prefersClean = gitignoredTextHasAnyMarker(text, GITIGNORED_CLEAN_HINT_MARKERS);
	const prefersCached = gitignoredTextHasAnyMarker(text, GITIGNORED_CACHE_HINT_MARKERS);
	if (prefersClean && prefersCached) return "mixed";
	if (prefersClean) return "worktree_only";
	if (prefersCached) return "index_tracked";
	return null;
}

/**
 * Infer the gitignored repair classification from evidence the engine already
 * records (SP-992 / #461): the remediation wording in `task.failed` /
 * `batch.merge_failed` journal payloads (e.g. "not in git index" for
 * worktree-only artifacts), falling back to the batch lastError. Returns
 * "index_tracked", "worktree_only", "mixed", or null when the evidence does
 * not distinguish the two cases.
 *
 * @param {object[]|null|undefined} journalEvents
 * @param {string|null|undefined} lastError
 * @returns {string|null}
 */
export function inferGitignoredRepairClassification(journalEvents, lastError = null) {
	if (Array.isArray(journalEvents)) {
		for (let index = journalEvents.length - 1; index >= 0; index -= 1) {
			const event = journalEvents[index];
			if (event?.type !== "task.failed" && event?.type !== "batch.merge_failed") continue;
			const payload = event.payload && typeof event.payload === "object" ? event.payload : {};
			const classification = classifyGitignoredRepairText(payload.output ?? payload.error);
			if (classification) return classification;
		}
	}
	return classifyGitignoredRepairText(lastError);
}

/**
 * @param {string[]|null} paths
 * @returns {string}
 */
function pathHintOr(paths) {
	return paths && paths.length > 0 ? paths.join(" ") : "<gitignored-paths>";
}

/**
 * @param {string[]|null|undefined} gitignoredPaths
 * @param {object} repairCtx
 * @returns {string}
 */
function resolveGitignoredRepairKind(gitignoredPaths, repairCtx) {
	const explicit = String(repairCtx.classification ?? "").toLowerCase();
	if (GITIGNORED_REPAIR_CLASSIFICATIONS.has(explicit)) return explicit;
	const inferred = inferGitignoredRepairClassification(null, repairCtx.lastError);
	if (inferred) return inferred;
	if (Array.isArray(gitignoredPaths) && gitignoredPaths.length > 0) {
		const artifactRoots = listGitignoredArtifactRoots(gitignoredPaths);
		const stetRuntimeOnly =
			artifactRoots.length > 0 &&
			artifactRoots.every((root) => STET_RUNTIME_CLEAN_ROOTS.has(root)) &&
			gitignoredPaths.every((p) => isGitignoredArtifactPath(p));
		if (stetRuntimeOnly) return "worktree_only";
	}
	// Unknown classification: index-tracked is the safe default for merge-time
	// gitignored failures (the lane committed the paths despite .gitignore).
	return "index_tracked";
}

/**
 * @param {object} repairCtx
 * @returns {string}
 */
function buildGitignoredFollowUpCommand(repairCtx) {
	const taskStatus = String(repairCtx.taskStatus ?? "").toLowerCase();
	if (taskStatus === "failed") {
		return repairCtx.failedTaskId
			? `spine batch retry ${repairCtx.failedTaskId} && spine batch resume`
			: "spine batch retry && spine batch resume";
	}
	// Merge-level dirt: the wave merge is still pending, so a forced resume re-runs it.
	return "spine batch resume --force";
}

/**
 * @param {string} batchLabel
 * @param {object} ctx
 * @param {number|null} [ctx.failedWaveIndex]
 * @param {number|null} [ctx.failedLane]
 * @param {string|null} [ctx.lastError]
 * @param {number} [ctx.succeededTasks]
 * @param {number} [ctx.totalTasks]
 */
export function buildMergeFailureHeadline(batchLabel, ctx = {}) {
	const waveNumber =
		ctx.failedWaveIndex == null ? "?" : String(Number(ctx.failedWaveIndex) + 1);
	const laneLabel =
		ctx.failedLane == null ? "unknown lane" : `lane-${ctx.failedLane}`;
	const progress =
		ctx.totalTasks != null && ctx.succeededTasks != null
			? ` (${ctx.succeededTasks}/${ctx.totalTasks} tasks succeeded)`
			: "";
	const errorSuffix = ctx.lastError ? `: ${ctx.lastError}` : "";
	return `${batchLabel} failed: wave ${waveNumber} merge conflict on ${laneLabel}${progress}${errorSuffix}`;
}
