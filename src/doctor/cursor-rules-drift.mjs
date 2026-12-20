/**
 * Cursor rules drift advisory: installed `.cursor/rules/<name>` copies of the
 * packaged spine rules vs the `templates/cursor-rules/<name>` files the CLI
 * ships (SP-968).
 *
 * `spine rules install` skips files that already exist unless `--force`, so an
 * installed copy can silently go stale after a package upgrade. Advisory only:
 * an installed copy that matches the packaged template is ok, a differing copy
 * warns with `spine rules install --force`, and a rule that is not installed
 * emits no check (first-time install is owned by `spine rules install`).
 * Reads are bounded to the three packaged rule names — other `.cursor/rules/`
 * files are user-managed and never touched.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
	PACKAGED_CURSOR_RULES,
	PACKAGED_CURSOR_RULES_DIR_REL,
} from "../config/cursor-rules/install.mjs";

/** Package root, resolved from this module (`src/doctor/`). */
const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Directory (relative to package root) holding the packaged spine rules. */
const PACKAGED_TEMPLATES_ROOT = path.join(PACKAGE_ROOT, PACKAGED_CURSOR_RULES_DIR_REL);

/** @param {string} text */
function normalizeRuleText(text) {
	return text.replace(/\r\n/g, "\n").trimEnd();
}

/**
 * @typedef {object} CursorRulesDriftDoctorCheck
 * @property {string} label
 * @property {true} ok
 * @property {true} [warning]
 * @property {string} detail
 * @property {string} [suggestedCommand]
 */

/**
 * Advisory checks comparing each installed packaged spine rule with its
 * packaged template. Zero checks when none of the packaged rules are installed.
 *
 * @param {object} params
 * @param {string} params.projectRoot
 * @param {import("../config/cursor-rules/install.mjs").PackagedCursorRule[]} [params.rules]
 *   Packaged rules to compare; defaults to all of `PACKAGED_CURSOR_RULES`.
 * @param {string} [params.templatesRoot] Dir holding the packaged copies;
 *   defaults to the shipped `templates/cursor-rules/`.
 * @returns {CursorRulesDriftDoctorCheck[]}
 */
export function buildCursorRulesDriftDoctorChecks({
	projectRoot,
	rules = PACKAGED_CURSOR_RULES,
	templatesRoot = PACKAGED_TEMPLATES_ROOT,
}) {
	/** @type {CursorRulesDriftDoctorCheck[]} */
	const checks = [];

	for (const rule of rules) {
		const targetPath = path.join(projectRoot, rule.targetRelPath);
		const templatePath = path.join(templatesRoot, rule.name);
		if (!fs.existsSync(targetPath) || !fs.existsSync(templatePath)) continue;

		const identical =
			normalizeRuleText(fs.readFileSync(targetPath, "utf-8")) ===
			normalizeRuleText(fs.readFileSync(templatePath, "utf-8"));

		checks.push({
			label: `cursor rule ${rule.name} matches the packaged template`,
			ok: true,
			...(identical
				? { detail: `identical to ${rule.templateRelPath}` }
				: {
						warning: true,
						detail: `${rule.name} differs from the packaged template (${rule.templateRelPath}); the installed copy predates a package upgrade`,
						suggestedCommand: "spine rules install --force",
					}),
		});
	}

	return checks;
}
