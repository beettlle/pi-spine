import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FLUTTER_WORKTREE_SETUP_HOOK_TEMPLATE } from "../config/worktree-setup-hook.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const PACKAGE_ROOT = path.resolve(__dirname, "../..");

/**
 * Agent entries are keyed by `AGENT_STUB_FILES[].templateKey`, so `agents` is a
 * string-keyed record, not a fixed literal shape.
 *
 * @type {{ spineConfig: string, rulesProfile: string, tasksContext: string,
 *   constitution: string, flutterWorktreeSetupHook: string,
 *   agents: Record<string, string> }}
 */
export const TEMPLATE_PATHS = {
	spineConfig: path.join(PACKAGE_ROOT, "templates", "spine-config.json"),
	rulesProfile: path.join(PACKAGE_ROOT, "templates", "rules-profile.json"),
	tasksContext: path.join(PACKAGE_ROOT, "templates", "tasks", "CONTEXT.md"),
	constitution: path.join(PACKAGE_ROOT, "templates", "docs", "constitution.md"),
	flutterWorktreeSetupHook: FLUTTER_WORKTREE_SETUP_HOOK_TEMPLATE,
	agents: {
		worker: path.join(PACKAGE_ROOT, "templates", "agents", "worker.md"),
		reviewer: path.join(PACKAGE_ROOT, "templates", "agents", "reviewer.md"),
		supervisor: path.join(PACKAGE_ROOT, "templates", "agents", "supervisor.md"),
	},
};

/**
 * Agent stub files copied into `.spine/agents/` by init and repair (SP-964).
 * `templateKey` indexes {@link TEMPLATE_PATHS.agents}.
 *
 * @type {{ templateKey: string, destName: string }[]}
 */
export const AGENT_STUB_FILES = [
	{ templateKey: "worker", destName: "worker.md" },
	{ templateKey: "reviewer", destName: "reviewer.md" },
	{ templateKey: "supervisor", destName: "supervisor.md" },
];

export const DEFAULT_NEXT_TASK_ID = "SP-001";

/** Verify every init template exists; returns {@link TEMPLATE_PATHS}. */
export function getTemplatePaths() {
	for (const templatePath of [
		TEMPLATE_PATHS.spineConfig,
		TEMPLATE_PATHS.rulesProfile,
		TEMPLATE_PATHS.tasksContext,
		TEMPLATE_PATHS.constitution,
		TEMPLATE_PATHS.flutterWorktreeSetupHook,
		...Object.values(TEMPLATE_PATHS.agents),
	]) {
		if (!fs.existsSync(templatePath)) {
			throw new Error(`Missing init template: ${templatePath}`);
		}
	}
	return TEMPLATE_PATHS;
}

/** @returns {any} parsed spine-config.json template */
export function loadSpineConfigTemplate() {
	const templatePath = getTemplatePaths().spineConfig;
	return JSON.parse(fs.readFileSync(templatePath, "utf-8"));
}

/** @returns {string} rules-profile.json template text */
export function loadRulesProfileTemplate() {
	const templatePath = getTemplatePaths().rulesProfile;
	return fs.readFileSync(templatePath, "utf-8");
}

/** @returns {string} tasks CONTEXT.md template text */
export function loadTasksContextTemplate() {
	const templatePath = getTemplatePaths().tasksContext;
	return fs.readFileSync(templatePath, "utf-8");
}

/** @returns {string} constitution.md template text */
export function loadConstitutionTemplate() {
	const templatePath = getTemplatePaths().constitution;
	return fs.readFileSync(templatePath, "utf-8");
}

/**
 * Render constitution.md for a project root from the template.
 *
 * @param {string} projectRoot
 * @returns {string}
 */
export function buildConstitutionMd(projectRoot) {
	const template = loadConstitutionTemplate();
	const projectTitle = path.basename(projectRoot);
	const lastUpdated = new Date().toISOString().slice(0, 10);
	return template
		.replaceAll("{{PROJECT_TITLE}}", projectTitle)
		.replaceAll("{{LAST_UPDATED}}", lastUpdated);
}

/**
 * Render tasks CONTEXT.md for a project root from the template.
 *
 * @param {string} projectRoot
 * @param {{ nextTaskId?: string }} [options]
 * @returns {string}
 */
export function buildContextMd(projectRoot, { nextTaskId = DEFAULT_NEXT_TASK_ID } = {}) {
	const template = loadTasksContextTemplate();
	const projectTitle = path.basename(projectRoot);
	const lastUpdated = new Date().toISOString().slice(0, 10);
	return template
		.replaceAll("{{PROJECT_TITLE}}", projectTitle)
		.replaceAll("{{LAST_UPDATED}}", lastUpdated)
		.replaceAll("{{NEXT_TASK_ID}}", nextTaskId);
}
