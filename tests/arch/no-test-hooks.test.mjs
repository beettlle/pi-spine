/**
 * Arch guard against test-only environment hooks in production code (SP-1024 / #318).
 *
 * Test seams must use explicit injection instead of `SPINE_TEST_` environment
 * variables. The unrelated worker/review stubs remain supported.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const TEST_HOOK_PATTERN = /SPINE_TEST_/;

/**
 * Recursively list regular files under `rootDir`, returning absolute paths.
 * Missing roots are empty so the same scanner works for synthetic fixtures.
 *
 * @param {string} rootDir
 * @returns {string[]}
 */
function listFiles(rootDir) {
	if (!fs.existsSync(rootDir)) return [];
	/** @type {string[]} */
	const files = [];
	for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
		const fullPath = path.join(rootDir, entry.name);
		if (entry.isDirectory()) {
			files.push(...listFiles(fullPath));
		} else if (entry.isFile()) {
			files.push(fullPath);
		}
	}
	return files.sort();
}

/**
 * Find files containing the forbidden production test-hook prefix.
 *
 * @param {string} rootDir
 * @returns {string[]} absolute paths, sorted
 */
function findTestHookFiles(rootDir) {
	return listFiles(rootDir).filter((filePath) =>
		TEST_HOOK_PATTERN.test(fs.readFileSync(filePath, "utf8")),
	);
}

/**
 * @param {string} absolutePath
 * @param {string} rootDir
 * @returns {string} root-relative POSIX path
 */
function relativePosix(absolutePath, rootDir) {
	return path.relative(rootDir, absolutePath).split(path.sep).join("/");
}

test("production src/ and bin/ contain no SPINE_TEST_ hooks", () => {
	const violations = ["src", "bin"].flatMap((rootName) => {
		const rootDir = path.join(REPO_ROOT, rootName);
		return findTestHookFiles(rootDir).map((filePath) => relativePosix(filePath, REPO_ROOT));
	});
	assert.deepEqual(
		violations,
		[],
		`Production test hooks are forbidden (#318):\n${violations.join("\n")}\n` +
			"Use explicit test-injection seams instead of test-only environment variables.",
	);
});

test("scanner detects reintroduced hooks recursively in src/ and bin/", () => {
	const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "no-test-hooks-guard-"));
	try {
		const srcRoot = path.join(tmpRoot, "src");
		const binRoot = path.join(tmpRoot, "bin");
		fs.mkdirSync(path.join(srcRoot, "nested"), { recursive: true });
		fs.mkdirSync(binRoot, { recursive: true });
		fs.writeFileSync(
			path.join(srcRoot, "nested", "hook.mjs"),
			'process.env.SPINE_TEST_REINTRODUCED = "1";\n',
		);
		fs.writeFileSync(path.join(binRoot, "hook.mjs"), "// SPINE_TEST_ in a comment still counts\n");

		assert.deepEqual(
			findTestHookFiles(srcRoot).map((filePath) => relativePosix(filePath, srcRoot)),
			["nested/hook.mjs"],
		);
		assert.deepEqual(
			findTestHookFiles(binRoot).map((filePath) => relativePosix(filePath, binRoot)),
			["hook.mjs"],
		);
	} finally {
		fs.rmSync(tmpRoot, { recursive: true, force: true });
	}
});

test("scanner allows SPINE_WORKER_STUB and SPINE_REVIEW_STUB", () => {
	const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "no-test-hooks-stubs-"));
	try {
		fs.writeFileSync(
			path.join(tmpRoot, "supported-stubs.mjs"),
			"const enabled = process.env.SPINE_WORKER_STUB || process.env.SPINE_REVIEW_STUB;\n",
		);
		assert.deepEqual(findTestHookFiles(tmpRoot), []);
	} finally {
		fs.rmSync(tmpRoot, { recursive: true, force: true });
	}
});
