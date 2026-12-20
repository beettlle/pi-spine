import fs from "node:fs";
import path from "node:path";
import { validateSpineConfig } from "../config/spine-config-load.mjs";
import { applyConfigDefaults } from "../config/merge-defaults.mjs";
import { discoverCursorRules } from "../config/cursor-rules/discover.mjs";
import { RULES_PROFILE_REL_PATH } from "../config/cursor-rules/profile.mjs";
import {
	copyFlutterWorktreeSetupHookTemplate,
	stripTemplateOnlyKeys,
} from "../config/worktree-setup-hook.mjs";
import { parseInitArgs, TASKPLANE_COMPAT_PRESET, TASKPLANE_COMPAT_TASKS_ROOT } from "./args.mjs";
import { runInitRepair } from "./repair.mjs";
import { detectProject } from "./detect-project.mjs";
import { detectBaseBranch, NOT_A_GIT_REPO_HINT } from "./detect-git.mjs";
import {
	AGENT_STUB_FILES,
	buildContextMd,
	buildConstitutionMd,
	getTemplatePaths,
	loadRulesProfileTemplate,
	loadSpineConfigTemplate,
	TEMPLATE_PATHS,
} from "./templates.mjs";

// Compat re-export (SP-955 shim surface): AGENT_STUB_FILES lives in
// templates.mjs next to TEMPLATE_PATHS.agents since SP-964.
export { AGENT_STUB_FILES };
import { ensureGitignoreEntries } from "./gitignore.mjs";
import { emptyDependenciesFile } from "../tasks/packet/deps-file.mjs";

/** Phase-A-safe evidence argv (no shell metacharacters); matches templates/spine-config.json. */
export const SPINE_INIT_BUILD_COMMAND = "npm run typecheck";
export const SPINE_INIT_TEST_COMMAND = "npm test";
export const SPINE_INIT_COVERAGE_COMMAND = "npm run coverage:check";
/** @deprecated Prefer SPINE_INIT_BUILD_COMMAND / SPINE_INIT_TEST_COMMAND. */
export const SPINE_INIT_TESTING_COMMAND = SPINE_INIT_TEST_COMMAND;

/**
 * @typedef {Object} InitAction
 * @property {"create"|"skip"|"overwrite"|"update"} action
 * @property {string} path
 * @property {string[]} [added]
 * @property {string[]} [addedKeys] dotted config key paths added by repair (SP-964)
 * @property {number} [ruleCount]
 */

/**
 * @typedef {Object} InitRulesDiscoverResult
 * @property {boolean} ok
 * @property {boolean} [dryRun] true when rules discovery was skipped (dry run)
 * @property {boolean} [skipped]
 * @property {string} [error]
 * @property {string} [manifestPath]
 * @property {number} [ruleCount]
 * @property {number} [excludedCount]
 * @property {boolean} [force]
 */

/**
 * @typedef {Object} InitResult
 * @property {boolean} ok
 * @property {string} [error]
 * @property {number} [exitCode]
 * @property {boolean} [dryRun]
 * @property {string} [tasksRoot]
 * @property {any} [config]
 * @property {InitAction[]} [actions]
 * @property {string[]} [hints]
 * @property {import("./gitignore.mjs").GitignoreResult} [gitignoreResult]
 * @property {InitRulesDiscoverResult} [rulesDiscoverResult]
 * @property {boolean} [repair] true when the result came from `--repair` (SP-964)
 * @property {boolean} [upToDate] repair found nothing to change (SP-964)
 * @property {string[]} [addedKeys] dotted config key paths added by repair (SP-964)
 */

/**
 * Apply production-ready defaults for every greenfield init.
 *
 * When `detection` (from {@link detectProject}) is provided, `testing.*` fields
 * come from the detected ecosystem instead of the fixed npm constants (#445);
 * fields the gate evidence layer would reject are left empty and surfaced as
 * detection hints. Without `detection`, the npm constants apply (compat path).
 *
 * @param {any} config spine config object (template-derived)
 * @param {import("./detect-project.mjs").DetectProjectResult|null} [detection]
 * @returns {any} the same config, mutated and returned
 */
export function applySpineInitDefaults(config, detection = null) {
	config.testing.build = detection ? detection.testing.build : SPINE_INIT_BUILD_COMMAND;
	config.testing.test = detection ? detection.testing.test : SPINE_INIT_TEST_COMMAND;
	config.testing.testWithCoverage = detection
		? detection.testing.testWithCoverage
		: SPINE_INIT_COVERAGE_COMMAND;
	config.dashboard = { ...(config.dashboard ?? {}), port: 8109 };
	config.gates = {
		...(config.gates ?? {}),
		requireBeforeIntegrate: true,
		collectBuildEvidence: true,
		collectTestEvidence: true,
	};
	config.lanes = { ...(config.lanes ?? {}), maxParallel: 3, queueExcess: true };
	const standards = Array.isArray(config.standards) ? config.standards : [];
	const neverLoad = Array.isArray(config.neverLoad) ? config.neverLoad : [];
	config.standards = standards.filter((/** @type {any} */ entry) => !neverLoad.includes(entry));
	applyConfigDefaults(config);
	return config;
}

/**
 * @deprecated Alias for {@link applySpineInitDefaults}.
 *
 * @param {any} config spine config object (template-derived)
 * @param {import("./detect-project.mjs").DetectProjectResult|null} [detection]
 * @returns {any}
 */
export function applyTaskplaneCompatPreset(config, detection = null) {
	return applySpineInitDefaults(config, detection);
}

/**
 * @param {string} projectRoot
 * @param {string} tasksRoot
 * @param {{ preset?: string | null, detection?: import("./detect-project.mjs").DetectProjectResult | null }} [options]
 * @returns {any} spine config object (template-derived)
 */
export function buildSpineConfig(projectRoot, tasksRoot, { preset, detection } = {}) {
	const template = loadSpineConfigTemplate();
	/** @type {any} */
	const config = stripTemplateOnlyKeys(structuredClone(template));
	config.project.name = path.basename(projectRoot);
	config.paths.tasksRoot = tasksRoot;
	applySpineInitDefaults(config, detection ?? detectProject(projectRoot));
	// Detected base branch instead of the template's hardcoded "main" (#452).
	config.baseBranch = detectBaseBranch(projectRoot).branch;
	const isTaskplaneCompat =
		tasksRoot === TASKPLANE_COMPAT_TASKS_ROOT || preset === TASKPLANE_COMPAT_PRESET;
	if (!isTaskplaneCompat) {
		// TP- legacy prefixes are Taskplane-only (#452). The template key stays
		// because migrate-from-taskplane writes the raw template clone; greenfield
		// configs must not hardcode it. Runtime fallback still comes from
		// CONTRACT_DEFAULTS via applyConfigDefaults on load — unchanged behavior.
		delete config.contract.legacyTaskIdPrefixes;
	}
	return config;
}

/**
 * @param {string} projectRoot
 * @param {string} relativePath
 * @param {string} content
 * @param {{ force: boolean, dryRun: boolean }} options
 * @returns {InitAction}
 */
function writeFileIfAllowed(projectRoot, relativePath, content, { force, dryRun }) {
	const fullPath = path.join(projectRoot, relativePath);
	if (fs.existsSync(fullPath) && !force) {
		return { action: "skip", path: relativePath };
	}
	if (!dryRun) {
		fs.mkdirSync(path.dirname(fullPath), { recursive: true });
		fs.writeFileSync(fullPath, content, "utf-8");
	}
	return { action: fs.existsSync(fullPath) && force ? "overwrite" : "create", path: relativePath };
}

/**
 * @param {string} projectRoot
 * @param {{ dryRun?: boolean, force?: boolean }} [options]
 * @returns {InitRulesDiscoverResult}
 */
export function runInitRulesDiscover(projectRoot, { dryRun = false, force = false } = {}) {
	if (dryRun) {
		return { ok: true, dryRun: true, skipped: true };
	}

	const profilePath = path.join(projectRoot, RULES_PROFILE_REL_PATH);
	if (!fs.existsSync(profilePath)) {
		return {
			ok: false,
			error: `${RULES_PROFILE_REL_PATH} missing — init should copy templates/rules-profile.json first`,
		};
	}

	const discovered = discoverCursorRules({ projectRoot, writeManifest: true });
	return {
		ok: true,
		manifestPath: discovered.manifestPath,
		ruleCount: discovered.manifest.rules.length,
		excludedCount: discovered.manifest.excluded.length,
		force,
	};
}

/**
 * @param {string} projectRoot
 * @param {string[]} [args]
 * @returns {InitResult}
 */
export function runInit(projectRoot, args = []) {
	getTemplatePaths();

	let parsed;
	try {
		parsed = parseInitArgs(args);
	} catch (err) {
		return { ok: false, error: /** @type {Error} */ (err).message, exitCode: 1 };
	}

	const { force, dryRun, tasksRoot, preset, repair } = parsed;
	const detection = detectProject(projectRoot);
	const configPath = path.join(projectRoot, ".spine", "spine-config.json");

	if (repair) {
		if (!fs.existsSync(configPath)) {
			// Fresh project: --repair behaves exactly like plain init (SP-964 / #447).
			return runInit(projectRoot, args.filter((arg) => arg !== "--repair"));
		}
		return runInitRepair(projectRoot, { dryRun });
	}

	if (fs.existsSync(configPath) && !force) {
		return {
			ok: false,
			error:
				"Project already initialized (.spine/spine-config.json exists). Run spine init --repair to add missing files and config keys without overwriting, or --force to overwrite.",
			exitCode: 1,
		};
	}

	const config = buildSpineConfig(projectRoot, tasksRoot, { preset, detection });
	const validationError = validateSpineConfig(config);
	if (validationError) {
		return {
			ok: false,
			error: validationError.message,
			exitCode: 1,
		};
	}

	/** @type {InitAction[]} */
	const actions = [];

	const configResult = writeFileIfAllowed(
		projectRoot,
		".spine/spine-config.json",
		`${JSON.stringify(config, null, 2)}\n`,
		{ force, dryRun },
	);
	actions.push(configResult);

	const profileTemplate = loadRulesProfileTemplate();
	const profileResult = writeFileIfAllowed(
		projectRoot,
		RULES_PROFILE_REL_PATH,
		profileTemplate.endsWith("\n") ? profileTemplate : `${profileTemplate}\n`,
		{ force, dryRun },
	);
	actions.push(profileResult);

	for (const { templateKey, destName } of AGENT_STUB_FILES) {
		const templateContent = fs.readFileSync(TEMPLATE_PATHS.agents[templateKey], "utf-8");
		const agentResult = writeFileIfAllowed(
			projectRoot,
			`.spine/agents/${destName}`,
			templateContent,
			{ force, dryRun },
		);
		actions.push(agentResult);
	}

	const tasksRootPath = path.join(projectRoot, tasksRoot);
	if (!dryRun && !fs.existsSync(tasksRootPath)) {
		fs.mkdirSync(tasksRootPath, { recursive: true });
		actions.push({ action: "create", path: `${tasksRoot}/` });
	} else if (dryRun && !fs.existsSync(tasksRootPath)) {
		actions.push({ action: "create", path: `${tasksRoot}/` });
	}

	const contextContent = buildContextMd(projectRoot);
	const contextResult = writeFileIfAllowed(
		projectRoot,
		`${tasksRoot}/CONTEXT.md`,
		contextContent,
		{ force, dryRun },
	);
	actions.push(contextResult);

	// Never overwrite dependencies.json — it holds the user's dependency graph
	// (#441). Even --force must not clobber it.
	const depsRelPath = `${tasksRoot}/dependencies.json`;
	const depsPath = path.join(projectRoot, depsRelPath);
	if (fs.existsSync(depsPath)) {
		actions.push({ action: "skip", path: depsRelPath });
	} else {
		if (!dryRun) {
			fs.mkdirSync(path.dirname(depsPath), { recursive: true });
			fs.writeFileSync(depsPath, `${JSON.stringify(emptyDependenciesFile(), null, 2)}\n`, "utf-8");
		}
		actions.push({ action: "create", path: depsRelPath });
	}

	const constitutionContent = buildConstitutionMd(projectRoot);
	const constitutionResult = writeFileIfAllowed(
		projectRoot,
		"docs/constitution.md",
		constitutionContent,
		{ force, dryRun },
	);
	actions.push(constitutionResult);

	const gitignoreResult = ensureGitignoreEntries(projectRoot, { dryRun });
	if (gitignoreResult.added.length > 0) {
		actions.push({
			action: gitignoreResult.created ? "create" : "update",
			path: ".gitignore",
			added: gitignoreResult.added,
		});
	}

	// Flutter-only (#452): the pubspec-asset hook is meaningless without
	// pubspec.yaml — non-Flutter repos must not get scripts/ created.
	if (fs.existsSync(path.join(projectRoot, "pubspec.yaml"))) {
		const hookTemplateResult = /** @type {{ action: "skip"|"error"|"create"|"overwrite", path: string, error?: string }} */ (
			copyFlutterWorktreeSetupHookTemplate(projectRoot, { force, dryRun })
		);
		if (hookTemplateResult.action === "create" || hookTemplateResult.action === "overwrite") {
			actions.push({ action: hookTemplateResult.action, path: hookTemplateResult.path });
		} else if (hookTemplateResult.action === "error") {
			return {
				ok: false,
				error: hookTemplateResult.error,
				exitCode: 1,
			};
		}
	}

	const rulesDiscoverResult = runInitRulesDiscover(projectRoot, { dryRun, force });
	if (!rulesDiscoverResult.ok) {
		return {
			ok: false,
			error: rulesDiscoverResult.error,
			exitCode: 1,
		};
	}
	if (!rulesDiscoverResult.skipped && rulesDiscoverResult.manifestPath) {
		actions.push({
			action: "create",
			path: ".spine/rules-manifest.json",
			ruleCount: rulesDiscoverResult.ruleCount,
		});
	} else if (dryRun && fs.existsSync(path.join(projectRoot, ".cursor", "rules"))) {
		actions.push({ action: "create", path: ".spine/rules-manifest.json" });
	}

	// Not a git repo → hint, init still succeeds (#452). Append after SP-962's
	// detection hints; hints is always an array here ([...detection.hints]).
	const gitInfo = detectBaseBranch(projectRoot);
	const hints = [...detection.hints];
	if (!gitInfo.isGitRepo) {
		hints.push(NOT_A_GIT_REPO_HINT);
	}

	return {
		ok: true,
		dryRun,
		tasksRoot,
		config,
		hints,
		actions,
		gitignoreResult,
		rulesDiscoverResult,
		exitCode: 0,
	};
}
