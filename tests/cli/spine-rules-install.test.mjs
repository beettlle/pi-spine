import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { runSpineRules } from "../../src/cli/rules.mjs";
import {
	PACKAGED_CURSOR_RULES,
	installCursorRules,
} from "../../src/config/cursor-rules/install.mjs";
import { initGitRepo, destroyGitRepo } from "../helpers/git-fixture.mjs";

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** @param {string} projectRoot */
function rulesRoot(projectRoot) {
	return path.join(projectRoot, ".cursor", "rules");
}

test("installCursorRules creates all three packaged rules in a temp project", async () => {
	const projectRoot = await initGitRepo("spine-rules-install-create-");
	try {
		const result = installCursorRules({ projectRoot });
		assert.equal(result.ok, true);
		assert.deepEqual(
			result.actions.map((entry) => entry.action),
			["create", "create", "create"],
		);
		assert.equal(result.written, 3);

		for (const rule of PACKAGED_CURSOR_RULES) {
			const target = path.join(projectRoot, rule.targetRelPath);
			const template = path.join(REPO_ROOT, rule.templateRelPath);
			assert.ok(fs.existsSync(target), `missing ${rule.targetRelPath}`);
			assert.deepEqual(
				fs.readFileSync(target),
				fs.readFileSync(template),
				`${rule.name} must be a byte-for-byte copy`,
			);
		}
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("installCursorRules skips existing files without force", async () => {
	const projectRoot = await initGitRepo("spine-rules-install-skip-");
	try {
		assert.equal(installCursorRules({ projectRoot }).written, 3);

		// Local edit must survive a non-forced install.
		const target = path.join(rulesRoot(projectRoot), "spine-task-authoring.mdc");
		fs.writeFileSync(target, "local edit\n", "utf-8");

		const result = installCursorRules({ projectRoot });
		assert.deepEqual(
			result.actions.map((entry) => entry.action),
			["skip", "skip", "skip"],
		);
		assert.equal(result.written, 0);
		assert.equal(fs.readFileSync(target, "utf-8"), "local edit\n");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("installCursorRules --force overwrites existing files with packaged bytes", async () => {
	const projectRoot = await initGitRepo("spine-rules-install-force-");
	try {
		assert.equal(installCursorRules({ projectRoot }).written, 3);

		const target = path.join(rulesRoot(projectRoot), "spine-operator-cursor.mdc");
		fs.writeFileSync(target, "stale local copy\n", "utf-8");

		const result = installCursorRules({ projectRoot, force: true });
		assert.deepEqual(
			result.actions.map((entry) => entry.action),
			["overwrite", "overwrite", "overwrite"],
		);
		assert.equal(result.written, 3);
		assert.deepEqual(
			fs.readFileSync(target),
			fs.readFileSync(path.join(REPO_ROOT, "templates/cursor-rules/spine-operator-cursor.mdc")),
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("installCursorRules --dry-run plans actions but writes nothing", async () => {
	const projectRoot = await initGitRepo("spine-rules-install-dryrun-");
	try {
		const planned = installCursorRules({ projectRoot, dryRun: true });
		assert.deepEqual(
			planned.actions.map((entry) => entry.action),
			["create", "create", "create"],
		);
		assert.equal(planned.written, 0);
		assert.equal(fs.existsSync(rulesRoot(projectRoot)), false);

		// With files present, dry run reports skip and still writes nothing.
		assert.equal(installCursorRules({ projectRoot }).written, 3);
		const target = path.join(rulesRoot(projectRoot), "spine-worker-cursor.mdc");
		fs.writeFileSync(target, "keep me\n", "utf-8");

		const plannedSkip = installCursorRules({ projectRoot, dryRun: true });
		assert.deepEqual(
			plannedSkip.actions.map((entry) => entry.action),
			["skip", "skip", "skip"],
		);
		assert.equal(plannedSkip.written, 0);
		assert.equal(fs.readFileSync(target, "utf-8"), "keep me\n");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("runSpineRules install refreshes .spine/rules-manifest.json with the new rules", async () => {
	const projectRoot = await initGitRepo("spine-rules-install-cli-");
	try {
		const result = runSpineRules({ projectRoot, args: ["install"] });
		assert.equal(result.exitCode, 0, result.output);
		assert.match(result.output, /spine-task-authoring\.mdc \(create\)/);
		assert.match(result.output, /refreshed \.spine\/rules-manifest\.json/);

		const manifest = JSON.parse(
			fs.readFileSync(path.join(projectRoot, ".spine", "rules-manifest.json"), "utf-8"),
		);
		const manifestPaths = manifest.rules.map((/** @type {{ relPath: string }} */ entry) => entry.relPath);
		for (const rule of PACKAGED_CURSOR_RULES) {
			assert.ok(manifestPaths.includes(rule.name), `manifest missing ${rule.name}`);
		}
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("runSpineRules install --json reports per-file actions", async () => {
	const projectRoot = await initGitRepo("spine-rules-install-json-");
	try {
		const result = runSpineRules({ projectRoot, args: ["install", "--json"] });
		assert.equal(result.exitCode, 0, result.output);
		const payload = JSON.parse(result.output);
		assert.equal(payload.ok, true);
		assert.equal(payload.written, 3);
		assert.equal(payload.manifestRefreshed, true);
		assert.deepEqual(
			payload.actions.map((/** @type {{ action: string }} */ entry) => entry.action),
			["create", "create", "create"],
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("runSpineRules install --dry-run --json leaves no files behind", async () => {
	const projectRoot = await initGitRepo("spine-rules-install-json-dryrun-");
	try {
		const result = runSpineRules({ projectRoot, args: ["install", "--dry-run", "--json"] });
		assert.equal(result.exitCode, 0, result.output);
		const payload = JSON.parse(result.output);
		assert.equal(payload.dryRun, true);
		assert.equal(payload.written, 0);
		assert.equal(payload.manifestRefreshed, false);
		assert.equal(fs.existsSync(rulesRoot(projectRoot)), false);
		// init already wrote the manifest — a dry run must not touch it.
		const manifestPath = path.join(projectRoot, ".spine", "rules-manifest.json");
		assert.ok(fs.existsSync(manifestPath));
		const manifestBefore = fs.readFileSync(manifestPath, "utf-8");
		runSpineRules({ projectRoot, args: ["install", "--dry-run", "--json"] });
		assert.equal(fs.readFileSync(manifestPath, "utf-8"), manifestBefore);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("packaged templates stay in parity with this repo's .cursor/rules copies", () => {
	for (const rule of PACKAGED_CURSOR_RULES) {
		const repoCopy = fs.readFileSync(path.join(REPO_ROOT, ".cursor/rules", rule.name));
		const packagedCopy = fs.readFileSync(path.join(REPO_ROOT, rule.templateRelPath));
		assert.ok(
			repoCopy.equals(packagedCopy),
			`.cursor/rules/${rule.name} drifted from ${rule.templateRelPath} — re-copy the rule into templates/cursor-rules/`,
		);
	}
});
