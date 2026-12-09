/**
 * Advisory release-hygiene check for colocated spine installs (#389).
 *
 * Tracked control-plane directories ship in `git archive` unless a matching
 * root-anchored `export-ignore` attribute is present. This check never blocks
 * doctor or preflight: missing hygiene is `ok: true, warning: true`.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const CHECKLIST_LINK =
	"docs/adoption/bootstrap-checklist.md#release-hygiene-for-colocated-installs";
const FIXED_SURFACES = [".spine", ".worktrees", ".review"];

/**
 * @typedef {object} ColocatedReleaseHygieneDoctorCheck
 * @property {"colocated release hygiene"} label
 * @property {true} ok Always advisory; never increments doctor issueCount.
 * @property {true} [warning]
 * @property {string} detail
 */

/**
 * Return the configured tasks root as a relative, slash-separated path when it
 * is colocated with the project. External tasks roots need no archive rule.
 *
 * @param {string} projectRoot
 * @param {{ paths?: { tasksRoot?: string } }} config
 * @returns {string | null}
 */
function colocatedTasksRoot(projectRoot, config) {
	const configured = config?.paths?.tasksRoot ?? "spine-tasks";
	if (typeof configured !== "string" || configured.trim() === "") return null;

	const relative = path.relative(projectRoot, path.resolve(projectRoot, configured));
	if (
		relative === "" ||
		relative === ".." ||
		relative.startsWith(`..${path.sep}`) ||
		path.isAbsolute(relative)
	) {
		return null;
	}
	return relative.split(path.sep).join("/").replace(/\/+$/, "");
}

/**
 * @param {string} projectRoot
 * @param {string[]} surfaces
 * @returns {string[] | null} Null means the Git query failed, so there is no
 * evidence on which to warn.
 */
function listTrackedSurfaces(projectRoot, surfaces) {
	try {
		const output = execFileSync(
			"git",
			["ls-files", "-z", "--", ...surfaces.map((surface) => `:(literal)${surface}`)],
			{
				cwd: projectRoot,
				encoding: "utf-8",
				stdio: ["ignore", "pipe", "pipe"],
				timeout: 5000,
			},
		);
		const trackedFiles = output.split("\0").filter(Boolean);
		return surfaces.filter((surface) =>
			trackedFiles.some(
				(file) => file === surface || file.startsWith(`${surface}/`),
			),
		);
	} catch {
		return null;
	}
}

/**
 * @param {string} projectRoot
 * @returns {string[] | null} Null means an existing attributes file could not
 * be read; an absent file is equivalent to no rules.
 */
function readGitattributesLines(projectRoot) {
	try {
		return fs
			.readFileSync(path.join(projectRoot, ".gitattributes"), "utf-8")
			.split(/\r?\n/);
	} catch (err) {
		if (err && typeof err === "object" && "code" in err && err.code === "ENOENT") {
			return [];
		}
		return null;
	}
}

/**
 * Accept the documented directory rule and equivalent root-anchored forms.
 * Unanchored rules are intentionally insufficient: they can match unrelated
 * nested product directories with the same name.
 *
 * @param {string[]} lines
 * @param {string} surface
 * @returns {boolean}
 */
function hasRootAnchoredExportIgnore(lines, surface) {
	const acceptedPatterns = new Set([
		`/${surface}`,
		`/${surface}/`,
		`/${surface}/**`,
	]);
	return lines.some((line) => {
		const trimmed = line.trim();
		if (trimmed === "" || trimmed.startsWith("#")) return false;
		const fields = trimmed.split(/\s+/);
		return acceptedPatterns.has(fields[0]) && fields.slice(1).includes("export-ignore");
	});
}

/**
 * Warn when tracked colocated spine surfaces lack root-anchored export-ignore
 * rules. Return null when no such surfaces are tracked or Git cannot provide
 * evidence, keeping clean and non-Git layouts silent.
 *
 * @param {object} options
 * @param {string} options.projectRoot
 * @param {{ paths?: { tasksRoot?: string } }} [options.config] Effective spine config.
 * @returns {ColocatedReleaseHygieneDoctorCheck | null}
 */
export function buildColocatedReleaseHygieneDoctorCheck({ projectRoot, config = {} }) {
	const tasksRoot = colocatedTasksRoot(projectRoot, config);
	const surfaces = [
		...new Set([FIXED_SURFACES[0], ...(tasksRoot ? [tasksRoot] : []), ...FIXED_SURFACES.slice(1)]),
	];
	const trackedSurfaces = listTrackedSurfaces(projectRoot, surfaces);
	if (!trackedSurfaces || trackedSurfaces.length === 0) return null;

	const attributeLines = readGitattributesLines(projectRoot);
	if (!attributeLines) {
		return {
			label: "colocated release hygiene",
			ok: true,
			detail: "skipped: .gitattributes exists but could not be read",
		};
	}

	const missing = trackedSurfaces.filter(
		(surface) => !hasRootAnchoredExportIgnore(attributeLines, surface),
	);
	if (missing.length === 0) {
		return {
			label: "colocated release hygiene",
			ok: true,
			detail: `export-ignore present for tracked surfaces: ${trackedSurfaces.join(", ")}`,
		};
	}

	const sampleLines = missing.map((surface) => `/${surface}/ export-ignore`).join("; ");
	return {
		label: "colocated release hygiene",
		ok: true,
		warning: true,
		detail:
			`tracked colocated surfaces missing root-anchored export-ignore: ${missing.join(", ")}. ` +
			`Add to .gitattributes: ${sampleLines}. See ${CHECKLIST_LINK}.`,
	};
}
