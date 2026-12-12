import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import test from "node:test";

import {
	buildRulesManifestDoctorCheck,
	evaluateRulesManifestState,
	findRulesManifestDrift,
	fingerprintRulesManifest,
	RULES_MANIFEST_MISSING,
	RULES_MANIFEST_STALE,
} from "../../src/doctor/rules-manifest.mjs";
import { RULES_MANIFEST_REL_PATH } from "../../src/config/cursor-rules/discover.mjs";

test("fingerprintRulesManifest ignores generatedAt", () => {
	const left = {
		generatedAt: "2026-01-01T00:00:00.000Z",
		rulesRoot: ".cursor/rules",
		rules: [
			{
				relPath: "a.mdc",
				spineClass: "always",
				alwaysApply: true,
				description: null,
				globs: [],
				parseStatus: "ok",
			},
		],
		excluded: [],
	};
	const right = { ...left, generatedAt: "2026-06-04T00:00:00.000Z" };
	assert.equal(fingerprintRulesManifest(left), fingerprintRulesManifest(right));
});

test("buildRulesManifestDoctorCheck warns when manifest missing", async () => {
	const root = await mkdtemp(path.join(os.tmpdir(), "doctor-rules-missing-"));
	try {
		fs.mkdirSync(path.join(root, ".cursor", "rules"), { recursive: true });
		const check = buildRulesManifestDoctorCheck(root);
		assert.equal(check.warning, true);
		assert.equal(check.code, RULES_MANIFEST_MISSING);
		assert.equal(check.suggestedCommand, "spine rules sync");
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("buildRulesManifestDoctorCheck warns when manifest stale", async () => {
	const root = await mkdtemp(path.join(os.tmpdir(), "doctor-rules-stale-"));
	try {
		const rulesRoot = path.join(root, ".cursor", "rules");
		fs.mkdirSync(rulesRoot, { recursive: true });
		fs.writeFileSync(path.join(rulesRoot, "live.mdc"), "---\nalwaysApply: true\n---\n", "utf-8");

		const committed = {
			generatedAt: new Date().toISOString(),
			rulesRoot: ".cursor/rules",
			rules: [],
			excluded: [],
		};
		fs.mkdirSync(path.join(root, ".spine"), { recursive: true });
		fs.writeFileSync(
			path.join(root, RULES_MANIFEST_REL_PATH),
			`${JSON.stringify(committed, null, 2)}\n`,
			"utf-8",
		);

		const state = evaluateRulesManifestState(root);
		assert.equal(state.stale, true);

		const check = buildRulesManifestDoctorCheck(root);
		assert.equal(check.warning, true);
		assert.equal(check.code, RULES_MANIFEST_STALE);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

/**
 * Commit a rules manifest at `<root>/.spine/rules-manifest.json`.
 *
 * @param {string} root
 * @param {{ rules?: unknown[]; excluded?: unknown[]; rulesRoot?: string; warnings?: string[] }} [overrides]
 */
function commitCommittedManifest(root, overrides = {}) {
	fs.mkdirSync(path.join(root, ".spine"), { recursive: true });
	const committed = {
		generatedAt: new Date().toISOString(),
		rulesRoot: overrides.rulesRoot ?? ".cursor/rules",
		rules: overrides.rules ?? [],
		excluded: overrides.excluded ?? [],
	};
	if (overrides.warnings) {
		committed.warnings = overrides.warnings;
	}
	const manifestPath = path.join(root, RULES_MANIFEST_REL_PATH);
	fs.writeFileSync(manifestPath, `${JSON.stringify(committed, null, 2)}\n`, "utf-8");
	return manifestPath;
}

/**
 * Write one rule file under `<root>/.cursor/rules`.
 *
 * @param {string} root
 * @param {string} fileName
 * @param {string} frontmatter
 */
function writeRuleFile(root, fileName, frontmatter) {
	const rulesRoot = path.join(root, ".cursor", "rules");
	fs.mkdirSync(rulesRoot, { recursive: true });
	fs.writeFileSync(path.join(rulesRoot, fileName), `---\n${frontmatter}\n---\n`, "utf-8");
}

test("buildRulesManifestDoctorCheck names drifted field when rule counts match", async () => {
	const root = await mkdtemp(path.join(os.tmpdir(), "doctor-rules-drift-"));
	try {
		writeRuleFile(root, "one.mdc", "alwaysApply: true");
		// Same rule count (1), but `alwaysApply` drifted on disk.
		commitCommittedManifest(root, {
			rules: [
				{
					relPath: "one.mdc",
					spineClass: "always",
					alwaysApply: false,
					description: null,
					globs: [],
					parseStatus: "ok",
				},
			],
		});

		const check = buildRulesManifestDoctorCheck(root);
		assert.equal(check.warning, true);
		assert.equal(check.code, RULES_MANIFEST_STALE);
		assert.equal(check.suggestedCommand, "spine rules sync");
		assert.equal(check.detail, "stale (first drift: one.mdc: alwaysApply)");
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("buildRulesManifestDoctorCheck names description drift instead of identical counts", async () => {
	const root = await mkdtemp(path.join(os.tmpdir(), "doctor-rules-desc-"));
	try {
		writeRuleFile(root, "one.mdc", "alwaysApply: true\ndescription: Fresh description");
		commitCommittedManifest(root, {
			rules: [
				{
					relPath: "one.mdc",
					spineClass: "always",
					alwaysApply: true,
					description: "Stale description",
					globs: [],
					parseStatus: "ok",
				},
			],
		});

		const check = buildRulesManifestDoctorCheck(root);
		assert.equal(check.warning, true);
		assert.equal(check.code, RULES_MANIFEST_STALE);
		assert.equal(check.detail, "stale (first drift: one.mdc: description)");
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("buildRulesManifestDoctorCheck keeps counts and names added rule when counts differ", async () => {
	const root = await mkdtemp(path.join(os.tmpdir(), "doctor-rules-added-"));
	try {
		writeRuleFile(root, "live.mdc", "alwaysApply: true");
		commitCommittedManifest(root);

		const check = buildRulesManifestDoctorCheck(root);
		assert.equal(check.warning, true);
		assert.equal(check.code, RULES_MANIFEST_STALE);
		assert.equal(
			check.detail,
			"stale (on disk: 0 rules; rescan: 1 rules; first drift: live.mdc: added)",
		);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("findRulesManifestDrift mirrors fingerprint payload fields", () => {
	/** @returns {unknown[]} */
	const makeRule = () => ({
		relPath: "a.mdc",
		spineClass: "always",
		alwaysApply: true,
		description: null,
		globs: [],
		parseStatus: "ok",
	});
	const base = {
		rulesRoot: ".cursor/rules",
		rules: [makeRule()],
		excluded: [{ relPath: "skip-me.mdc", reason: "excludePattern", spineClass: "excluded" }],
	};

	assert.equal(findRulesManifestDrift(base, { ...base, rules: [makeRule()] }), null);
	assert.deepEqual(findRulesManifestDrift(base, { ...base, rulesRoot: ".cursor/other" }), {
		relPath: null,
		field: "rulesRoot",
	});
	assert.deepEqual(
		findRulesManifestDrift(base, {
			...base,
			excluded: [{ relPath: "skip-me.mdc", reason: "excludeRelPath", spineClass: "excluded" }],
		}),
		{ relPath: "skip-me.mdc", field: "reason" },
	);
});
