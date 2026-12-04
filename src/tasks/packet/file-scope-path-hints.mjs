/**
 * Diagnostic hints for `fileScopeMustChange` paths that name no tracked file (#398).
 *
 * A path that does not exist on the base branch can never match a worker's
 * change, so contract verification fails with "no matching changes" and gives
 * no clue why. These helpers explain the likely cause in the failure message
 * and in `spine tasks validate --warnings-only`. They never change which paths
 * count as a match.
 */

import path from "node:path";
import { execFileSync } from "node:child_process";

const GLOB_CHARS = /[*?[\]{}]/;
const MAX_SUGGESTIONS = 3;
const GIT_TIMEOUT_MS = 10_000;
const GIT_MAX_BUFFER_BYTES = 64 * 1024 * 1024;

/**
 * List tracked file paths at a git ref. Returns an empty list when git fails,
 * so callers skip the hint instead of failing verification.
 *
 * @param {string} cwd Repository or worktree path.
 * @param {string} ref Branch, tag, or commit to list.
 * @returns {string[]}
 */
export function listTrackedPathsAtRef(cwd, ref) {
	try {
		const output = execFileSync("git", ["ls-tree", "-r", "--name-only", ref], {
			cwd,
			encoding: "utf-8",
			stdio: ["ignore", "pipe", "ignore"],
			timeout: GIT_TIMEOUT_MS,
			maxBuffer: GIT_MAX_BUFFER_BYTES,
		});
		return output
			.split(/\r?\n/)
			.map((line) => line.trim())
			.filter(Boolean);
	} catch {
		return [];
	}
}

/**
 * Explain why a literal `fileScopeMustChange` path names no tracked file.
 * Globs and directory patterns are skipped because they match by prefix or
 * pattern, not by one exact file.
 *
 * @param {string} pattern Declared `fileScopeMustChange` entry.
 * @param {string[]} trackedPaths Tracked paths at `ref`.
 * @param {string} ref Ref used for the tracked list; shown in the hint.
 * @returns {string | null} Hint text, or null when no hint applies.
 */
export function describeUnmatchedFileScopePath(pattern, trackedPaths, ref = "main") {
	const normalized = String(pattern ?? "").replace(/\\/g, "/").trim();
	if (!normalized || normalized.endsWith("/") || GLOB_CHARS.test(normalized)) {
		return null;
	}
	if (trackedPaths.length === 0 || trackedPaths.includes(normalized)) {
		return null;
	}

	const basename = path.posix.basename(normalized);
	const sameName = trackedPaths.filter(
		(tracked) => tracked === basename || tracked.endsWith(`/${basename}`),
	);
	if (sameName.length > 0) {
		const shown = sameName
			.slice(0, MAX_SUGGESTIONS)
			.map((tracked) => `"${tracked}"`)
			.join(", ");
		return `did you mean ${shown}? No tracked file at "${normalized}" on ${ref}.`;
	}

	const parent = path.posix.dirname(normalized);
	if (parent !== "." && !trackedPaths.some((tracked) => tracked.startsWith(`${parent}/`))) {
		return `Parent directory "${parent}/" does not exist on ${ref}.`;
	}
	return null;
}

/**
 * Failure message for a `fileScopeMustChange` pattern that matched nothing.
 * Appends a hint when one applies. Git is queried only on this failure path.
 *
 * @param {string} worktreePath Lane worktree used to read the base tree.
 * @param {string} pattern Declared `fileScopeMustChange` entry.
 * @param {string} baseRef Base branch the lane diffs against.
 * @returns {string}
 */
export function unmatchedFileScopeMessage(worktreePath, pattern, baseRef) {
	const message = `Contract fileScopeMustChange: no matching changes for ${pattern}`;
	const hint = describeUnmatchedFileScopePath(
		pattern,
		listTrackedPathsAtRef(worktreePath, baseRef),
		baseRef,
	);
	return hint ? `${message}. ${hint}` : message;
}

/**
 * Advisory warnings for `spine tasks validate --warnings-only`: one per
 * declared path that names no tracked file on `ref`.
 *
 * @param {string} projectRoot Repository root.
 * @param {string[]} patterns Declared `fileScopeMustChange` entries.
 * @param {string} ref Base branch to check against.
 * @returns {string[]}
 */
export function collectFileScopePathWarnings(projectRoot, patterns, ref) {
	if (patterns.length === 0) {
		return [];
	}
	const trackedPaths = listTrackedPathsAtRef(projectRoot, ref);
	const warnings = [];
	for (const pattern of patterns) {
		const hint = describeUnmatchedFileScopePath(pattern, trackedPaths, ref);
		if (hint) {
			warnings.push(`Contract fileScopeMustChange path "${pattern}" matches no tracked file. ${hint}`);
		}
	}
	return warnings;
}
