// @ts-nocheck
/**
 * FR-STALL-03A/03B: salvage inspection and optional WIP commit on stall (no `.DONE`).
 *
 * Scope (intentionally narrow): paths listed in the task File Scope plus everything
 * under the task folder in the lane worktree — not the full worktree (see brief OQ #3).
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { resolveFileScopeMode } from "../config/file-scope-mode.mjs";
import { writeJsonAtomic } from "../fs/atomic-write.mjs";
import { resolveScopedDirtyPaths } from "./heartbeat.mjs";
import { isWorkerUsageSidecarPath } from "./worker-usage-sidecar.mjs";
import { appendJournalEvent } from "./journal.mjs";
import { evidenceDir } from "./evidence.mjs";

const INDEX_CONFLICT_PORCELAIN = /^(UU|AA|DD|AU|UA|DU|UD)/;

/**
 * @param {object} [config]
 */
export function resolveSalvageConfig(config = {}) {
	const lanes = config.lanes ?? {};
	return {
		autoCommitOnStall: lanes.autoCommitOnStall === true,
		// SP-912 / #399: advisory File Scope mode bounds salvage auto-commit.
		// Throws fail-closed on invalid modes (SP-906 resolver contract).
		fileScopeMode: resolveFileScopeMode(config),
	};
}

/**
 * @param {string} worktreePath
 * @param {string[]} paths
 */
function readScopedDiffStat(worktreePath, paths) {
	if (paths.length === 0) return "";
	try {
		return execFileSync("git", ["diff", "--stat", "--", ...paths], {
			cwd: worktreePath,
			encoding: "utf-8",
			stdio: ["ignore", "pipe", "pipe"],
		}).trim();
	} catch {
		return "";
	}
}

/**
 * @param {string} worktreePath
 * @param {string[]} args
 */
function git(worktreePath, args) {
	return execFileSync("git", args, {
		cwd: worktreePath,
		encoding: "utf-8",
		stdio: ["ignore", "pipe", "pipe"],
	}).trim();
}

/**
 * @param {string} worktreePath
 */
export function hasWorktreeIndexConflicts(worktreePath) {
	for (const ref of ["MERGE_HEAD", "CHERRY_PICK_HEAD", "REVERT_HEAD"]) {
		try {
			execFileSync("git", ["rev-parse", "-q", "--verify", ref], {
				cwd: worktreePath,
				stdio: ["ignore", "pipe", "pipe"],
			});
			return true;
		} catch {
			// not in this in-progress operation
		}
	}

	try {
		const unmerged = execFileSync("git", ["ls-files", "-u"], {
			cwd: worktreePath,
			encoding: "utf-8",
			stdio: ["ignore", "pipe", "pipe"],
		}).trim();
		if (unmerged) return true;
	} catch {
		return false;
	}

	let porcelain = "";
	try {
		porcelain = execFileSync("git", ["status", "--porcelain"], {
			cwd: worktreePath,
			encoding: "utf-8",
			stdio: ["ignore", "pipe", "pipe"],
		});
	} catch {
		return false;
	}
	for (const line of porcelain.split("\n")) {
		if (!line.trim()) continue;
		if (INDEX_CONFLICT_PORCELAIN.test(line)) return true;
	}
	return false;
}

/**
 * @param {object} params
 * @param {string} [params.batchPhase]
 */
export function resolveSalvageCommitRefusal({ batchPhase, worktreePath }) {
	if (String(batchPhase ?? "") === "merging") {
		return { refused: true, reason: "merge_in_progress" };
	}
	if (hasWorktreeIndexConflicts(worktreePath)) {
		return { refused: true, reason: "index_conflicts" };
	}
	return { refused: false, reason: null };
}

/**
 * @param {object} params
 * @param {string} params.worktreePath
 * @param {string} params.taskBranch
 * @param {string} params.taskId
 * @param {string[]} params.dirtyPaths
 * @param {string} [params.batchPhase]
 * @param {import("../config/file-scope-mode.mjs").FileScopeMode} [params.fileScopeMode] Defaults to `"strict"`.
 * @param {string[]} [params.fileScopePaths] Raw File Scope entries; used only to detect an
 *   unbounded advisory scope. Strict mode ignores this entirely.
 * @returns {object} Commit attempt result; `refused: true` with `reason: "advisory_scope_unbounded"`
 *   when advisory mode has an empty File Scope (nothing may be staged), or with the historical
 *   refusal reasons otherwise.
 */
export function attemptScopedSalvageCommit({
	worktreePath,
	taskBranch,
	taskId,
	dirtyPaths,
	batchPhase,
	fileScopeMode = "strict",
	fileScopePaths,
}) {
	if (
		fileScopeMode === "advisory" &&
		(!Array.isArray(fileScopePaths) || fileScopePaths.length === 0)
	) {
		// SP-912 / #399: an unbounded advisory scope must never auto-commit lane WIP.
		// Checked before staging (and before the dirty-path check) so the refusal always
		// names the boundary problem; strict mode never reaches this branch.
		return { committed: false, refused: true, reason: "advisory_scope_unbounded" };
	}

	if (!Array.isArray(dirtyPaths) || dirtyPaths.length === 0) {
		return { committed: false, refused: true, reason: "no_scoped_dirty_paths" };
	}

	const refusal = resolveSalvageCommitRefusal({ worktreePath, batchPhase });
	if (refusal.refused) {
		return { committed: false, refused: true, reason: refusal.reason };
	}

	const iso = new Date().toISOString();
	const message = `wip(${taskId}): stall salvage ${iso}`;

	try {
		git(worktreePath, ["checkout", taskBranch]);
		git(worktreePath, ["add", "--", ...dirtyPaths]);
		git(worktreePath, ["commit", "-m", message]);
		const commitSha = git(worktreePath, ["rev-parse", "HEAD"]);
		return { committed: true, refused: false, reason: null, commitSha, message };
	} catch (err) {
		const error = err instanceof Error ? err.message : String(err);
		return { committed: false, refused: true, reason: "hook_or_commit_failed", error };
	}
}

/**
 * Worktree-wide dirty porcelain paths for advisory inspection (SP-912 / #399).
 *
 * `resolveScopedDirtyPaths` cannot express "everything except the task folder"
 * (an empty scope-prefix list matches nothing), so advisory mode with an empty
 * File Scope scans porcelain here instead (with `-uall` so untracked files are
 * never collapsed into parent directories). Parsing mirrors heartbeat.mjs so
 * both paths observe identical dirty entries; engine-owned worker-usage sidecars
 * are excluded the same way (#380), and task-folder paths are dropped so the
 * recommendation reflects product WIP only.
 *
 * @param {string} worktreePath
 * @param {string | null | undefined} taskFolder
 * @returns {string[]} Sorted dirty paths, excluding task folder and usage sidecars.
 */
function readWorktreeDirtyPaths(worktreePath, taskFolder) {
	// -uall lists every untracked file individually; plain --porcelain collapses
	// fully-untracked directories to their topmost parent, which would defeat the
	// task-folder exclusion below (e.g. `?? spine-tasks/`).
	const porcelain = git(worktreePath, ["status", "--porcelain", "-uall"]);
	if (!porcelain) return [];

	const excludedPrefixes = [];
	if (taskFolder) {
		const taskRel = path.relative(worktreePath, taskFolder);
		if (taskRel && !taskRel.startsWith("..")) {
			excludedPrefixes.push(taskRel.endsWith("/") ? taskRel : `${taskRel}/`);
			excludedPrefixes.push(taskRel);
		}
	}
	const isExcluded = (filePath) =>
		excludedPrefixes.some((prefix) => filePath === prefix || filePath.startsWith(prefix));

	const dirty = new Set();
	for (const line of porcelain.split("\n")) {
		if (!line.trim()) continue;
		let filePath = line.length > 2 && line[2] === " " ? line.slice(3) : line.slice(2);
		filePath = filePath.trim();
		const renamed = filePath.includes(" -> ") ? filePath.split(" -> ").pop()?.trim() : filePath;
		if (renamed && isWorkerUsageSidecarPath(renamed)) continue;
		if (renamed && !isExcluded(renamed)) dirty.add(renamed);
	}
	return [...dirty].sort();
}

/**
 * Inspect a lane worktree for salvageable WIP.
 *
 * Advisory mode with an empty File Scope (#399) reports the worktree-wide dirty
 * paths it finds — excluding the task folder and worker-usage sidecars — and
 * recommends `review_unbounded_wip` instead of claiming "no changes". Advisory
 * with coarse directory entries keeps the existing prefix semantics (no new
 * logic), and strict mode is unchanged.
 *
 * @param {object} params
 * @param {string} params.worktreePath
 * @param {string[]} [params.fileScopePaths]
 * @param {string} params.taskFolder
 * @param {import("../config/file-scope-mode.mjs").FileScopeMode} [params.fileScopeMode] Defaults to `"strict"`.
 */
export function inspectLaneSalvage({
	worktreePath,
	fileScopePaths = [],
	taskFolder,
	fileScopeMode = "strict",
}) {
	const scopePaths = Array.isArray(fileScopePaths) ? fileScopePaths : [];
	const advisoryUnbounded = fileScopeMode === "advisory" && scopePaths.length === 0;
	const dirtyPaths = advisoryUnbounded
		? readWorktreeDirtyPaths(worktreePath, taskFolder)
		: resolveScopedDirtyPaths(worktreePath, scopePaths, taskFolder);
	const changedFileCount = dirtyPaths.length;
	const diffStat = readScopedDiffStat(worktreePath, dirtyPaths);
	const salvageable = changedFileCount > 0;
	const recommendedAction = salvageable
		? advisoryUnbounded
			? "review_unbounded_wip"
			: "retry_with_salvage_review"
		: "no_scoped_uncommitted_changes";

	return {
		dirtyPaths,
		diffStat,
		changedFileCount,
		salvageable,
		recommendedAction,
	};
}

/**
 * @param {object} params
 * @param {boolean} params.salvageable
 * @param {string} [params.taskId]
 */
export function resolveSalvageRetryCommand({ salvageable, taskId }) {
	if (salvageable && taskId) return `spine batch retry ${taskId}`;
	return null;
}

/**
 * @param {object} params
 */
export function writeSalvageEvidence({
	projectRoot,
	batchId,
	taskId,
	inspection,
	recommendedAction,
	classification,
	salvageCommit,
}) {
	const dir = evidenceDir(projectRoot, batchId);
	fs.mkdirSync(dir, { recursive: true });
	const rel = `evidence/salvage-${taskId}.json`;
	const abs = path.join(dir, `salvage-${taskId}.json`);
	const payload = {
		taskId,
		batchId,
		classification: classification ?? null,
		salvageable: inspection.salvageable,
		changedFileCount: inspection.changedFileCount,
		dirtyPaths: inspection.dirtyPaths,
		diffStat: inspection.diffStat,
		recommendedAction,
		retryCommand: resolveSalvageRetryCommand({
			salvageable: inspection.salvageable,
			taskId,
		}),
		salvageCommit: salvageCommit ?? null,
		recordedAt: new Date().toISOString(),
	};
	writeJsonAtomic(abs, payload);
	return rel;
}

/**
 * @param {object[]} events
 * @param {string|null|undefined} taskId
 */
export function findLatestSalvageInspection(events, taskId) {
	if (!taskId) return null;
	for (let i = events.length - 1; i >= 0; i -= 1) {
		const event = events[i];
		if (event.type !== "lane.salvage_inspection") continue;
		if (event.taskId !== taskId) continue;
		return event.payload && typeof event.payload === "object" ? event.payload : {};
	}
	return null;
}

/**
 * Run salvage inspection, journal, and evidence for a terminal worker failure without `.DONE`.
 *
 * @param {object} params
 */
export function recordTaskFailureSalvage({
	projectRoot,
	batchId,
	laneNumber,
	laneId,
	taskId,
	correlationId,
	worktreePath,
	fileScopePaths = [],
	taskFolder,
	workerResult,
	config,
	batchPhase,
	taskBranch,
}) {
	if (workerResult.doneFound) return {};
	if (workerResult.classification === "aborted") return {};

	const salvageConfig = resolveSalvageConfig(config);
	const inspection = inspectLaneSalvage({
		worktreePath,
		fileScopePaths,
		taskFolder,
		fileScopeMode: salvageConfig.fileScopeMode,
	});
	const retryCommand = resolveSalvageRetryCommand({
		salvageable: inspection.salvageable,
		taskId,
	});
	const recommendedAction =
		retryCommand ??
		(inspection.salvageable ? "review_scoped_changes" : "spine status --diagnose");

	appendJournalEvent(projectRoot, batchId, "lane.salvage_inspection", {
		laneNumber,
		laneId,
		taskId,
		correlationId,
		classification: workerResult.classification ?? null,
		dirtyPaths: inspection.dirtyPaths,
		diffStat: inspection.diffStat,
		changedFileCount: inspection.changedFileCount,
		salvageable: inspection.salvageable,
		recommendedAction,
		retryCommand,
	});

	let salvageCommit = null;
	if (salvageConfig.autoCommitOnStall && inspection.salvageable && taskBranch) {
		const result = attemptScopedSalvageCommit({
			worktreePath,
			taskBranch,
			taskId,
			dirtyPaths: inspection.dirtyPaths,
			batchPhase,
			fileScopeMode: salvageConfig.fileScopeMode,
			fileScopePaths,
		});
		salvageCommit = {
			committed: result.committed === true,
			refused: result.refused === true,
			reason: result.reason ?? null,
			commitSha: result.commitSha ?? null,
			message: result.message ?? null,
			error: result.error ?? null,
		};
		appendJournalEvent(projectRoot, batchId, "lane.salvage_commit", {
			laneNumber,
			laneId,
			taskId,
			correlationId,
			...salvageCommit,
			dirtyPaths: inspection.dirtyPaths,
		});
	}

	const salvageEvidenceRef = writeSalvageEvidence({
		projectRoot,
		batchId,
		taskId,
		inspection,
		recommendedAction,
		classification: workerResult.classification,
		salvageCommit,
	});

	return {
		salvageable: inspection.salvageable,
		changedFileCount: inspection.changedFileCount,
		salvageEvidenceRef,
		retryCommand,
		salvageCommitted: salvageCommit?.committed === true,
		salvageCommitSha: salvageCommit?.commitSha ?? null,
		salvageCommitRefused: salvageCommit?.refused === true,
		salvageCommitReason: salvageCommit?.reason ?? null,
	};
}
