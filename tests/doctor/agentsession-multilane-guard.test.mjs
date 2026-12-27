/**
 * SP-1008 — Fail fast when agentSession cannot isolate lanes.
 *
 * Doctor/preflight guard: `agentSession` fails closed when it cannot isolate
 * lanes — multi-lane runs (`lanes.maxParallel > 1`) or matrix task packets
 * that require `SPINE_MATRIX_*` extraEnv (#317). Single-lane agentSession and
 * the default subprocess backend stay allowed.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
	AGENT_SESSION_FAIL_CLOSED_COMMAND,
	agentSessionIsolationIssues,
	buildWorkerBackendDoctorCheck,
	WORKER_BACKEND_DOCTOR_LABEL,
} from "../../src/config/worker-backend.mjs";
import { hasMatrixTaskPackets } from "../../src/doctor/run-doctor-checks.mjs";

const MULTI_LANE_CONFIG = { lanes: { workerBackend: "agentSession", maxParallel: 2 } };
const SINGLE_LANE_CONFIG = { lanes: { workerBackend: "agentSession", maxParallel: 1 } };

const MATRIX_PROMPT = [
	"# Task: SP-901 — matrix sample",
	"",
	"## Mission",
	"Write the {matrix.region} report.",
	"",
	"## Steps",
	"### Step 1: Row work",
	"",
	"- [ ] Write out/{matrix.run_id}.txt",
	"",
	"## Matrix",
	"| run_id | region |",
	"|--------|--------|",
	"| a | us-east-1 |",
	"| b | eu-west-1 |",
	"",
].join("\n");

const PLAIN_PROMPT = [
	"# Task: SP-902 — plain sample",
	"",
	"## Steps",
	"### Step 1: Work",
	"",
	"- [ ] Write out/plain.txt",
	"",
].join("\n");

/**
 * @param {string} tasksRoot
 * @param {string} folderName
 * @param {string} promptBody
 * @returns {string}
 */
function writeTaskPacket(tasksRoot, folderName, promptBody) {
	const folder = path.join(tasksRoot, folderName);
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(path.join(folder, "PROMPT.md"), promptBody, "utf-8");
	return folder;
}

test("multi-lane agentSession config fails the guard", () => {
	const check = buildWorkerBackendDoctorCheck(MULTI_LANE_CONFIG);
	assert.equal(check.label, WORKER_BACKEND_DOCTOR_LABEL);
	assert.equal(check.ok, false);
	assert.match(check.detail, /agentSession \(opt-in\)/);
	assert.match(check.detail, /maxParallel=2/);
	assert.match(check.detail, /isolation/);
	assert.match(check.detail, /SP-1020|#317/);
	assert.equal(check.suggestedCommand, AGENT_SESSION_FAIL_CLOSED_COMMAND);
});

test("multi-lane guard uses engine default (1) when maxParallel is unset", () => {
	// engine-lanes.mjs resolves lanes.maxParallel ?? 1 — unset stays single-lane.
	assert.deepEqual(agentSessionIsolationIssues({ lanes: { workerBackend: "agentSession" } }), []);
	const check = buildWorkerBackendDoctorCheck({ lanes: { workerBackend: "agentSession" } });
	assert.equal(check.ok, true);
	assert.equal(check.warning, true);
});

test("single-lane agentSession still allowed", () => {
	const check = buildWorkerBackendDoctorCheck(SINGLE_LANE_CONFIG);
	assert.equal(check.ok, true);
	assert.equal(check.warning, true);
	assert.match(check.detail, /pi-coding-agent peer available/);
	assert.match(check.detail, /subprocess remains default/);
	assert.doesNotMatch(check.detail, /isolation/);
	assert.doesNotMatch(check.detail, /extraEnv/);
});

test("matrix extraEnv requirement fails closed with the same message shape", () => {
	const check = buildWorkerBackendDoctorCheck(SINGLE_LANE_CONFIG, { matrixExtraEnvRequired: true });
	assert.equal(check.label, WORKER_BACKEND_DOCTOR_LABEL);
	assert.equal(check.ok, false);
	assert.match(check.detail, /matrix task packets present/);
	assert.match(check.detail, /SPINE_MATRIX_/);
	assert.match(check.detail, /extraEnv/);
	assert.match(check.detail, /#317/);
	assert.equal(check.suggestedCommand, AGENT_SESSION_FAIL_CLOSED_COMMAND);
});

test("multi-lane and matrix causes combine in one fail-closed message", () => {
	const check = buildWorkerBackendDoctorCheck(MULTI_LANE_CONFIG, { matrixExtraEnvRequired: true });
	assert.equal(check.ok, false);
	assert.match(check.detail, /maxParallel=2/);
	assert.match(check.detail, /extraEnv/);
	assert.equal(check.suggestedCommand, AGENT_SESSION_FAIL_CLOSED_COMMAND);
});

test("default subprocess is unchanged and ignores guard options", () => {
	const unset = buildWorkerBackendDoctorCheck({ lanes: { maxParallel: 4 } });
	assert.equal(unset.ok, true);
	assert.match(unset.detail, /subprocess/);

	const explicit = buildWorkerBackendDoctorCheck(
		{ lanes: { workerBackend: "subprocess", maxParallel: 8 } },
		{ matrixExtraEnvRequired: true },
	);
	assert.equal(explicit.ok, true);
	assert.match(explicit.detail, /subprocess/);
});

test("agentSessionIsolationIssues is pure and names each gap", () => {
	assert.deepEqual(agentSessionIsolationIssues(SINGLE_LANE_CONFIG), []);
	// Backend filtering is the builder's job — the helper only maps config to gaps.
	assert.deepEqual(agentSessionIsolationIssues(SINGLE_LANE_CONFIG, {}), []);

	const multi = agentSessionIsolationIssues(MULTI_LANE_CONFIG);
	assert.equal(multi.length, 1);
	assert.match(multi[0], /maxParallel=2/);
	assert.match(multi[0], /SP-1020/);

	const matrix = agentSessionIsolationIssues(SINGLE_LANE_CONFIG, { matrixExtraEnvRequired: true });
	assert.equal(matrix.length, 1);
	assert.match(matrix[0], /SPINE_MATRIX_/);
	assert.match(matrix[0], /extraEnv/);

	const both = agentSessionIsolationIssues(MULTI_LANE_CONFIG, { matrixExtraEnvRequired: true });
	assert.equal(both.length, 2);
});

test("hasMatrixTaskPackets feeds the doctor wiring from task packets", () => {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "spine-doctor-aguard-"));
	try {
		const tasksRoot = path.join(root, "spine-tasks");
		assert.equal(hasMatrixTaskPackets(tasksRoot), false);
		assert.equal(hasMatrixTaskPackets(null), false);

		fs.mkdirSync(tasksRoot, { recursive: true });
		writeTaskPacket(tasksRoot, "SP-901-matrix-row", MATRIX_PROMPT);
		assert.equal(hasMatrixTaskPackets(tasksRoot), true);

		writeTaskPacket(tasksRoot, "SP-902-plain-task", PLAIN_PROMPT);
		assert.equal(hasMatrixTaskPackets(tasksRoot), true);

		// Header-only table (no data rows) does not count.
		fs.rmSync(path.join(tasksRoot, "SP-901-matrix-row"), { recursive: true, force: true });
		writeTaskPacket(
			tasksRoot,
			"SP-903-matrix-empty",
			"# Task\n\n## Matrix\n| run_id |\n|--------|\n",
		);
		assert.equal(hasMatrixTaskPackets(tasksRoot), false);

		// A table under a later section does not leak into an empty Matrix heading.
		fs.rmSync(path.join(tasksRoot, "SP-903-matrix-empty"), { recursive: true, force: true });
		writeTaskPacket(
			tasksRoot,
			"SP-904-matrix-heading-no-table",
			"# Task\n\n## Matrix\n\n## Notes\n| run_id |\n|--------|\n| a | x |\n",
		);
		assert.equal(hasMatrixTaskPackets(tasksRoot), false);
	} finally {
		fs.rmSync(root, { recursive: true, force: true });
	}
});
