import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import {
	discoverTasks,
	taskIdFromFolderName,
} from "../../tasks/packet/discover.mjs";
import {
	loadDependenciesJson,
	mergeDeps,
} from "../../tasks/packet/merge-deps.mjs";
import { parsePrompt } from "../../tasks/packet/parse-prompt.mjs";

/**
 * Run a read-only git command. A null result disables dependency suppression,
 * preserving the existing conservative pre-landed warning.
 *
 * @param {string} projectRoot
 * @param {string[]} args
 * @returns {string | null}
 */
function readGit(projectRoot, args) {
	try {
		return execFileSync("git", args, {
			cwd: projectRoot,
			encoding: "utf-8",
			stdio: ["ignore", "pipe", "pipe"],
			timeout: 10_000,
		});
	} catch {
		return null;
	}
}

/**
 * @param {string} projectRoot
 * @param {string} baseRef
 * @param {string} filePath
 */
function pathExistsAtRef(projectRoot, baseRef, filePath) {
	return (
		readGit(projectRoot, ["cat-file", "-e", `${baseRef}:${filePath}`]) !== null
	);
}

/**
 * @typedef {{ hash: string, subject: string }} PathCommit
 */

/**
 * @param {string} output
 * @returns {PathCommit[]}
 */
function parsePathCommits(output) {
	/** @type {PathCommit[]} */
	const commits = [];
	for (const line of output.split(/\r?\n/)) {
		const separator = line.indexOf("\0");
		if (separator < 1) continue;
		commits.push({
			hash: line.slice(0, separator),
			subject: line.slice(separator + 1),
		});
	}
	return commits;
}

/**
 * @param {string} projectRoot
 * @param {string} promptRelPath
 * @param {string | undefined} promptMarkdown
 */
function readPromptDependencies(projectRoot, promptRelPath, promptMarkdown) {
	const taskId = taskIdFromFolderName(path.basename(path.dirname(promptRelPath)));
	if (!taskId) return { taskId: null, dependencies: [] };

	let markdown = promptMarkdown;
	if (markdown === undefined) {
		try {
			markdown = fs.readFileSync(path.join(projectRoot, promptRelPath), "utf-8");
		} catch {
			return { taskId, dependencies: [] };
		}
	}
	return {
		taskId,
		dependencies: parsePrompt(markdown).dependencies,
	};
}

/**
 * Return changed paths whose every post-intro commit belongs to a landed,
 * declared dependency. Commit subjects identify normal spine step commits;
 * packet commits also cover manual landings with nonstandard subjects.
 *
 * @param {object} params
 * @param {string} params.projectRoot
 * @param {string} params.promptRelPath
 * @param {string} [params.promptMarkdown]
 * @param {string[]} params.changedPaths
 * @param {string} params.sinceCommit
 * @param {string} params.baseRef
 * @returns {Set<string>}
 */
export function listDependencyOnlyChangedPaths({
	projectRoot,
	promptRelPath,
	promptMarkdown,
	changedPaths,
	sinceCommit,
	baseRef,
}) {
	const dependencyOnly = new Set();
	if (changedPaths.length === 0) return dependencyOnly;

	const tasksRoot = path.resolve(projectRoot, path.dirname(path.dirname(promptRelPath)));
	const { taskId, dependencies: promptDependencies } = readPromptDependencies(
		projectRoot,
		promptRelPath,
		promptMarkdown,
	);
	if (!taskId) return dependencyOnly;

	let dependenciesJson = { tasks: {} };
	try {
		dependenciesJson = loadDependenciesJson(tasksRoot);
	} catch {
		// Strict dependencies.json diagnostics remain with checkDependenciesJson.
		// An unreadable edge source must not hide a pre-landed warning.
		return dependencyOnly;
	}
	const dependencyIds = mergeDeps(taskId, promptDependencies, dependenciesJson).filter(
		(dependencyId) => dependencyId !== taskId,
	);
	if (dependencyIds.length === 0) return dependencyOnly;

	let discovered;
	try {
		discovered = discoverTasks(tasksRoot);
	} catch {
		return dependencyOnly;
	}
	const folderByTaskId = new Map(
		discovered.map((task) => [
			task.taskId,
			path.relative(projectRoot, task.folderPath).replace(/\\/g, "/"),
		]),
	);
	const landedDependencies = dependencyIds.flatMap((id) => {
		const folderRelPath = folderByTaskId.get(id);
		if (!folderRelPath) return [];
		if (!pathExistsAtRef(projectRoot, baseRef, `${folderRelPath}/.DONE`)) return [];
		return [{ id, folderRelPath }];
	});
	if (landedDependencies.length === 0) return dependencyOnly;

	const range = `${sinceCommit}..${baseRef}`;
	const packetLog = readGit(projectRoot, [
		"log",
		"--format=%H",
		range,
		"--",
		...landedDependencies.map((dependency) => dependency.folderRelPath),
	]);
	if (packetLog === null) return dependencyOnly;
	const packetCommits = new Set(
		packetLog.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
	);
	const subjectPatterns = landedDependencies.map(
		(dependency) => new RegExp(`\\b${dependency.id}\\b`),
	);

	for (const filePath of changedPaths) {
		const pathLog = readGit(projectRoot, [
			"log",
			"--format=%H%x00%s",
			range,
			"--",
			filePath,
		]);
		if (pathLog === null) continue;
		const commits = parsePathCommits(pathLog);
		if (commits.length === 0) continue;
		const onlyDependencyCommits = commits.every(
			(commit) =>
				packetCommits.has(commit.hash) ||
				subjectPatterns.some((pattern) => pattern.test(commit.subject)),
		);
		if (onlyDependencyCommits) dependencyOnly.add(filePath);
	}

	return dependencyOnly;
}
