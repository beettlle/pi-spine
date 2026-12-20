import path from "node:path";

export const DEFAULT_TASKS_ROOT = "spine-tasks";
export const TASKPLANE_COMPAT_TASKS_ROOT = "taskplane-tasks";
/** @deprecated Use plain `spine init`; kept for Taskplane migrants. */
export const TASKPLANE_COMPAT_PRESET = "taskplane-compat";
export const LEGACY_TASKPLANE_PRESET_ALIASES = [TASKPLANE_COMPAT_PRESET];

/**
 * Normalize a `--tasks-root` value: forward slashes, no leading `./`, no
 * absolute or parent-escaping paths, non-empty.
 *
 * @param {string} tasksRootRaw raw value as passed on the CLI
 * @returns {string} normalized relative path
 */
export function normalizeTasksRoot(tasksRootRaw) {
	if (!tasksRootRaw || tasksRootRaw.startsWith("--")) {
		throw new Error("Missing value for --tasks-root <relative-path>.");
	}
	if (path.isAbsolute(tasksRootRaw)) {
		throw new Error("--tasks-root must be relative to the project root (absolute paths are not allowed).");
	}

	const normalized = tasksRootRaw
		.trim()
		.replace(/\\/g, "/")
		.replace(/^\.\/+/, "")
		.replace(/\/+$/, "");

	if (!normalized || normalized === ".") {
		throw new Error("--tasks-root must not be empty.");
	}
	if (normalized === ".." || normalized.startsWith("../")) {
		throw new Error("--tasks-root must stay within the project root (paths starting with .. are not allowed).");
	}
	return normalized;
}

/**
 * @typedef {Object} ParsedInitArgs
 * @property {boolean} force
 * @property {boolean} dryRun
 * @property {boolean} repair
 * @property {string} tasksRoot
 * @property {string | null} preset
 */

/**
 * Parse `spine init` argv into structured options.
 *
 * @param {string[]} args raw argv after the command name
 * @returns {ParsedInitArgs}
 */
export function parseInitArgs(args) {
	const force = args.includes("--force");
	const dryRun = args.includes("--dry-run");
	const repair = args.includes("--repair");
	const tasksRootIdx = args.indexOf("--tasks-root");
	const tasksRootRaw = tasksRootIdx !== -1 ? args[tasksRootIdx + 1] : null;
	const presetIdx = args.indexOf("--preset");
	const presetRaw = presetIdx !== -1 ? args[presetIdx + 1] : null;

	if (repair && force) {
		throw new Error(
			"--repair cannot be combined with --force: --repair never overwrites existing files. Drop --force, or run plain spine init --force for a full overwrite.",
		);
	}
	if (repair && tasksRootRaw) {
		throw new Error(
			"--tasks-root is not supported with --repair: paths.tasksRoot from the existing spine-config.json is authoritative.",
		);
	}

	if (presetRaw?.startsWith("--")) {
		throw new Error("Missing value for --preset <name>.");
	}
	if (presetRaw && !LEGACY_TASKPLANE_PRESET_ALIASES.includes(presetRaw)) {
		throw new Error(
			`Unknown preset: ${presetRaw}. Supported: ${LEGACY_TASKPLANE_PRESET_ALIASES.join(", ")} (deprecated — use plain spine init).`,
		);
	}

	const preset = presetRaw ?? null;
	let tasksRoot = DEFAULT_TASKS_ROOT;
	if (preset === TASKPLANE_COMPAT_PRESET && !tasksRootRaw) {
		tasksRoot = TASKPLANE_COMPAT_TASKS_ROOT;
	}
	if (tasksRootRaw) {
		tasksRoot = normalizeTasksRoot(tasksRootRaw);
	}

	return { force, dryRun, repair, tasksRoot, preset };
}
