import fs from "node:fs";
import path from "node:path";

export const SPINE_GITIGNORE_ENTRIES = [
	".pi/",
	".spine/runtime/",
	".spine/batch-state.json",
	".spine/batch-history.json",
	".spine/run-metrics.jsonl",
	".worktrees/",
];

const SPINE_GITIGNORE_HEADER = "# pi-spine runtime";

/**
 * @typedef {Object} GitignoreResult
 * @property {boolean} created whether .gitignore was newly created
 * @property {string[]} added entries appended by this call
 * @property {string[]} skipped entries already present
 */

/**
 * Append the pi-spine runtime entries to `<projectRoot>/.gitignore` (idempotent).
 *
 * @param {string} projectRoot
 * @param {{ dryRun?: boolean }} [options]
 * @returns {GitignoreResult}
 */
export function ensureGitignoreEntries(projectRoot, { dryRun = false } = {}) {
	const gitignorePath = path.join(projectRoot, ".gitignore");
	const fileExists = fs.existsSync(gitignorePath);
	const existingContent = fileExists ? fs.readFileSync(gitignorePath, "utf-8") : "";
	const existingLines = new Set(existingContent.split(/\r?\n/).map((line) => line.trim()));

	const added = [];
	const skipped = [];

	for (const entry of SPINE_GITIGNORE_ENTRIES) {
		if (existingLines.has(entry)) {
			skipped.push(entry);
		} else {
			added.push(entry);
		}
	}

	if (added.length === 0) {
		return { created: false, added, skipped };
	}

	if (!dryRun) {
		const newLines = [];
		if (!existingLines.has(SPINE_GITIGNORE_HEADER)) {
			newLines.push(SPINE_GITIGNORE_HEADER);
		}
		newLines.push(...added);

		const suffix = newLines.join("\n") + "\n";
		const nextContent = fileExists ? `${existingContent.replace(/\s*$/, "")}\n\n${suffix}` : `${suffix}`;
		fs.mkdirSync(projectRoot, { recursive: true });
		fs.writeFileSync(gitignorePath, nextContent, "utf-8");
	}

	return { created: !fileExists, added, skipped };
}
