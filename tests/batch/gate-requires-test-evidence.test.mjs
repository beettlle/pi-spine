import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { runSpineGate } from "../../bin/spine-gate.mjs";
import {
	evidenceCompletePath,
	evidenceDir,
	loadGateRecord,
	openIntegrateGate,
} from "../../src/batch/gate.mjs";
import { readJournalEvents } from "../../src/batch/journal.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

const BATCH_ID = "20261227T120000";

function completedFixture() {
	return {
		batchId: BATCH_ID,
		phase: "completed",
		baseBranch: "main",
		orchBranch: null,
		failedTasks: 0,
		succeededTasks: 1,
		totalTasks: 1,
		tasks: [{ taskId: "SP-1003", status: "succeeded", doneFileFound: true }],
	};
}

function gateConfig(testCommand) {
	return {
		baseBranch: "main",
		gates: { collectTestEvidence: true, collectBuildEvidence: false },
		testing: { test: testCommand, build: "", testWithCoverage: "", review: "" },
	};
}

test("required missing test-output rejects the gate and surfaces a journaled reason", async () => {
	const projectRoot = await initGitRepo("spine-gate-test-evidence-missing-");
	try {
		const outputPath = path.join(evidenceDir(projectRoot, BATCH_ID), "test-output.txt");
		fs.mkdirSync(outputPath, { recursive: true });

		const opened = openIntegrateGate({
			projectRoot,
			batchId: BATCH_ID,
			batchState: completedFixture(),
			config: gateConfig(`node -e "console.log('test-ok')"`),
		});

		assert.equal(opened.gate.status, "rejected");
		assert.equal(loadGateRecord(projectRoot, BATCH_ID).status, "rejected");
		assert.match(opened.extendedError, /evidence\/test-output\.txt/);
		assert.equal(fs.existsSync(evidenceCompletePath(projectRoot, BATCH_ID)), false);

		const missing = readJournalEvents(projectRoot, BATCH_ID).find(
			(event) => event.type === "gate.test_evidence_missing",
		);
		assert.ok(missing);
		assert.equal(missing.payload.evidenceRef, "evidence/test-output.txt");
		assert.match(missing.payload.reason, /evidence collection failed/);

		const status = runSpineGate({ projectRoot, args: ["status", "--batch", BATCH_ID] });
		assert.match(status.output, /evidence\/test-output\.txt/);
		assert.match(status.output, /evidence collection failed/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("successful test evidence collection leaves the gate pending with the output listed", async () => {
	const projectRoot = await initGitRepo("spine-gate-test-evidence-success-");
	try {
		const opened = openIntegrateGate({
			projectRoot,
			batchId: BATCH_ID,
			batchState: completedFixture(),
			config: gateConfig(`node -e "console.log('test-ok')"`),
		});

		assert.equal(opened.gate.status, "pending");
		assert.ok(opened.evidenceRefs.includes("evidence/test-output.txt"));
		assert.equal(opened.extendedError, null);
		assert.match(
			fs.readFileSync(path.join(evidenceDir(projectRoot, BATCH_ID), "test-output.txt"), "utf-8"),
			/test-ok/,
		);
		assert.equal(fs.existsSync(evidenceCompletePath(projectRoot, BATCH_ID)), true);
		assert.equal(
			readJournalEvents(projectRoot, BATCH_ID).some((event) => event.type === "gate.test_evidence_missing"),
			false,
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("empty testing.test does not require test-output", async () => {
	const projectRoot = await initGitRepo("spine-gate-test-evidence-empty-");
	try {
		const opened = openIntegrateGate({
			projectRoot,
			batchId: BATCH_ID,
			batchState: completedFixture(),
			config: gateConfig(""),
		});

		assert.equal(opened.gate.status, "pending");
		assert.equal(opened.evidenceRefs.includes("evidence/test-output.txt"), false);
		assert.equal(fs.existsSync(path.join(evidenceDir(projectRoot, BATCH_ID), "test-output.txt")), false);
		assert.equal(
			readJournalEvents(projectRoot, BATCH_ID).some((event) => event.type === "gate.test_evidence_missing"),
			false,
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
