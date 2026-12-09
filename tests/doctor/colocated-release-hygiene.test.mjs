import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { buildColocatedReleaseHygieneDoctorCheck } from "../../src/doctor/colocated-release-hygiene.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

const DEFAULT_CONFIG = { paths: { tasksRoot: "spine-tasks" } };

/**
 * @param {string} projectRoot
 * @param {string} contents
 */
function writeGitattributes(projectRoot, contents) {
	fs.writeFileSync(path.join(projectRoot, ".gitattributes"), contents, "utf-8");
}

test("colocated release hygiene warns without failing when tracked surfaces lack export-ignore", async () => {
	const projectRoot = await initGitRepo("spine-release-hygiene-warn-");
	try {
		const check = buildColocatedReleaseHygieneDoctorCheck({
			projectRoot,
			config: DEFAULT_CONFIG,
		});
		assert.ok(check);
		assert.equal(check.ok, true);
		assert.equal(check.warning, true);
		assert.match(check.detail, /\.spine/);
		assert.match(check.detail, /spine-tasks/);
		assert.match(check.detail, /\/.spine\/ export-ignore/);
		assert.match(check.detail, /\/spine-tasks\/ export-ignore/);
		assert.match(
			check.detail,
			/docs\/adoption\/bootstrap-checklist\.md#release-hygiene-for-colocated-installs/,
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("colocated release hygiene does not warn when every tracked surface is covered", async () => {
	const projectRoot = await initGitRepo("spine-release-hygiene-covered-");
	try {
		writeGitattributes(
			projectRoot,
			[
				"/.spine/ export-ignore",
				"/spine-tasks/ export-ignore",
				"/.worktrees/ export-ignore",
				"/.review/ export-ignore",
			].join("\n"),
		);
		const check = buildColocatedReleaseHygieneDoctorCheck({
			projectRoot,
			config: DEFAULT_CONFIG,
		});
		assert.ok(check);
		assert.equal(check.ok, true);
		assert.equal(check.warning, undefined);
		assert.match(check.detail, /export-ignore present/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("colocated release hygiene rejects unanchored rules and reports only missing surfaces", async () => {
	const projectRoot = await initGitRepo("spine-release-hygiene-unanchored-");
	try {
		writeGitattributes(
			projectRoot,
			[
				"/.spine/ export-ignore",
				"spine-tasks/ export-ignore",
				"/.worktrees/ export-ignore",
				"/.review/ export-ignore",
			].join("\n"),
		);
		const check = buildColocatedReleaseHygieneDoctorCheck({
			projectRoot,
			config: DEFAULT_CONFIG,
		});
		assert.ok(check);
		assert.equal(check.warning, true);
		assert.match(check.detail, /missing[^:]*: spine-tasks/);
		assert.match(check.detail, /\/spine-tasks\/ export-ignore/);
		assert.doesNotMatch(check.detail, /Add to \.gitattributes:[^;]*\/\.spine\//);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("colocated release hygiene uses the configured tasks root and detects runtime surfaces only when tracked", async () => {
	const projectRoot = await initGitRepo("spine-release-hygiene-custom-root-", {
		tasksRoot: "taskplane-tasks",
	});
	try {
		for (const surface of [".worktrees/batch", ".review/run"]) {
			fs.mkdirSync(path.join(projectRoot, surface), { recursive: true });
			fs.writeFileSync(path.join(projectRoot, surface, "state.txt"), "state\n", "utf-8");
			execFileSync("git", ["add", "-f", "--", `${surface}/state.txt`], {
				cwd: projectRoot,
				stdio: "ignore",
			});
		}
		writeGitattributes(
			projectRoot,
			["/.spine/ export-ignore", "/taskplane-tasks/ export-ignore"].join("\n"),
		);
		const check = buildColocatedReleaseHygieneDoctorCheck({
			projectRoot,
			config: { paths: { tasksRoot: "taskplane-tasks" } },
		});
		assert.ok(check);
		assert.equal(check.warning, true);
		assert.match(check.detail, /\.worktrees/);
		assert.match(check.detail, /\.review/);
		assert.match(check.detail, /\/.worktrees\/ export-ignore/);
		assert.doesNotMatch(check.detail, /\/spine-tasks\/ export-ignore/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("colocated release hygiene skips a tracked-surface-free npm files allowlist layout", async () => {
	const projectRoot = await initGitRepo("spine-release-hygiene-clean-");
	try {
		execFileSync("git", ["rm", "-r", "--cached", "--", ".spine", "spine-tasks"], {
			cwd: projectRoot,
			stdio: "ignore",
		});
		fs.writeFileSync(
			path.join(projectRoot, "package.json"),
			JSON.stringify({ name: "clean-consumer", files: ["dist/"] }),
			"utf-8",
		);
		const check = buildColocatedReleaseHygieneDoctorCheck({
			projectRoot,
			config: DEFAULT_CONFIG,
		});
		assert.equal(check, null);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("colocated release hygiene accepts equivalent root-anchored recursive rules", async () => {
	const projectRoot = await initGitRepo("spine-release-hygiene-recursive-");
	try {
		writeGitattributes(
			projectRoot,
			["/.spine/** export-ignore", "/spine-tasks/** export-ignore"].join("\n"),
		);
		const check = buildColocatedReleaseHygieneDoctorCheck({
			projectRoot,
			config: DEFAULT_CONFIG,
		});
		assert.ok(check);
		assert.equal(check.warning, undefined);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("colocated release hygiene ignores an external tasks root", async () => {
	const projectRoot = await initGitRepo("spine-release-hygiene-external-root-");
	try {
		writeGitattributes(projectRoot, "/.spine/ export-ignore\n");
		const check = buildColocatedReleaseHygieneDoctorCheck({
			projectRoot,
			config: { paths: { tasksRoot: path.join(projectRoot, "..", "external-tasks") } },
		});
		assert.ok(check);
		assert.equal(check.warning, undefined);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
