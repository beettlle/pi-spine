/**
 * SP-964 / #447 — `spine init --repair`.
 *
 * Idempotent upgrade path for existing projects: create missing scaffold
 * files (agent stubs, rules profile, CONTEXT.md, constitution,
 * dependencies.json), append missing .gitignore entries, and add config keys
 * missing from spine-config.json using the template plus
 * `applyConfigDefaults` — never overwriting an existing file or value.
 *
 * This module is a leaf: it must not import `./scaffold.mjs` (scaffold
 * imports {@link runInitRepair} to route `--repair`).
 */

import fs from "node:fs";
import path from "node:path";

import { RULES_PROFILE_REL_PATH } from "../config/cursor-rules/profile.mjs";
import { applyConfigDefaults } from "../config/merge-defaults.mjs";
import { validateSpineConfig } from "../config/spine-config-load.mjs";
import {
	copyFlutterWorktreeSetupHookTemplate,
	stripTemplateOnlyKeys,
} from "../config/worktree-setup-hook.mjs";
import { emptyDependenciesFile } from "../tasks/packet/deps-file.mjs";
import { ensureGitignoreEntries } from "./gitignore.mjs";
import {
	AGENT_STUB_FILES,
	buildContextMd,
	buildConstitutionMd,
	loadRulesProfileTemplate,
	loadSpineConfigTemplate,
	TEMPLATE_PATHS,
} from "./templates.mjs";

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isPlainObject(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Deep add-only merge of `template` keys into `target`, recording each added
 * key's dotted path. Existing scalars and arrays are never touched; recursion
 * happens only where both sides are plain objects. The `_examples`
 * template-only key is never added.
 *
 * @param {Record<string, unknown>} target merged config (mutated in place)
 * @param {Record<string, unknown>} template template-derived key source
 * @param {string} prefix dotted path prefix for nested keys ("" at top level)
 * @param {string[]} addedKeys accumulator for added key paths
 */
function mergeMissingTemplateKeys(target, template, prefix, addedKeys) {
	for (const [key, templateValue] of Object.entries(template)) {
		if (key === "_examples") continue;
		const joined = prefix ? `${prefix}.${key}` : key;
		if (!(key in target) || target[key] === undefined) {
			target[key] = templateValue;
			addedKeys.push(joined);
			continue;
		}
		if (isPlainObject(templateValue) && isPlainObject(target[key])) {
			mergeMissingTemplateKeys(
				/** @type {Record<string, unknown>} */ (target[key]),
				/** @type {Record<string, unknown>} */ (templateValue),
				joined,
				addedKeys,
			);
		}
	}
}

/**
 * Pure repair plan for a spine config: deep add-only merge of
 * `templateConfig` into a clone of `existingConfig`.
 *
 * @param {Record<string, any>} existingConfig parsed spine-config.json (not mutated)
 * @param {Record<string, any>} templateConfig template-derived key source
 *   (already stripped of template-only keys)
 * @returns {{ next: Record<string, any>, addedKeys: string[] }} `next` is the
 *   repaired config; `addedKeys` lists added keys as dotted paths
 */
export function planConfigRepair(existingConfig, templateConfig) {
	const next = structuredClone(existingConfig);
	/** @type {string[]} */
	const addedKeys = [];
	mergeMissingTemplateKeys(next, templateConfig, "", addedKeys);
	// Template-only documentation key — init strips it too (#452).
	delete next._examples;
	return { next, addedKeys };
}

/**
 * Key source for config repair: the spine-config template plus the v2
 * section defaults from `applyConfigDefaults`. Deliberately NOT
 * `applySpineInitDefaults`, which rewrites `testing.*`/`dashboard`/`gates`
 * values — repair adds keys only and keeps every existing value.
 *
 * @returns {Record<string, any>}
 */
function buildRepairTemplateConfig() {
	return applyConfigDefaults(stripTemplateOnlyKeys(loadSpineConfigTemplate()));
}

/**
 * Create `relativePath` with `content` only when it does not exist yet.
 * Repair has no overwrite path at all — existing files are reported as
 * `skip` and left byte-identical.
 *
 * @param {string} projectRoot
 * @param {string} relativePath
 * @param {string} content
 * @param {boolean} dryRun
 * @returns {import("./scaffold.mjs").InitAction}
 */
function createFileIfMissing(projectRoot, relativePath, content, dryRun) {
	const fullPath = path.join(projectRoot, relativePath);
	if (fs.existsSync(fullPath)) {
		return { action: "skip", path: relativePath };
	}
	if (!dryRun) {
		fs.mkdirSync(path.dirname(fullPath), { recursive: true });
		fs.writeFileSync(fullPath, content, "utf-8");
	}
	return { action: "create", path: relativePath };
}

/**
 * Repair an initialized project (#447): create missing scaffold files, add
 * missing spine-config.json keys (template plus `applyConfigDefaults`),
 * append missing .gitignore entries. Existing files and config values are
 * never overwritten; a repaired config is validated before it is written and
 * an existing config that already fails `validateSpineConfig` aborts the
 * repair with nothing written. With `dryRun`, nothing is written and the
 * planned actions are returned.
 *
 * Fresh (uninitialized) projects are handled by `runInit`, which routes
 * `--repair` on a missing config to plain init.
 *
 * @param {string} projectRoot
 * @param {{ dryRun?: boolean }} [options]
 * @returns {import("./scaffold.mjs").InitResult & { repair?: boolean, upToDate?: boolean, addedKeys?: string[] }}
 */
export function runInitRepair(projectRoot, { dryRun = false } = {}) {
	const configRelPath = ".spine/spine-config.json";
	const configPath = path.join(projectRoot, configRelPath);

	/** @type {Record<string, any>} */
	let existingConfig;
	if (fs.existsSync(configPath)) {
		try {
			existingConfig = JSON.parse(fs.readFileSync(configPath, "utf-8"));
		} catch (err) {
			return {
				ok: false,
				error: `.spine/spine-config.json is not valid JSON: ${/** @type {Error} */ (err).message}`,
				exitCode: 1,
			};
		}
	} else {
		return {
			ok: false,
			error:
				"Project is not initialized (.spine/spine-config.json missing). Run spine init first.",
			exitCode: 1,
		};
	}

	// An already-invalid config is a hand-editing mistake repair must not
	// silently paper over — fail closed before touching anything (#447).
	const existingError = validateSpineConfig(existingConfig);
	if (existingError) {
		return { ok: false, error: existingError.message, exitCode: 1 };
	}

	const tasksRoot = existingConfig.paths.tasksRoot;

	const { next, addedKeys } = planConfigRepair(existingConfig, buildRepairTemplateConfig());
	if (addedKeys.length > 0) {
		const nextError = validateSpineConfig(next);
		if (nextError) {
			return {
				ok: false,
				error: `Config repair would produce an invalid config: ${nextError.message}`,
				exitCode: 1,
			};
		}
		if (!dryRun) {
			fs.mkdirSync(path.dirname(configPath), { recursive: true });
			fs.writeFileSync(configPath, `${JSON.stringify(next, null, 2)}\n`, "utf-8");
		}
	}

	/** @type {import("./scaffold.mjs").InitAction[]} */
	const actions = [];
	if (addedKeys.length > 0) {
		actions.push({ action: "update", path: configRelPath, addedKeys });
	} else {
		actions.push({ action: "skip", path: configRelPath });
	}

	const profileTemplate = loadRulesProfileTemplate();
	actions.push(
		createFileIfMissing(
			projectRoot,
			RULES_PROFILE_REL_PATH,
			profileTemplate.endsWith("\n") ? profileTemplate : `${profileTemplate}\n`,
			dryRun,
		),
	);

	for (const { templateKey, destName } of AGENT_STUB_FILES) {
		actions.push(
			createFileIfMissing(
				projectRoot,
				`.spine/agents/${destName}`,
				fs.readFileSync(TEMPLATE_PATHS.agents[templateKey], "utf-8"),
				dryRun,
			),
		);
	}

	const tasksRootPath = path.join(projectRoot, tasksRoot);
	if (!fs.existsSync(tasksRootPath)) {
		if (!dryRun) {
			fs.mkdirSync(tasksRootPath, { recursive: true });
		}
		actions.push({ action: "create", path: `${tasksRoot}/` });
	}

	actions.push(
		createFileIfMissing(projectRoot, `${tasksRoot}/CONTEXT.md`, buildContextMd(projectRoot), dryRun),
	);

	// Never overwrite dependencies.json — it holds the user's dependency graph
	// (#441). createFileIfMissing has no overwrite path at all.
	actions.push(
		createFileIfMissing(
			projectRoot,
			`${tasksRoot}/dependencies.json`,
			`${JSON.stringify(emptyDependenciesFile(), null, 2)}\n`,
			dryRun,
		),
	);

	actions.push(
		createFileIfMissing(projectRoot, "docs/constitution.md", buildConstitutionMd(projectRoot), dryRun),
	);

	const gitignoreResult = ensureGitignoreEntries(projectRoot, { dryRun });
	if (gitignoreResult.added.length > 0) {
		actions.push({
			action: gitignoreResult.created ? "create" : "update",
			path: ".gitignore",
			added: gitignoreResult.added,
		});
	}

	// Flutter-only (#452): the pubspec-asset hook is meaningless without
	// pubspec.yaml — repair must not create scripts/ in non-Flutter repos.
	if (fs.existsSync(path.join(projectRoot, "pubspec.yaml"))) {
		const hookResult = copyFlutterWorktreeSetupHookTemplate(projectRoot, { force: false, dryRun });
		if (hookResult.action === "error") {
			return { ok: false, error: hookResult.error, exitCode: 1 };
		}
		if (hookResult.action === "create" || hookResult.action === "overwrite") {
			actions.push({ action: hookResult.action, path: hookResult.path });
		}
	}

	const upToDate = !actions.some(
		(action) =>
			action.action === "create" || action.action === "update" || action.action === "overwrite",
	);

	return {
		ok: true,
		dryRun,
		repair: true,
		upToDate,
		tasksRoot,
		config: next,
		addedKeys,
		actions,
		hints: [],
		gitignoreResult,
		exitCode: 0,
	};
}
