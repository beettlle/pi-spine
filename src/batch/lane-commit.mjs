// @ts-nocheck
/**
 * Auto-commit lane worktree before merge (TP-015, FR-WORK-02/03).
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { filterGitignoredPaths, gitAddFilteredPaths } from "./git-helpers.mjs";
import { loadSpineConfig } from "../config/spine-config-load.mjs";
import { resolveLaneCommitKeepPaths } from "../config/spine-config-schema.mjs";
import { isPathUnderKeptRoot } from "./lane-commit-keep-paths.mjs";
import {
	classifyGitignoredPaths,
	formatGitignoredRemediationMessage,
	isGitignoredArtifactPath,
	sanitizeGitignoredArtifactsBeforeLaneCommit,
} from "./lane-dirty-check.mjs";
import { gitExec } from "./git-exec.mjs";
import { isWorkerUsageSidecarPath } from "./worker-usage-sidecar.mjs";
import { deriveMatrixRowId } from "../planner/matrix.mjs";
import { parseContract, parsePrompt } from "../tasks/packet/parse-prompt.mjs";
import { substituteMatrixVariables } from "../planner/matrix.mjs";
import {
	hasReleaseCriticalContract,
	shouldEnforceStubContractAtLaneCommit,
	verifyStubFileScopeMustChange,
} from "./contract-verify.mjs";
import { DEFAULT_WORKTREE_SETUP_IGNORE_PATHS } from "../config/spine-config-load.mjs";

/**
 * Expand `{matrix.<column>}` fileScopeMustChange patterns across every matrix row
 * so the stub file-scope check matches concrete per-row output paths. Non-matrix
 * patterns (and non-matrix tasks) pass through unchanged.
 *
 * @param {string[]} patterns
 * @param {Array<Record<string, string>>} matrixRows
 * @returns {string[]}
 */
export function expandMatrixFileScopePatterns(patterns, matrixRows) {
	if (!Array.isArray(patterns) || patterns.length === 0) return patterns;
	if (!Array.isArray(matrixRows) || matrixRows.length === 0) return patterns;
	/** @type {Set<string>} */
	const expanded = new Set();
	for (const pattern of patterns) {
		let anySubstituted = false;
		if (typeof pattern === "string" && pattern.includes("{matrix.")) {
			for (const row of matrixRows) {
				try {
					expanded.add(substituteMatrixVariables(pattern, row));
					anySubstituted = true;
				} catch {
					// Unknown column reference — fall through to keep the original pattern.
				}
			}
		}
		if (!anySubstituted) expanded.add(pattern);
	}
	return [...expanded];
}

/**
 * @param {string} worktreePath
 * @param {string[]} args
 * @param {string} [projectRoot]
 */
function git(worktreePath, args, projectRoot) {
	return gitExec(worktreePath, args, { projectRoot: projectRoot ?? worktreePath });
}

/**
 * Production default porcelain read: `git status --porcelain` for a worktree.
 *
 * @param {string} worktreePath
 */
export function defaultGitPorcelain(worktreePath) {
	return execFileSync("git", ["status", "--porcelain"], {
		cwd: worktreePath,
		encoding: "utf-8",
		stdio: ["ignore", "pipe", "pipe"],
		maxBuffer: 10 * 1024 * 1024,
	}).trim();
}

/**
 * Current porcelain implementation. Defaults to {@link defaultGitPorcelain}; tests
 * swap it via `setGitPorcelainForTesting` in `lane-commit-testing.mjs`, which
 * production code never imports (SP-1021 / #318 — no env hooks).
 *
 * @type {(worktreePath: string) => string}
 */
let gitPorcelainImpl = defaultGitPorcelain;

/**
 * Seam plumbing for `lane-commit-testing.mjs` — swap to `impl`, or restore the
 * production default when `impl` is not a function. Production code never calls this.
 *
 * @param {((worktreePath: string) => string) | undefined} [impl]
 */
export function setGitPorcelainImpl(impl) {
	gitPorcelainImpl = typeof impl === "function" ? impl : defaultGitPorcelain;
}

/**
 * `git status --porcelain` output for a worktree (trimmed). Injectable seam —
 * default behavior is unchanged for production callers.
 *
 * @param {string} worktreePath
 */
export function gitPorcelain(worktreePath) {
	return gitPorcelainImpl(worktreePath);
}

/**
 * @param {string} line
 * @returns {string | null}
 */
function extractPorcelainPath(line) {
	if (!line.trim()) return null;
	let filePath = line.length > 2 && line[2] === " " ? line.slice(3) : line.slice(2);
	filePath = filePath.trim();
	if (!filePath) return null;
	if (filePath.includes(" -> ")) {
		return filePath.split(" -> ").pop()?.trim() ?? null;
	}
	return filePath;
}

/**
 * @param {string} filePath
 * @param {string} pattern
 */
function pathMatchesIgnorePattern(filePath, pattern) {
	if (!pattern || typeof pattern !== "string") return false;
	const normalizedPattern = pattern.replace(/\\/g, "/");
	const normalizedPath = filePath.replace(/\\/g, "/");
	if (normalizedPath === normalizedPattern) return true;
	return path.posix.basename(normalizedPath) === normalizedPattern;
}

/**
 * Local fileScope check (avoid importing lane-dirty-check-git — circular via filterPorcelain).
 *
 * @param {string} filePath
 * @param {string[]} [fileScopePaths]
 */
function isPathInFileScope(filePath, fileScopePaths) {
	if (!filePath || !Array.isArray(fileScopePaths) || fileScopePaths.length === 0) {
		return false;
	}
	const normalizedPath = filePath.replace(/\\/g, "/");
	for (const rel of fileScopePaths) {
		if (!rel || typeof rel !== "string") continue;
		const normalized = rel.replace(/\\/g, "/");
		const prefix = normalized.endsWith("/") ? normalized : `${normalized}/`;
		if (normalizedPath === normalized || normalizedPath.startsWith(prefix)) {
			return true;
		}
	}
	return false;
}

/**
 * Hook ignore path unless task fileScope explicitly lists it (SP-640 / #200).
 *
 * @param {string} filePath
 * @param {string[]} ignorePatterns
 * @param {string[]} [fileScopePaths]
 */
function shouldSkipHookIgnorePath(filePath, ignorePatterns, fileScopePaths) {
	if (!Array.isArray(ignorePatterns) || ignorePatterns.length === 0) return false;
	if (isPathInFileScope(filePath, fileScopePaths)) return false;
	return ignorePatterns.some((pattern) => pathMatchesIgnorePattern(filePath, pattern));
}

/**
 * Drop porcelain lines whose path matches any ignore pattern (basename or full path).
 * Paths listed in `fileScopePaths` are kept even when they match ignore patterns.
 *
 * @param {string} porcelain
 * @param {string[]} ignorePatterns
 * @param {string[]} [fileScopePaths]
 */
export function filterPorcelain(porcelain, ignorePatterns, fileScopePaths = []) {
	if (!porcelain?.trim()) return "";
	if (!Array.isArray(ignorePatterns) || ignorePatterns.length === 0) {
		return porcelain;
	}

	const kept = [];
	for (const line of porcelain.split("\n")) {
		if (!line.trim()) continue;
		const filePath = extractPorcelainPath(line);
		if (!filePath) {
			kept.push(line);
			continue;
		}
		if (shouldSkipHookIgnorePath(filePath, ignorePatterns, fileScopePaths)) continue;
		kept.push(line);
	}
	return kept.length === 0 ? "" : kept.join("\n");
}

/**
 * Commits on `headRef` not reachable from `baseRef`.
 *
 * @param {string} projectRoot
 * @param {string} baseRef
 * @param {string} headRef
 */
export function countCommitsAhead(projectRoot, baseRef, headRef) {
	const count = execFileSync("git", ["rev-list", "--count", `${baseRef}..${headRef}`], {
		cwd: projectRoot,
		encoding: "utf-8",
		stdio: ["ignore", "pipe", "pipe"],
		maxBuffer: 10 * 1024 * 1024,
	}).trim();
	return Number.parseInt(count, 10) || 0;
}

/**
 * @param {string} worktreePath
 */
function listIgnoredUntrackedPaths(worktreePath) {
	const output = execFileSync("git", ["ls-files", "-o", "-i", "--exclude-standard"], {
		cwd: worktreePath,
		encoding: "utf-8",
		stdio: ["ignore", "pipe", "pipe"],
		maxBuffer: 10 * 1024 * 1024,
	}).trim();
	if (!output) return [];
	return output.split("\n").map((line) => line.trim()).filter(Boolean);
}

/**
 * @param {string} porcelain
 * @returns {string[]}
 */
function listPorcelainPaths(porcelain) {
	if (!porcelain?.trim()) return [];
	return porcelain
		.split("\n")
		.map((line) => extractPorcelainPath(line))
		.filter((entry) => Boolean(entry));
}

/**
 * Stage and commit uncommitted lane work when the worker left a `.DONE` marker.
 *
 * @param {object} params
 * @param {string} params.worktreePath
 * @param {string} params.taskBranch
 * @param {string} params.taskId
 * @param {string} params.batchId
 * @param {string} params.taskFolder Absolute path to task folder (for `.DONE` check)
 * @param {string} [params.projectRoot] Main repo root for git identity resolution
 * @param {string} [params.baseBranch] Base branch for stub contract diff (default main)
 * @param {string[]} [params.ignorePatterns] Hook paths to skip (default includes `.venv`)
 * @param {string[]} [params.fileScopePaths] Task fileScope — paths here are never skipped
 * @param {string[]} [params.canceledMatrixRowIds] Row ids canceled by the operator (#230) — their expanded fileScope patterns are excluded
 * @param {string[]} [params.keepPaths] Gitignored roots to preserve (default `lanes.laneCommitKeepPaths`, `.review/`)
 * @returns {{ ok: true, committed: boolean, commitSha?: string, skippedGitignoredPaths?: string[], skippedIgnorePaths?: string[] } | { ok: false, error: string, failureClass: string, gitignoredPaths?: string[] }}
 */
export function commitLaneWorktree({
	worktreePath,
	taskBranch,
	taskId,
	batchId,
	taskFolder,
	projectRoot,
	baseBranch = "main",
	ignorePatterns,
	fileScopePaths = [],
	canceledMatrixRowIds = [],
	keepPaths,
}) {
	const identityRoot = projectRoot ?? worktreePath;
	const spineConfig = loadSpineConfig(identityRoot).config;
	const effectiveIgnorePatterns = Array.isArray(ignorePatterns)
		? ignorePatterns
		: [...DEFAULT_WORKTREE_SETUP_IGNORE_PATHS];
	const effectiveKeepPaths = Array.isArray(keepPaths)
		? keepPaths
		: resolveLaneCommitKeepPaths({ config: spineConfig ?? {} });
	try {
		const porcelain = gitPorcelain(worktreePath);
		const dirtyPaths = listPorcelainPaths(porcelain);
		const skippedIgnorePaths = dirtyPaths.filter((filePath) =>
			shouldSkipHookIgnorePath(filePath, effectiveIgnorePatterns, fileScopePaths),
		);
		const stageCandidatePaths = dirtyPaths.filter(
			(filePath) => !shouldSkipHookIgnorePath(filePath, effectiveIgnorePatterns, fileScopePaths),
		);
		const ignoredUntrackedPaths = listIgnoredUntrackedPaths(worktreePath).filter(
			(filePath) => !isPathUnderKeptRoot(filePath, effectiveKeepPaths),
		);
		// Only-hook-noise dirty (e.g. untracked `.venv` symlink) is not a DirtyWorktree failure.
		if (stageCandidatePaths.length === 0 && ignoredUntrackedPaths.length === 0) {
			return {
				ok: true,
				committed: false,
				skippedIgnorePaths,
			};
		}

		const donePath = path.join(taskFolder, ".DONE");
		if (!fs.existsSync(donePath)) {
			return {
				ok: false,
				error: `Lane worktree has uncommitted changes but ${path.basename(taskFolder)}/.DONE is missing — worker did not finish cleanly`,
				failureClass: "DirtyWorktree",
			};
		}

		if (shouldEnforceStubContractAtLaneCommit(donePath)) {
			const promptPath = path.join(taskFolder, "PROMPT.md");
			const promptText = fs.existsSync(promptPath)
				? fs.readFileSync(promptPath, "utf-8")
				: "";
			const parsedContract = promptText
				? parseContract(promptText, { contract: spineConfig?.contract })
				: { fileScopeMustChange: [] };
			if (hasReleaseCriticalContract(parsedContract)) {
				// Matrix tasks carry `{matrix.<column>}` placeholders in fileScopeMustChange.
				// Expand them across every matrix row so the stub check matches the
				// concrete per-row output paths the rows actually produced.
			const prompt = promptText ? parsePrompt(promptText) : null;
			const matrixRows = Array.isArray(prompt?.matrix) ? prompt.matrix : [];
			// Canceled rows (#230) are operator exclusions — they never execute and
			// produce no output, so their expanded fileScopeMustChange patterns must
			// not gate the lane commit.
			const canceledRowIds = new Set(
				Array.isArray(canceledMatrixRowIds) ? canceledMatrixRowIds : [],
			);
			const activeMatrixRows =
				canceledRowIds.size === 0
					? matrixRows
					: matrixRows.filter(
							(row) => !canceledRowIds.has(deriveMatrixRowId(row, prompt?.matrixColumns ?? [])),
						);
			const effectiveContract =
				matrixRows.length > 0
					? {
							...parsedContract,
							fileScopeMustChange: expandMatrixFileScopePatterns(
								parsedContract.fileScopeMustChange,
								activeMatrixRows,
							),
					  }
					: parsedContract;
				const scopeCheck = verifyStubFileScopeMustChange(
					worktreePath,
					effectiveContract,
					baseBranch,
					stageCandidatePaths,
				);
				if (!scopeCheck.ok) {
					return {
						ok: false,
						error: `Stub worker completed without required file-scope changes: ${scopeCheck.failures.join("; ")}`,
						failureClass: "stub",
					};
				}
			}
		}

		const { stageable, skipped: gitignoredDirtyPaths } = filterGitignoredPaths(
			worktreePath,
			stageCandidatePaths,
		);
		const gitignoredCandidates = [
			...new Set([...gitignoredDirtyPaths, ...ignoredUntrackedPaths]),
		].filter((filePath) => !isPathUnderKeptRoot(filePath, effectiveKeepPaths));
		// SP-976: the runner rewrites the engine-owned worker usage sidecar after the
		// worker exits, so it is present at lane-commit time through no fault of the
		// worker. It never contributes to the fail-closed GitignoredDirtyWorktree decision.
		const sidecarSkippedPaths = gitignoredCandidates.filter((filePath) =>
			isWorkerUsageSidecarPath(filePath),
		);
		let gitignoredPaths = gitignoredCandidates.filter(
			(filePath) => !isWorkerUsageSidecarPath(filePath),
		);
		if (stageable.length === 0 && gitignoredPaths.length > 0) {
			let { indexTracked, worktreeOnly } = classifyGitignoredPaths(worktreePath, gitignoredPaths);
			// SP-659 / #206: marked artifacts may regenerate after the pre-commit sanitize.
			// Re-clean once before fail-closed GitignoredDirtyWorktree.
			const worktreeOnlyMarkedArtifacts =
				indexTracked.length === 0 &&
				worktreeOnly.length > 0 &&
				worktreeOnly.every((filePath) => isGitignoredArtifactPath(filePath));
			if (worktreeOnlyMarkedArtifacts) {
				sanitizeGitignoredArtifactsBeforeLaneCommit(worktreePath, {
					projectRoot: identityRoot,
					keepPaths: effectiveKeepPaths,
				});
				gitignoredPaths = listIgnoredUntrackedPaths(worktreePath)
					.filter((filePath) => !isPathUnderKeptRoot(filePath, effectiveKeepPaths))
					.filter((filePath) => !isWorkerUsageSidecarPath(filePath));
				if (gitignoredPaths.length === 0) {
					return {
						ok: true,
						committed: false,
						skippedIgnorePaths,
						skippedGitignoredPaths: [...gitignoredDirtyPaths, ...ignoredUntrackedPaths],
					};
				}
				({ indexTracked, worktreeOnly } = classifyGitignoredPaths(worktreePath, gitignoredPaths));
			}
			if (indexTracked.length === 0 && worktreeOnly.length === 0) {
				return {
					ok: true,
					committed: false,
					skippedIgnorePaths,
					skippedGitignoredPaths: gitignoredPaths,
				};
			}
			return {
				ok: false,
				error: formatGitignoredRemediationMessage(indexTracked, worktreeOnly),
				failureClass: "GitignoredDirtyWorktree",
				gitignoredPaths: [...indexTracked, ...worktreeOnly],
			};
		}

		if (stageable.length === 0) {
			return {
				ok: true,
				committed: false,
				skippedIgnorePaths,
				skippedGitignoredPaths: [...gitignoredPaths, ...sidecarSkippedPaths],
			};
		}

		const currentBranch = git(worktreePath, ["rev-parse", "--abbrev-ref", "HEAD"], identityRoot);
		if (currentBranch !== taskBranch) {
			git(worktreePath, ["checkout", taskBranch], identityRoot);
		}
		const addResult = gitAddFilteredPaths(worktreePath, stageable, { projectRoot: identityRoot });
		const message = `feat(${taskId}): batch ${batchId} worker completion`;
		git(worktreePath, ["commit", "-m", message], identityRoot);
		const commitSha = git(worktreePath, ["rev-parse", "HEAD"], identityRoot);
		// SP-659 / #206: post-commit hooks may regenerate marked gitignored artifacts.
		sanitizeGitignoredArtifactsBeforeLaneCommit(worktreePath, {
			projectRoot: identityRoot,
			keepPaths: effectiveKeepPaths,
		});
		return {
			ok: true,
			committed: true,
			commitSha,
			skippedGitignoredPaths: [...addResult.skipped, ...gitignoredPaths, ...sidecarSkippedPaths],
			skippedIgnorePaths,
		};
	} catch (err) {
		const message = err instanceof Error ? err.message : String(err);
		return {
			ok: false,
			error: `Failed to commit lane worktree: ${message}`,
			failureClass: "DirtyWorktree",
		};
	}
}
