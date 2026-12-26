// @ts-nocheck
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { loadSpineConfig } from "../spine-config-load.mjs";
import { missingConfigHint } from "../missing-config-hint.mjs";
import { resolveTasksRootPath } from "../env-overrides.mjs";
import { validateWorktreeSetupHookConfig } from "../worktree-setup-hook.mjs";
import { discoverTasks, TASK_ID_RE, taskIdFromFolderName } from "../../tasks/packet/discover.mjs";
import { DEPENDENCIES_SCHEMA_VERSION, detectDependenciesShape } from "../../tasks/packet/deps-file.mjs";
import { NO_PENDING_TASKS_ERROR } from "../../planner/scope.mjs";
import { summarizePendingScope } from "../../planner/pending.mjs";
import { validatePrompt } from "../../tasks/packet/validate-prompt.mjs";

function makeCheck(id, ok, message, extra = {}) {
	return { id, ok, message, ...extra };
}

// Suggested fix for every present-but-broken dependencies.json (#442 / SP-959):
// `spine deps repair` previews repairs; `--write` applies them. Never `spine init`.
const DEPS_REPAIR_COMMAND = "spine deps repair";
const DEPS_REPAIR_WRITE_HINT = "preview only; append --write to apply repairs";

/**
 * @param {object} ctx
 * @param {string} ctx.projectRoot
 * @param {ReturnType<typeof loadSpineConfig>} [ctx.configResult]
 */
export function resolveTasksRoot(projectRoot, configResult) {
	const loaded = configResult ?? loadSpineConfig(projectRoot);
	if (!loaded.config) {
		return null;
	}
	return resolveTasksRootPath(projectRoot, loaded.config);
}

/**
 * Task ID from a folder name — delegates to the shared pattern (SP-785, #300).
 *
 * @param {string} folderName
 * @returns {string | null}
 */
export function taskIdFromFolder(folderName) {
	return taskIdFromFolderName(folderName);
}

/**
 * Discoverable task folders (PREFIX-###-slug with PROMPT.md), numeric order.
 * Delegates to the planner's discoverTasks so preflight and planner agree.
 *
 * @param {string} tasksRootPath
 * @returns {string[]}
 */
export function discoverTaskFolders(tasksRootPath) {
	if (!tasksRootPath || !fs.existsSync(tasksRootPath)) return [];

	return discoverTasks(tasksRootPath).map((task) => task.folderName);
}

export function discoverTaskIds(tasksRootPath) {
	if (!tasksRootPath || !fs.existsSync(tasksRootPath)) return [];

	return discoverTasks(tasksRootPath).map((task) => task.taskId);
}

/**
 * @param {object} ctx
 * @param {string} ctx.projectRoot
 * @param {ReturnType<typeof loadSpineConfig>} [ctx.configResult]
 */
export function checkTasksRoot(ctx) {
	const configResult = ctx.configResult ?? loadSpineConfig(ctx.projectRoot);
	const tasksRootPath = resolveTasksRoot(ctx.projectRoot, configResult);

	if (!tasksRootPath) {
		return makeCheck("tasks-root", false, "tasks root not configured", {
			suggestedCommand: missingConfigHint(ctx.projectRoot).suggestedCommand,
		});
	}

	if (!fs.existsSync(tasksRootPath)) {
		return makeCheck(
			"tasks-root",
			false,
			`tasks root missing: ${path.relative(ctx.projectRoot, tasksRootPath)}`,
			{
				suggestedCommand: `mkdir -p ${path.relative(ctx.projectRoot, tasksRootPath)}`,
			},
		);
	}

	const taskFolders = discoverTaskFolders(tasksRootPath);
	if (taskFolders.length === 0) {
		return makeCheck("tasks-root", false, "no discoverable task folders (PROMPT.md)", {
			details: { tasksRootPath: path.relative(ctx.projectRoot, tasksRootPath) },
			suggestedCommand: "spine init",
		});
	}

	return makeCheck(
		"tasks-root",
		true,
		`tasks root valid (${taskFolders.length} task folder(s))`,
		{
			details: {
				tasksRootPath: path.relative(ctx.projectRoot, tasksRootPath),
				taskFolders,
			},
		},
	);
}

/**
 * @param {object} ctx
 * @param {string} ctx.projectRoot
 * @param {ReturnType<typeof loadSpineConfig>} [ctx.configResult]
 */
export function checkDependenciesJson(ctx) {
	const configResult = ctx.configResult ?? loadSpineConfig(ctx.projectRoot);
	const tasksRootPath = resolveTasksRoot(ctx.projectRoot, configResult);

	if (!tasksRootPath) {
		return makeCheck("dependencies-json", false, "tasks root not configured", {
			suggestedCommand: missingConfigHint(ctx.projectRoot).suggestedCommand,
		});
	}

	const depsPath = path.join(tasksRootPath, "dependencies.json");
	if (!fs.existsSync(depsPath)) {
		// Missing file matches loadDependenciesJson (planner treats it as empty), so
		// this is advisory, not a failure (#442 / SP-959).
		return makeCheck(
			"dependencies-json",
			true,
			"dependencies.json missing — planner treats as no dependencies",
			{
				warning: true,
				details: { path: path.relative(ctx.projectRoot, depsPath) },
				suggestedCommand: "spine deps init",
			},
		);
	}

	let parsed;
	try {
		parsed = JSON.parse(fs.readFileSync(depsPath, "utf-8"));
	} catch (err) {
		return makeCheck("dependencies-json", false, `cannot parse dependencies.json: ${err.message}`, {
			details: { hint: DEPS_REPAIR_WRITE_HINT },
			suggestedCommand: DEPS_REPAIR_COMMAND,
		});
	}

	// Name legacy shapes explicitly instead of a generic version failure (#442).
	const shape = detectDependenciesShape(parsed);
	if (shape === "edges" || shape === "bare-map") {
		return makeCheck(
			"dependencies-json",
			false,
			shape === "edges"
				? `dependencies.json uses legacy edges format; expected { version: ${DEPENDENCIES_SCHEMA_VERSION}, tasks: {...} }`
				: `dependencies.json is a bare task map without version/tasks; expected { version: ${DEPENDENCIES_SCHEMA_VERSION}, tasks: {...} }`,
			{
				details: { shape, hint: DEPS_REPAIR_WRITE_HINT },
				suggestedCommand: DEPS_REPAIR_COMMAND,
			},
		);
	}

	if (parsed.version !== DEPENDENCIES_SCHEMA_VERSION) {
		return makeCheck(
			"dependencies-json",
			false,
			`dependencies.json version must be ${DEPENDENCIES_SCHEMA_VERSION} (found ${parsed.version ?? "missing"})`,
			{
				details: { hint: DEPS_REPAIR_WRITE_HINT },
				suggestedCommand: DEPS_REPAIR_COMMAND,
			},
		);
	}

	if (typeof parsed.tasks !== "object" || parsed.tasks === null || Array.isArray(parsed.tasks)) {
		return makeCheck("dependencies-json", false, "dependencies.json tasks must be an object", {
			details: { hint: DEPS_REPAIR_WRITE_HINT },
			suggestedCommand: DEPS_REPAIR_COMMAND,
		});
	}

	const taskIds = Object.keys(parsed.tasks);
	const invalidIds = taskIds.filter((id) => !TASK_ID_RE.test(id));
	if (invalidIds.length > 0) {
		return makeCheck(
			"dependencies-json",
			false,
			`dependencies.json has invalid task IDs: ${invalidIds.slice(0, 5).join(", ")}`,
			{
				details: { invalidIds, hint: DEPS_REPAIR_WRITE_HINT },
				suggestedCommand: DEPS_REPAIR_COMMAND,
			},
		);
	}

	const discovered = new Set(discoverTaskIds(tasksRootPath));
	const unknownIds = taskIds.filter((id) => !discovered.has(id));
	if (unknownIds.length > 0) {
		return makeCheck(
			"dependencies-json",
			false,
			`dependencies.json references unknown task folders: ${unknownIds.slice(0, 5).join(", ")}`,
			{
				details: { unknownIds, hint: DEPS_REPAIR_WRITE_HINT },
				suggestedCommand: DEPS_REPAIR_COMMAND,
			},
		);
	}

	// Soft edges (SP-981 / partial #470): optional top-level `prefer` with the
	// same shape as `tasks`. `prefer.TASK` lists tasks that TASK prefers to land
	// AFTER. Soft edges never block, so only malformed shapes fail here;
	// unknown task folders and self edges are advisory warnings.
	if (parsed.prefer !== undefined) {
		if (typeof parsed.prefer !== "object" || parsed.prefer === null || Array.isArray(parsed.prefer)) {
			return makeCheck(
				"dependencies-json",
				false,
				"dependencies.json prefer must be an object mapping task IDs to arrays of task IDs",
				{
					details: { hint: DEPS_REPAIR_WRITE_HINT },
					suggestedCommand: DEPS_REPAIR_COMMAND,
				},
			);
		}

		const preferWarnings = [];
		for (const [taskId, preferredAfter] of Object.entries(parsed.prefer)) {
			if (!TASK_ID_RE.test(taskId)) {
				return makeCheck(
					"dependencies-json",
					false,
					`dependencies.json prefer has invalid task IDs: ${taskId}`,
					{
						details: { hint: DEPS_REPAIR_WRITE_HINT },
						suggestedCommand: DEPS_REPAIR_COMMAND,
					},
				);
			}
			if (!Array.isArray(preferredAfter)) {
				return makeCheck(
					"dependencies-json",
					false,
					`dependencies.json prefer entry for ${taskId} must be an array of task IDs`,
					{
						details: { hint: DEPS_REPAIR_WRITE_HINT },
						suggestedCommand: DEPS_REPAIR_COMMAND,
					},
				);
			}
			if (!discovered.has(taskId)) {
				preferWarnings.push(`prefer.${taskId} has no task folder`);
			}
			for (const afterId of preferredAfter) {
				if (typeof afterId !== "string" || !TASK_ID_RE.test(afterId)) {
					return makeCheck(
						"dependencies-json",
						false,
						`dependencies.json prefer entry for ${taskId} has invalid task IDs: ${String(afterId)}`,
						{
							details: { hint: DEPS_REPAIR_WRITE_HINT },
							suggestedCommand: DEPS_REPAIR_COMMAND,
						},
					);
				}
				if (afterId === taskId) {
					preferWarnings.push(`prefer.${taskId} includes itself (self edge)`);
					continue;
				}
				if (!discovered.has(afterId)) {
					preferWarnings.push(`prefer.${taskId} references unknown task folder: ${afterId}`);
				}
			}
		}

		if (preferWarnings.length > 0) {
			return makeCheck(
				"dependencies-json",
				true,
				`dependencies.json valid with soft-edge warnings: ${preferWarnings.slice(0, 5).join("; ")}`,
				{
					warning: true,
					details: {
						path: path.relative(ctx.projectRoot, depsPath),
						taskIds,
						preferWarnings,
						hint: DEPS_REPAIR_WRITE_HINT,
					},
					suggestedCommand: DEPS_REPAIR_COMMAND,
				},
			);
		}
	}

	const preferCount =
		typeof parsed.prefer === "object" && parsed.prefer !== null && !Array.isArray(parsed.prefer)
			? Object.keys(parsed.prefer).length
			: 0;
	const preferSuffix = parsed.prefer !== undefined ? `, ${preferCount} prefer entr${preferCount === 1 ? "y" : "ies"}` : "";
	return makeCheck(
		"dependencies-json",
		true,
		`dependencies.json valid (${taskIds.length} task(s)${preferSuffix})`,
		{ details: { path: path.relative(ctx.projectRoot, depsPath), taskIds } },
	);
}

/**
 * @param {object} ctx
 * @param {string} ctx.projectRoot
 * @param {ReturnType<typeof loadSpineConfig>} [ctx.configResult]
 */
export function checkWorktreeSetupHook(ctx) {
	const configResult = ctx.configResult ?? loadSpineConfig(ctx.projectRoot);
	const config = configResult?.config;
	if (!config || configResult?.error) {
		return makeCheck("worktree-setup-hook", true, "worktree setup hook not configured");
	}

	const hookError = validateWorktreeSetupHookConfig(config, ctx.projectRoot);
	if (hookError) {
		return makeCheck("worktree-setup-hook", false, hookError.message, {
			suggestedCommand: hookError.suggestedCommand,
		});
	}

	if (!config.worktreeSetupHook) {
		return makeCheck("worktree-setup-hook", true, "worktree setup hook not configured");
	}

	return makeCheck("worktree-setup-hook", true, "worktree setup hook path valid");
}

/**
 * Read multiple UTF-8 text files concurrently in a child process (sync parent API).
 *
 * @param {string[]} filePaths
 * @returns {Map<string, string>}
 */
export function readUtf8FilesBatchSync(filePaths) {
	const uniquePaths = [...new Set(filePaths)];
	if (uniquePaths.length === 0) {
		return new Map();
	}

	const child = spawnSync(
		process.execPath,
		[
			"--input-type=module",
			"-e",
			`const paths = JSON.parse(process.argv[1]);
const fs = await import("node:fs/promises");
const entries = await Promise.all(
	paths.map(async (filePath) => [filePath, await fs.readFile(filePath, "utf-8")]),
);
process.stdout.write(JSON.stringify(entries));`,
			JSON.stringify(uniquePaths),
		],
		{
			encoding: "utf-8",
			maxBuffer: 10 * 1024 * 1024,
		},
	);

	if (child.error) {
		throw child.error;
	}
	if (child.status !== 0) {
		throw new Error(child.stderr?.trim() || `batch read failed with status ${child.status}`);
	}

	/** @type {[string, string][]} */
	const entries = JSON.parse(child.stdout);
	return new Map(entries);
}

/**
 * @param {object} ctx
 * @param {string} ctx.projectRoot
 * @param {ReturnType<typeof loadSpineConfig>} [ctx.configResult]
 */
export function checkTasksValidate(ctx) {
	const { projectRoot, configResult } = ctx;
	const config = configResult?.config;

	if (!config || configResult?.error) {
		const hint = missingConfigHint(projectRoot);
		return makeCheck("tasks-validate", false, "cannot validate tasks without spine config", {
			suggestedCommand: hint.suggestedCommand,
		});
	}

	const tasksRootPath = resolveTasksRoot(projectRoot, configResult);
	if (!tasksRootPath) {
		return makeCheck("tasks-validate", false, "tasks root not configured", {
			suggestedCommand: missingConfigHint(projectRoot).suggestedCommand,
		});
	}

	try {
		const discovered = discoverTasks(tasksRootPath);
		const { pendingIds } = summarizePendingScope(discovered, tasksRootPath);
		if (pendingIds.length === 0) {
			return makeCheck(
				"tasks-validate",
				true,
				"no pending tasks (all discovered tasks have .DONE)",
			);
		}

		const selectedTaskIds = new Set(pendingIds);
		/** @type {string[]} */
		const failures = [];
		/** @type {Array<{ discoveredTask: (typeof discovered)[number], promptPath: string }>} */
		const pendingPrompts = [];

		for (const discoveredTask of discovered) {
			if (!selectedTaskIds.has(discoveredTask.taskId)) continue;
			pendingPrompts.push({
				discoveredTask,
				promptPath: path.join(discoveredTask.folderPath, "PROMPT.md"),
			});
		}

		const promptContents = readUtf8FilesBatchSync(
			pendingPrompts.map((entry) => entry.promptPath),
		);

		for (const { discoveredTask, promptPath } of pendingPrompts) {
			const promptMarkdown = promptContents.get(promptPath);
			const validation = validatePrompt(promptMarkdown, {
				taskId: discoveredTask.taskId,
				contract: config.contract,
				agents: config.agents,
			});
			if (!validation.ok) {
				failures.push(
					`${discoveredTask.taskId}: ${validation.errors[0] ?? "invalid PROMPT packet"}`,
				);
			}
		}

		if (failures.length === 0) {
			return makeCheck("tasks-validate", true, "pending task PROMPT packets valid");
		}

		return makeCheck("tasks-validate", false, failures[0], {
			suggestedCommand: "spine tasks validate pending",
			details: { failures },
		});
	} catch (err) {
		const message = err?.message ?? String(err);
		if (message === NO_PENDING_TASKS_ERROR) {
			return makeCheck(
				"tasks-validate",
				true,
				"no pending tasks (all discovered tasks have .DONE)",
			);
		}
		return makeCheck("tasks-validate", false, `tasks validate failed: ${message}`, {
			suggestedCommand: "spine tasks validate pending",
		});
	}
}
