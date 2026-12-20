import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { buildCursorRulesDriftDoctorChecks } from "../../src/doctor/cursor-rules-drift.mjs";
import { PACKAGED_CURSOR_RULES } from "../../src/config/cursor-rules/install.mjs";

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** Two-rule fixture mirroring the packaged shape. */
const RULES = [
	{
		name: "rule-a.mdc",
		templateRelPath: "templates/cursor-rules/rule-a.mdc",
		targetRelPath: ".cursor/rules/rule-a.mdc",
	},
	{
		name: "rule-b.mdc",
		templateRelPath: "templates/cursor-rules/rule-b.mdc",
		targetRelPath: ".cursor/rules/rule-b.mdc",
	},
];

/**
 * @param {Record<string, string|null>} projectFiles rule name → project copy text (null = not installed)
 * @param {Record<string, string>} templateTexts rule name → packaged template text
 * @param {(checks: ReturnType<typeof buildCursorRulesDriftDoctorChecks>) => void} fn
 */
async function withDriftFixture(projectFiles, templateTexts, fn) {
	const root = await mkdtemp(path.join(os.tmpdir(), "spine-rules-drift-"));
	try {
		const templatesRoot = path.join(root, "templates-root");
		fs.mkdirSync(templatesRoot, { recursive: true });
		for (const [name, text] of Object.entries(templateTexts)) {
			fs.writeFileSync(path.join(templatesRoot, name), text);
		}
		for (const [name, text] of Object.entries(projectFiles)) {
			if (text === null) continue;
			fs.mkdirSync(path.join(root, ".cursor", "rules"), { recursive: true });
			fs.writeFileSync(path.join(root, ".cursor", "rules", name), text);
		}
		fn(
			buildCursorRulesDriftDoctorChecks({
				projectRoot: root,
				rules: RULES,
				templatesRoot,
			}),
		);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
}

test("identical installed copies are ok without a warning", async () => {
	await withDriftFixture(
		{ "rule-a.mdc": "# Rule A\nbody\n", "rule-b.mdc": "# Rule B\nbody\n" },
		{ "rule-a.mdc": "# Rule A\nbody\n", "rule-b.mdc": "# Rule B\nbody\n" },
		(checks) => {
			assert.equal(checks.length, 2);
			for (const check of checks) {
				assert.equal(check.ok, true);
				assert.equal(check.warning, undefined);
				assert.equal(check.suggestedCommand, undefined);
			}
		},
	);
});

test("an edited copy warns and suggests spine rules install --force", async () => {
	await withDriftFixture(
		{ "rule-a.mdc": "# Rule A\nbody\n", "rule-b.mdc": "# Rule B\nstale body\n" },
		{ "rule-a.mdc": "# Rule A\nbody\n", "rule-b.mdc": "# Rule B\nnew body\n" },
		(checks) => {
			assert.equal(checks.length, 2);
			const drifted = checks.find((check) => check.warning);
			assert.ok(drifted, "expected one warning check");
			assert.equal(drifted.ok, true, "drift advisory must stay non-blocking");
			assert.equal(drifted.suggestedCommand, "spine rules install --force");
			assert.match(drifted.detail, /rule-b\.mdc/);
			assert.match(drifted.detail, /templates\/cursor-rules\/rule-b\.mdc/);
			const clean = checks.find((check) => !check.warning);
			assert.ok(clean, "identical copy still reported ok");
			assert.match(clean.label, /rule-a\.mdc/);
		},
	);
});

test("CRLF line endings do not count as drift", async () => {
	await withDriftFixture(
		{ "rule-a.mdc": "# Rule A\r\nbody\r\n", "rule-b.mdc": "# Rule B\nbody\n" },
		{ "rule-a.mdc": "# Rule A\nbody\n", "rule-b.mdc": "# Rule B\nbody\n" },
		(checks) => {
			assert.equal(checks.some((check) => check.warning), false);
		},
	);
});

test("a rule that is not installed emits no check", async () => {
	await withDriftFixture(
		{ "rule-a.mdc": "# Rule A\nbody\n", "rule-b.mdc": null },
		{ "rule-a.mdc": "# Rule A\nbody\n", "rule-b.mdc": "# Rule B\nbody\n" },
		(checks) => {
			assert.equal(checks.length, 1);
			assert.match(checks[0].label, /rule-a\.mdc/);
			assert.equal(checks[0].warning, undefined);
		},
	);
});

test("no .cursor directory means zero checks", async () => {
	await withDriftFixture(
		{ "rule-a.mdc": null, "rule-b.mdc": null },
		{ "rule-a.mdc": "# Rule A\nbody\n", "rule-b.mdc": "# Rule B\nbody\n" },
		(checks) => {
			assert.deepEqual(checks, []);
		},
	);
});

test("pi-spine's own installed spine rules match the packaged templates", () => {
	const checks = buildCursorRulesDriftDoctorChecks({ projectRoot: PACKAGE_ROOT });
	assert.equal(checks.length, PACKAGED_CURSOR_RULES.length, JSON.stringify(checks));
	for (const check of checks) {
		assert.equal(check.warning, undefined, check.detail);
	}
});
