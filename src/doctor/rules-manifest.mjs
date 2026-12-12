/**
 * Doctor warnings for committed `.spine/rules-manifest.json` (SP-093).
 */

import fs from "node:fs";
import path from "node:path";

import {
	discoverCursorRules,
	fingerprintRulesManifest,
	loadRulesManifest,
	RULES_MANIFEST_REL_PATH,
} from "../config/cursor-rules/discover.mjs";
import { loadRulesProfile } from "../config/cursor-rules/profile.mjs";

export { fingerprintRulesManifest };

export const RULES_MANIFEST_MISSING = "RULES_MANIFEST_MISSING";
export const RULES_MANIFEST_STALE = "RULES_MANIFEST_STALE";

/**
 * @param {import("../config/cursor-rules/discover.mjs").CursorRulesManifest} manifest
 */
export function rulesManifestSummary(manifest) {
	return {
		rules: manifest.rules.length,
		excluded: manifest.excluded.length,
		warnings: manifest.warnings?.length ?? 0,
	};
}

/**
 * @param {string} projectRoot
 * @param {object} [deps]
 * @param {typeof discoverCursorRules} [deps.discoverCursorRules]
 * @param {typeof loadRulesManifest} [deps.loadRulesManifest]
 * @param {typeof loadRulesProfile} [deps.loadRulesProfile]
 */
export function evaluateRulesManifestState(
	projectRoot,
	{
		discoverCursorRules: discoverFn = discoverCursorRules,
		loadRulesManifest: loadFn = loadRulesManifest,
		loadRulesProfile: loadProfileFn = loadRulesProfile,
	} = {},
) {
	const manifestPath = path.join(projectRoot, RULES_MANIFEST_REL_PATH);
	if (!fs.existsSync(manifestPath)) {
		return {
			missing: true,
			stale: false,
			manifest: null,
			manifestPath: RULES_MANIFEST_REL_PATH,
		};
	}

	const committed = loadFn(projectRoot);
	const profileResult = loadProfileFn(projectRoot);
	if (!profileResult.ok) {
		return {
			missing: false,
			stale: false,
			manifest: committed,
			profileError: profileResult.error,
		};
	}

	const fresh = discoverFn({
		projectRoot,
		profile: profileResult.profile,
		writeManifest: false,
	});
	const stale =
		committed != null &&
		fresh.manifest != null &&
		fingerprintRulesManifest(committed) !== fingerprintRulesManifest(fresh.manifest);

	return {
		missing: false,
		stale,
		manifest: committed,
		freshManifest: fresh.manifest,
	};
}

/** Rule entry fields compared for drift, in fingerprint payload order. */
const RULE_ENTRY_DRIFT_FIELDS = [
	"spineClass",
	"alwaysApply",
	"description",
	"globs",
	"parseStatus",
	"warnings",
];

/** Excluded entry fields compared for drift, in fingerprint payload order. */
const EXCLUDED_ENTRY_DRIFT_FIELDS = ["reason", "spineClass"];

/**
 * Normalize one manifest entry field for comparison, matching how
 * `fingerprintRulesManifest` payload-serializes it.
 *
 * @param {Record<string, unknown>} entry
 * @param {string} field
 */
function manifestEntryFieldValue(entry, field) {
	if (field === "warnings") {
		return entry.warnings ?? [];
	}
	return entry[field] ?? null;
}

/**
 * Find the first semantic drift between two manifests. Comparison order and
 * field normalization mirror the `fingerprintRulesManifest` payload
 * (rulesRoot, then rules, then excluded, then top-level warnings; entries
 * matched by relPath so sort order does not matter). Returns null when the
 * manifests are fingerprint-equal or either side is missing.
 *
 * @param {import("../config/cursor-rules/discover.mjs").CursorRulesManifest | null} [onDisk]
 * @param {import("../config/cursor-rules/discover.mjs").CursorRulesManifest | null} [fresh]
 * @returns {{ relPath: string | null; field: string } | null}
 */
export function findRulesManifestDrift(onDisk, fresh) {
	if (!onDisk || !fresh) {
		return null;
	}
	if (JSON.stringify(onDisk.rulesRoot ?? null) !== JSON.stringify(fresh.rulesRoot ?? null)) {
		return { relPath: null, field: "rulesRoot" };
	}

	const rulesDrift = findManifestEntryCollectionDrift(
		onDisk.rules,
		fresh.rules,
		RULE_ENTRY_DRIFT_FIELDS,
	);
	if (rulesDrift) {
		return rulesDrift;
	}

	const excludedDrift = findManifestEntryCollectionDrift(
		onDisk.excluded,
		fresh.excluded,
		EXCLUDED_ENTRY_DRIFT_FIELDS,
	);
	if (excludedDrift) {
		return excludedDrift;
	}

	if (JSON.stringify(onDisk.warnings ?? []) !== JSON.stringify(fresh.warnings ?? [])) {
		return { relPath: null, field: "warnings" };
	}
	return null;
}

/**
 * Compare one entry collection by relPath and return the first drift in
 * sorted-relPath order, or null when the collections are equivalent.
 *
 * @param {Array<{ relPath: unknown } & Record<string, unknown>> | null} onDiskEntries
 * @param {Array<{ relPath: unknown } & Record<string, unknown>> | null} freshEntries
 * @param {string[]} fields
 * @returns {{ relPath: string | null; field: string } | null}
 */
function findManifestEntryCollectionDrift(onDiskEntries, freshEntries, fields) {
	const onDiskByRelPath = new Map(
		(onDiskEntries ?? []).map((entry) => [String(entry.relPath), entry]),
	);
	const freshByRelPath = new Map(
		(freshEntries ?? []).map((entry) => [String(entry.relPath), entry]),
	);
	const relPaths = [...new Set([...onDiskByRelPath.keys(), ...freshByRelPath.keys()])].sort(
		(left, right) => left.localeCompare(right),
	);

	for (const relPath of relPaths) {
		const onDiskEntry = onDiskByRelPath.get(relPath);
		const freshEntry = freshByRelPath.get(relPath);
		if (!onDiskEntry || !freshEntry) {
			return { relPath, field: onDiskEntry ? "removed" : "added" };
		}
		for (const field of fields) {
			if (
				JSON.stringify(manifestEntryFieldValue(onDiskEntry, field)) !==
				JSON.stringify(manifestEntryFieldValue(freshEntry, field))
			) {
				return { relPath, field };
			}
		}
	}
	return null;
}

/**
 * Format one drift finding for the doctor detail string.
 *
 * @param {{ relPath: string | null; field: string }} drift
 */
function formatRulesManifestDrift(drift) {
	return drift.relPath ? `${drift.relPath}: ${drift.field}` : drift.field;
}

/**
 * @param {string} projectRoot
 */
export function buildRulesManifestDoctorCheck(projectRoot) {
	const state = evaluateRulesManifestState(projectRoot);

	if (state.profileError) {
		return {
			label: ".spine/rules-manifest.json fresh",
			ok: true,
			warning: true,
			code: state.profileError.code,
			detail: state.profileError.message,
			suggestedCommand: "fix .spine/rules-profile.json",
		};
	}

	if (state.missing) {
		return {
			label: ".spine/rules-manifest.json present",
			ok: true,
			warning: true,
			code: RULES_MANIFEST_MISSING,
			detail: "missing — commit manifest after discovery",
			suggestedCommand: "spine rules sync",
		};
	}

	if (state.stale) {
		const onDisk = state.manifest ? rulesManifestSummary(state.manifest) : { rules: 0, excluded: 0 };
		const fresh = state.freshManifest ? rulesManifestSummary(state.freshManifest) : onDisk;
		const drift = findRulesManifestDrift(state.manifest, state.freshManifest);
		const countsPart = `on disk: ${onDisk.rules} rules; rescan: ${fresh.rules} rules`;
		const driftPart = drift ? `first drift: ${formatRulesManifestDrift(drift)}` : null;
		// Count-preserving drift reads as a false stale warning; name the drifted
		// rule/field instead of repeating identical counts (SP-941).
		const detail =
			driftPart && onDisk.rules === fresh.rules
				? `stale (${driftPart})`
				: `stale (${countsPart}${driftPart ? `; ${driftPart}` : ""})`;
		return {
			label: ".spine/rules-manifest.json fresh",
			ok: true,
			warning: true,
			code: RULES_MANIFEST_STALE,
			detail,
			suggestedCommand: "spine rules sync",
		};
	}

	const summary = state.manifest ? rulesManifestSummary(state.manifest) : { rules: 0, excluded: 0 };
	return {
		label: ".spine/rules-manifest.json fresh",
		ok: true,
		detail: `${summary.rules} rules, ${summary.excluded} excluded`,
	};
}
