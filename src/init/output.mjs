import fs from "node:fs";
import path from "node:path";
import { runInit } from "./scaffold.mjs";

/**
 * Top-level `git add` paths implied by a successful init result (#446).
 *
 * Only `create`/`update`/`overwrite` actions contribute — `skip` actions are
 * already on disk and untouched, so they never need committing. Paths under
 * `.spine/` and the tasks root collapse to their top-level directory
 * (`.spine/agents/worker.md` → `.spine`), every other path stays verbatim
 * (`.gitignore`, `docs/constitution.md`); duplicates keep first-seen order.
 *
 * @param {import("./scaffold.mjs").InitResult} result a successful result (`ok: true`)
 * @returns {string[]} deduped top-level paths, in first-seen order
 */
export function collectCommitPaths(result) {
	const tasksRoot = String(result.tasksRoot ?? "spine-tasks").replace(/\/+$/, "");
	/** @type {string[]} */
	const paths = [];
	for (const action of result.actions ?? []) {
		if (action.action !== "create" && action.action !== "update" && action.action !== "overwrite") {
			continue;
		}
		const raw = String(action.path ?? "").replace(/\/+$/, "");
		if (raw === "") continue;
		let top = raw;
		if (top === ".spine" || top.startsWith(".spine/")) {
			top = ".spine";
		} else if (top === tasksRoot || top.startsWith(`${tasksRoot}/`)) {
			top = tasksRoot;
		}
		if (!paths.includes(top)) paths.push(top);
	}
	return paths;
}

/**
 * Warnings printed before the next steps for degraded-but-successful runs —
 * unknown testing commands, not-a-git-repo, etc. The `hints` field arrives
 * with SP-962; until then `runInit` results simply have no hints.
 *
 * @param {import("./scaffold.mjs").InitResult} result a successful result (`ok: true`)
 * @returns {string[]} console lines (each hint, then one blank separator)
 */
function formatHints(result) {
	const hints = /** @type {{ hints?: string[] }} */ (result).hints ?? [];
	if (hints.length === 0) return [];
	return [...hints.map((hint) => `⚠  ${hint}`), ""];
}

/**
 * Numbered next steps that take a new user from init to a green preflight
 * (#446): review config, commit the scaffold, doctor, rules install (when a
 * `.cursor/` directory exists), author the first task, preflight. Dry runs
 * print the same block with each action prefixed "would"; a skip-only re-run
 * prints "nothing to commit" instead of the `git add` commands.
 *
 * @param {import("./scaffold.mjs").InitResult} result a successful result (`ok: true`)
 * @param {{ cursorDir?: boolean }} [options]
 * @returns {string[]} console lines, in print order
 */
function formatNextSteps(result, { cursorDir = false } = {}) {
	const dryRun = result.dryRun === true;
	/** @param {string} verbPhrase lowercase imperative, e.g. "run spine doctor" */
	const label = (verbPhrase) =>
		dryRun ? `would ${verbPhrase}` : `${verbPhrase[0].toUpperCase()}${verbPhrase.slice(1)}`;

	const lines = [];
	lines.push(dryRun ? "Next steps (dry run):" : "Next steps:");
	let number = 0;
	/** @param {string} text ready-to-print step text */
	const pushStep = (text) => {
		number += 1;
		lines.push(`  ${number}. ${text}`);
	};

	pushStep(label("review docs/constitution.md and the testing.* commands in .spine/spine-config.json"));

	const commitPaths = collectCommitPaths(result);
	if (commitPaths.length === 0) {
		pushStep("Nothing to commit — no scaffold files were created or updated");
	} else {
		pushStep(label("commit the scaffold:"));
		lines.push(`     git add ${commitPaths.join(" ")}`);
		lines.push('     git commit -m "chore: spine init"');
	}

	pushStep(label("run spine doctor"));
	if (cursorDir) {
		pushStep(label("run spine rules install to sync .cursor rules into agent skill directories"));
	}
	pushStep(label("author your first task with the create-spine-tasks skill"));
	pushStep(label("run spine preflight"));
	return lines;
}

/**
 * Pure console rendering for a successful init result. Each element is one
 * `console.log` argument — Node appends "\n" per call, so joining the lines
 * reproduces the pre-split `cmdInit` output byte-for-byte.
 *
 * @param {import("./scaffold.mjs").InitResult} result a successful result (`ok: true`)
 * @param {{ cursorDir?: boolean }} [options] `cursorDir` adds a `spine rules
 *   install` step; `cmdInit` derives it from `.cursor/` existing
 * @returns {string[]} console lines, in print order
 */
export function formatInitResult(result, options = {}) {
	const lines = [];
	lines.push("");
	lines.push("pi-spine Init");
	lines.push("");
	if (result.dryRun) {
		lines.push("  Dry run — no files will be written.");
		lines.push("");
	}

	// Repair with nothing to do (SP-964): short-circuit before the action list
	// and next steps — there is nothing to commit or set up.
	if (result.upToDate) {
		lines.push("  Already up to date — nothing to repair.");
		lines.push("");
		return lines;
	}

	for (const action of result.actions ?? []) {
		if (action.action === "skip") {
			lines.push(`  skip  ${action.path} (already exists)`);
			continue;
		}
		const label = action.action === "update" ? "update" : action.action === "overwrite" ? "overwrite" : "create";
		const detail = action.added?.length
			? ` (${action.added.length} entries added)`
			: action.addedKeys?.length
				? ` (${action.addedKeys.length} config keys added)`
				: "";
		lines.push(`  ${label} ${action.path}${detail}`);
		for (const key of action.addedKeys ?? []) {
			lines.push(`    + ${key}`);
		}
	}

	lines.push("");
	lines.push(result.repair ? "✅ pi-spine repaired." : "✅ pi-spine initialized.");
	lines.push("");
	for (const hintLine of formatHints(result)) {
		lines.push(hintLine);
	}
	for (const stepLine of formatNextSteps(result, options)) {
		lines.push(stepLine);
	}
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

	const cursorDir = fs.existsSync(path.join(projectRoot, ".cursor"));
	for (const line of formatInitResult(result, { cursorDir })) {
		console.log(line);
	}
}
