import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import test from "node:test";
import {
	SPINE_INIT_BUILD_COMMAND,
	SPINE_INIT_COVERAGE_COMMAND,
	SPINE_INIT_TEST_COMMAND,
	loadSpineConfigTemplate,
	runInit,
} from "../../bin/spine-init.mjs";
import { buildTestingEvidenceDoctorChecks } from "../../bin/spine-doctor.mjs";

test("spine-config template defaults mirror package.json script patterns", () => {
	const template = loadSpineConfigTemplate();
	assert.equal(template.testing.build, SPINE_INIT_BUILD_COMMAND);
	assert.equal(template.testing.test, SPINE_INIT_TEST_COMMAND);
	assert.equal(template.testing.testWithCoverage, SPINE_INIT_COVERAGE_COMMAND);
	assert.equal(template.agents.worker.model, "cursor/auto");
	assert.equal(template.agents.reviewer.model, "cursor/auto");
	assert.equal(template.agents.supervisor.model, "inherit");
});

test("init detects npm scripts into testing fields including coverage command", async () => {
	const projectRoot = await mkdtemp(path.join(os.tmpdir(), "spine-config-testing-"));
	try {
		fs.writeFileSync(
			path.join(projectRoot, "package.json"),
			JSON.stringify(
				{
					name: "spine-config-testing-fixture",
					version: "0.0.0",
					scripts: {
						typecheck: SPINE_INIT_BUILD_COMMAND,
						test: SPINE_INIT_TEST_COMMAND.replace(/^npm test$/, "node --test"),
						"coverage:check": SPINE_INIT_COVERAGE_COMMAND,
					},
				},
				null,
				2,
			),
			"utf-8",
		);
		const result = runInit(projectRoot, ["--dry-run"]);
		assert.equal(result.ok, true);
		assert.equal(result.config.testing.build, "npm run typecheck");
		assert.equal(result.config.testing.test, "npm test");
		assert.equal(result.config.testing.testWithCoverage, SPINE_INIT_COVERAGE_COMMAND);
		// The fixture is not a git repo, so init also emits the baseBranch hint (SP-969).
		assert.deepEqual(
			result.hints.filter((hint) => !hint.includes("baseBranch")),
			[],
		);
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});

test("init without ecosystem markers leaves testing empty and exposes hints", async () => {
	const projectRoot = await mkdtemp(path.join(os.tmpdir(), "spine-config-testing-"));
	try {
		const result = runInit(projectRoot, ["--dry-run"]);
		assert.equal(result.ok, true);
		assert.equal(result.config.testing.build, "");
		assert.equal(result.config.testing.test, "");
		assert.equal(result.config.testing.testWithCoverage, "");
		assert.ok(Array.isArray(result.hints));
		assert.ok(result.hints.some((hint) => hint.includes('spine settings set testing.test')));
	} finally {
		await rm(projectRoot, { recursive: true, force: true });
	}
});

test("dogfood spine-config has non-empty testing fields", () => {
	const configPath = path.resolve(".spine/spine-config.json");
	const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
	for (const field of ["build", "test", "testWithCoverage"]) {
		assert.ok(config.testing[field]?.trim(), `testing.${field} must be non-empty`);
	}
});

test("buildTestingEvidenceDoctorChecks warns on empty build when collectBuildEvidence", () => {
	const checks = buildTestingEvidenceDoctorChecks({
		gates: { collectBuildEvidence: true, collectTestEvidence: true },
		testing: { build: "", test: "npm test", testWithCoverage: "" },
	});
	assert.equal(checks.length, 1);
	assert.equal(checks[0].label, "testing.build (evidence gate)");
	assert.equal(checks[0].warning, true);
});

test("buildTestingEvidenceDoctorChecks warns on empty test when collectTestEvidence", () => {
	const checks = buildTestingEvidenceDoctorChecks({
		gates: { collectBuildEvidence: false, collectTestEvidence: true },
		testing: { build: "npm run typecheck", test: "", testWithCoverage: "" },
	});
	assert.equal(checks.length, 1);
	assert.equal(checks[0].label, "testing.test (evidence gate)");
	assert.equal(checks[0].warning, true);
});

test("buildTestingEvidenceDoctorChecks passes when commands configured", () => {
	const checks = buildTestingEvidenceDoctorChecks({
		gates: { collectBuildEvidence: true, collectTestEvidence: true },
		testing: {
			build: "npm run typecheck",
			test: "npm test",
			testWithCoverage: "npm run coverage:check",
		},
	});
	assert.deepEqual(checks, []);
});

test("buildTestingEvidenceDoctorChecks treats collectTestEvidence default as enabled", () => {
	const checks = buildTestingEvidenceDoctorChecks({
		gates: { collectBuildEvidence: false },
		testing: { build: "", test: "", testWithCoverage: "" },
	});
	assert.equal(checks.length, 1);
	assert.equal(checks[0].label, "testing.test (evidence gate)");
});
