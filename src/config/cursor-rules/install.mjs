// @ts-nocheck
/**
 * Install packaged spine Cursor rules (SP-957).
 *
 * Copies the three spine rules shipped under `templates/cursor-rules/` into the
 * project's `.cursor/rules/`, skipping files that already exist unless `--force`
 * (SP-968 adds the doctor drift advisory for skipped files).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CURSOR_RULES_ROOT_REL } from "./discover.mjs";

/** Package root, resolved from this module (`src/config/cursor-rules/`). */
const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** Directory (relative to package root) holding the packaged spine rules. */
export const PACKAGED_CURSOR_RULES_DIR_REL = "templates/cursor-rules";

/**
 * @typedef {object} PackagedCursorRule
 * @property {string} name File name (same in the package and in `.cursor/rules/`)
 * @property {string} templateRelPath Package-relative path of the packaged copy
 * @property {string} targetRelPath Project-relative install target
 */

/**
 * The three spine rules shipped with the package. Language packs and other
 * `.cursor/rules/` files stay user-managed and are intentionally not packaged.
 *
 * @type {PackagedCursorRule[]}
 */
export const PACKAGED_CURSOR_RULES = [
	{
		name: "spine-task-authoring.mdc",
		templateRelPath: `${PACKAGED_CURSOR_RULES_DIR_REL}/spine-task-authoring.mdc`,
		targetRelPath: `${CURSOR_RULES_ROOT_REL}/spine-task-authoring.mdc`,
	},
	{
		name: "spine-worker-cursor.mdc",
		templateRelPath: `${PACKAGED_CURSOR_RULES_DIR_REL}/spine-worker-cursor.mdc`,
		targetRelPath: `${CURSOR_RULES_ROOT_REL}/spine-worker-cursor.mdc`,
	},
	{
		name: "spine-operator-cursor.mdc",
		templateRelPath: `${PACKAGED_CURSOR_RULES_DIR_REL}/spine-operator-cursor.mdc`,
		targetRelPath: `${CURSOR_RULES_ROOT_REL}/spine-operator-cursor.mdc`,
	},
];

/** @typedef {"create" | "skip" | "overwrite"} InstallCursorRuleAction */

/**
 * @typedef {object} InstallCursorRuleResultEntry
 * @property {string} name
 * @property {InstallCursorRuleAction} action
 * @property {string} targetRelPath
 */

/**
 * @typedef {object} InstallCursorRulesResult
 * @property {true} ok
 * @property {boolean} dryRun
 * @property {boolean} force
 * @property {InstallCursorRuleResultEntry[]} actions Per-file outcome, in `PACKAGED_CURSOR_RULES` order
 * @property {number} written Count of files actually written (0 under `dryRun`)
 */

/**
 * Install the packaged spine rules into `<projectRoot>/.cursor/rules/`.
 *
 * Per-file outcome: missing file → `create`; existing file without `force` →
 * `skip`; existing file with `force` → `overwrite`. Copies are byte-for-byte.
 * `dryRun` computes the actions without touching the filesystem.
 *
 * @param {object} params
 * @param {string} params.projectRoot
 * @param {boolean} [params.force] Overwrite existing files
 * @param {boolean} [params.dryRun] Plan only — write nothing
 * @returns {InstallCursorRulesResult}
 */
export function installCursorRules({ projectRoot, force = false, dryRun = false }) {
	const rulesRootAbs = path.join(projectRoot, CURSOR_RULES_ROOT_REL);

	/** @type {InstallCursorRuleResultEntry[]} */
	const actions = [];
	/** @type {{ templateAbsPath: string, targetAbsPath: string }[]} */
	const writes = [];

	for (const rule of PACKAGED_CURSOR_RULES) {
		const templateAbsPath = path.join(PACKAGE_ROOT, rule.templateRelPath);
		const targetAbsPath = path.join(projectRoot, rule.targetRelPath);
		const exists = fs.existsSync(targetAbsPath);

		/** @type {InstallCursorRuleAction} */
		const action = !exists ? "create" : force ? "overwrite" : "skip";
		actions.push({ name: rule.name, action, targetRelPath: rule.targetRelPath });

		if (action !== "skip") {
			writes.push({ templateAbsPath, targetAbsPath });
		}
	}

	if (!dryRun && writes.length > 0) {
		fs.mkdirSync(rulesRootAbs, { recursive: true });
		for (const write of writes) {
			fs.copyFileSync(write.templateAbsPath, write.targetAbsPath);
		}
	}

	return {
		ok: true,
		dryRun,
		force,
		actions,
		written: dryRun ? 0 : writes.length,
	};
}
