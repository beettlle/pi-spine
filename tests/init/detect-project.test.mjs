import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import test from "node:test";
import { detectProject } from "../../src/init/detect-project.mjs";
import { parseEvidenceCommandChain } from "../../src/batch/evidence-command.mjs";

async function createFixture(files = {}) {
	const dir = await mkdtemp(path.join(os.tmpdir(), "spine-detect-project-"));
	for (const [name, content] of Object.entries(files)) {
		fs.writeFileSync(path.join(dir, name), content, "utf-8");
	}
	return dir;
}

async function withFixture(files, run) {
	const dir = await createFixture(files);
	try {
		return await run(dir);
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}

/** Invariant (#445): every emitted command must pass the gate evidence parser. */
function assertAllCommandsGateSafe(result) {
	for (const field of ["build", "test", "testWithCoverage"]) {
		const command = result.testing[field];
		if (command === "") continue;
		assert.doesNotThrow(
			() => parseEvidenceCommandChain(command),
			`testing.${field} command must pass parseEvidenceCommandChain: ${command}`,
		);
	}
}

function writePackageJson(scripts) {
	return JSON.stringify({ name: "fixture", version: "0.0.0", scripts }, null, 2);
}

test("npm project with full scripts maps typecheck/test/coverage:check", async () => {
	const result = await withFixture(
		{
			"package.json": writePackageJson({
				typecheck: "tsc --noEmit",
				test: "node --test",
				"coverage:check": "node scripts/run-coverage.mjs",
			}),
		},
		(dir) => detectProject(dir),
	);
	assert.equal(result.kind, "npm");
	assert.equal(result.testing.build, "npm run typecheck");
	assert.equal(result.testing.test, "npm test");
	assert.equal(result.testing.testWithCoverage, "npm run coverage:check");
	assert.deepEqual(result.hints, []);
	assertAllCommandsGateSafe(result);
});

test("npm project falls back to build and test:coverage scripts", async () => {
	const result = await withFixture(
		{
			"package.json": writePackageJson({
				build: "tsc -p .",
				test: "node --test",
				"test:coverage": "c8 node --test",
			}),
		},
		(dir) => detectProject(dir),
	);
	assert.equal(result.kind, "npm");
	assert.equal(result.testing.build, "npm run build");
	assert.equal(result.testing.test, "npm test");
	assert.equal(result.testing.testWithCoverage, "npm run test:coverage");
	assert.deepEqual(result.hints, []);
	assertAllCommandsGateSafe(result);
});

test("npm project with partial scripts leaves missing fields empty with a hint", async () => {
	const result = await withFixture(
		{ "package.json": writePackageJson({ test: "node --test" }) },
		(dir) => detectProject(dir),
	);
	assert.equal(result.kind, "npm");
	assert.equal(result.testing.build, "");
	assert.equal(result.testing.test, "npm test");
	assert.equal(result.testing.testWithCoverage, "");
	assert.equal(result.hints.length, 1);
	assert.match(result.hints[0], /spine settings set testing\.test "<command>"/);
	assertAllCommandsGateSafe(result);
});

test("npm project without any relevant scripts leaves all fields empty with a hint", async () => {
	const result = await withFixture(
		{ "package.json": writePackageJson({ lint: "eslint ." }) },
		(dir) => detectProject(dir),
	);
	assert.equal(result.kind, "npm");
	assert.equal(result.testing.build, "");
	assert.equal(result.testing.test, "");
	assert.equal(result.testing.testWithCoverage, "");
	assert.equal(result.hints.length, 1);
	assert.match(result.hints[0], /spine settings set testing\.test "<command>"/);
	assertAllCommandsGateSafe(result);
});

test("malformed package.json falls back to unknown with a hint", async () => {
	const result = await withFixture(
		{ "package.json": "{ not valid json" },
		(dir) => detectProject(dir),
	);
	assert.equal(result.kind, "unknown");
	assert.equal(result.testing.build, "");
	assert.equal(result.testing.test, "");
	assert.equal(result.testing.testWithCoverage, "");
	assert.equal(result.hints.length, 1);
	assert.match(result.hints[0], /spine settings set testing\.test "<command>"/);
	assertAllCommandsGateSafe(result);
});

test("flutter project detects marker but degrades to hints outside evidence allowlist", async () => {
	const result = await withFixture(
		{ "pubspec.yaml": "name: fixture\nenvironment:\n  sdk: ^3.0.0\n" },
		(dir) => detectProject(dir),
	);
	assert.equal(result.kind, "flutter");
	// flutter is not in the gate evidence executable allowlist (deny-listed
	// file) — writing it would fail every integrate gate, so init leaves the
	// fields empty and hints the manual command instead.
	assert.equal(result.testing.build, "");
	assert.equal(result.testing.test, "");
	assert.equal(result.testing.testWithCoverage, "");
	assert.ok(result.hints.some((h) => h.includes('spine settings set testing.test "flutter test"')));
	assert.ok(result.hints.some((h) => h.includes('spine settings set testing.build "flutter analyze"')));
	assertAllCommandsGateSafe(result);
});

test("python project detects pyproject.toml and hints pytest", async () => {
	const result = await withFixture(
		{ "pyproject.toml": "[project]\nname = \"fixture\"\n" },
		(dir) => detectProject(dir),
	);
	assert.equal(result.kind, "python");
	assert.equal(result.testing.build, "");
	assert.equal(result.testing.test, "");
	assert.equal(result.testing.testWithCoverage, "");
	assert.ok(result.hints.some((h) => h.includes('spine settings set testing.test "pytest"')));
	assertAllCommandsGateSafe(result);
});

test("go project detects go.mod and hints go vet/go test", async () => {
	const result = await withFixture({ "go.mod": "module fixture\n\ngo 1.22\n" }, (dir) =>
		detectProject(dir),
	);
	assert.equal(result.kind, "go");
	assert.equal(result.testing.build, "");
	assert.equal(result.testing.test, "");
	assert.ok(result.hints.some((h) => h.includes('spine settings set testing.build "go vet ./..."')));
	assert.ok(result.hints.some((h) => h.includes('spine settings set testing.test "go test ./..."')));
	assertAllCommandsGateSafe(result);
});

test("rust project emits allowlisted cargo commands", async () => {
	const result = await withFixture(
		{ "Cargo.toml": "[package]\nname = \"fixture\"\nversion = \"0.1.0\"\n" },
		(dir) => detectProject(dir),
	);
	assert.equal(result.kind, "rust");
	assert.equal(result.testing.build, "cargo check");
	assert.equal(result.testing.test, "cargo test");
	assert.equal(result.testing.testWithCoverage, "");
	assert.deepEqual(result.hints, []);
	assertAllCommandsGateSafe(result);
});

test("swift project detects Package.swift and hints swift build/swift test", async () => {
	const result = await withFixture({ "Package.swift": "// swift-tools-version:5.9\n" }, (dir) =>
		detectProject(dir),
	);
	assert.equal(result.kind, "swift");
	assert.equal(result.testing.build, "");
	assert.equal(result.testing.test, "");
	assert.ok(result.hints.some((h) => h.includes('spine settings set testing.build "swift build"')));
	assert.ok(result.hints.some((h) => h.includes('spine settings set testing.test "swift test"')));
	assertAllCommandsGateSafe(result);
});

test("unknown project leaves fields empty with a hint", async () => {
	const result = await withFixture({}, (dir) => detectProject(dir));
	assert.equal(result.kind, "unknown");
	assert.equal(result.testing.build, "");
	assert.equal(result.testing.test, "");
	assert.equal(result.testing.testWithCoverage, "");
	assert.equal(result.hints.length, 1);
	assert.match(result.hints[0], /spine settings set testing\.test "<command>"/);
	assertAllCommandsGateSafe(result);
});

test("ecosystem markers win over package.json for non-node projects", async () => {
	const result = await withFixture(
		{
			"Cargo.toml": "[package]\nname = \"fixture\"\n",
			"package.json": writePackageJson({ test: "node --test" }),
		},
		(dir) => detectProject(dir),
	);
	assert.equal(result.kind, "rust");
	assert.equal(result.testing.build, "cargo check");
});
