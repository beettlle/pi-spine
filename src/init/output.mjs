import { runInit } from "./scaffold.mjs";

/**
 * Pure console rendering for a successful init result. Each element is one
 * `console.log` argument — Node appends "\n" per call, so joining the lines
 * reproduces the pre-split `cmdInit` output byte-for-byte.
 *
 * @param {import("./scaffold.mjs").InitResult} result a successful result (`ok: true`)
 * @returns {string[]} console lines, in print order
 */
export function formatInitResult(result) {
	const lines = [];
	lines.push("");
	lines.push("pi-spine Init");
	lines.push("");
	if (result.dryRun) {
		lines.push("  Dry run — no files will be written.");
		lines.push("");
	}

	for (const action of result.actions ?? []) {
		if (action.action === "skip") {
			lines.push(`  skip  ${action.path} (already exists)`);
			continue;
		}
		const label = action.action === "update" ? "update" : action.action === "overwrite" ? "overwrite" : "create";
		const detail = action.added?.length ? ` (${action.added.length} entries added)` : "";
		lines.push(`  ${label} ${action.path}${detail}`);
	}

	lines.push("");
	lines.push("✅ pi-spine initialized.");
	lines.push("");
	lines.push("Next: spine doctor");
	lines.push("");
	return lines;
}

/**
 * @param {string[]} [args]
 */
export function cmdInit(args = []) {
	const projectRoot = process.cwd();
	const result = runInit(projectRoot, args);

	if (!result.ok) {
		console.error(`❌ ${result.error}`);
		process.exit(result.exitCode ?? 1);
	}

	for (const line of formatInitResult(result)) {
		console.log(line);
	}
}
