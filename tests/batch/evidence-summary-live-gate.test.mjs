import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
	evidenceDir,
	getIntegrateGateStatus,
	openIntegrateGate,
} from "../../src/batch/gate.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

const TEST_CONFIG = {
	baseBranch: "main",
	testing: { test: "", build: "", testWithCoverage: "", review: "" },
	gates: { collectTestEvidence: false, collectBuildEvidence: false },
};

function completedFixture(batchId, orchBranch) {
	return {
		batchId,
		phase: "completed",
		baseBranch: "main",
		orchBranch,
		failedTasks: 0,
		succeededTasks: 1,
		totalTasks: 1,
		mergeResults: [{ waveIndex: 0, status: "succeeded" }],
		tasks: [{ taskId: "SP-1002", status: "succeeded", doneFileFound: true }],
	};
}

function createOrchWithWork(projectRoot, orchBranch) {
	execFileSync("git", ["checkout", "-b", orchBranch], { cwd: projectRoot, stdio: "ignore" });
	fs.writeFileSync(path.join(projectRoot, "orch-work.txt"), "lane merge landed on orch", "utf-8");
	execFileSync("git", ["add", "orch-work.txt"], { cwd: projectRoot, stdio: "ignore" });
	execFileSync("git", ["commit", "-m", "orch work"], { cwd: projectRoot, stdio: "ignore" });
	execFileSync("git", ["checkout", "main"], { cwd: projectRoot, stdio: "ignore" });
}

function readSummaryStatusLine(projectRoot, batchId, field) {
	const summaryPath = path.join(evidenceDir(projectRoot, batchId), "summary.md");
	const summary = fs.readFileSync(summaryPath, "utf-8");
	const line = summary.split("\n").find((row) => row.startsWith(`- **${field}:**`));
	assert.ok(line, `summary.md should contain a ${field} status row`);
	return line;
}

test("openIntegrateGate refreshes summary Gate row to the live pending status", async () => {
	const projectRoot = await initGitRepo("spine-summary-live-gate-");
	const batchId = "20261227T200000";
	const orchBranch = "orch/spine-summary-live-gate";
	try {
		createOrchWithWork(projectRoot, orchBranch);
		const opened = openIntegrateGate({
			projectRoot,
			batchId,
			batchState: completedFixture(batchId, orchBranch),
			config: TEST_CONFIG,
		});
		assert.equal(opened.opened, true);

		const live = getIntegrateGateStatus({ projectRoot, batchId });
		const gateLine = readSummaryStatusLine(projectRoot, batchId, "Gate");
		assert.equal(live.gate?.status, "pending");
		assert.equal(gateLine, `- **Gate:** ${live.headline}`);
		assert.match(gateLine, /\bpending\b/);
		assert.doesNotMatch(gateLine, /not opened/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("openIntegrateGate summary does not report integrate pending when orch is already merged", async () => {
	const projectRoot = await initGitRepo("spine-summary-merged-orch-");
	const batchId = "20261227T200001";
	const orchBranch = "orch/spine-summary-merged-orch";
	try {
		createOrchWithWork(projectRoot, orchBranch);
		execFileSync("git", ["merge", "--no-ff", orchBranch, "-m", "merge orch"], {
			cwd: projectRoot,
			stdio: "ignore",
		});

		openIntegrateGate({
			projectRoot,
			batchId,
			batchState: completedFixture(batchId, orchBranch),
			config: TEST_CONFIG,
		});

		const integrateLine = readSummaryStatusLine(projectRoot, batchId, "Integrate");
		assert.match(integrateLine, /orch merged to main/);
		assert.doesNotMatch(integrateLine, /integrate pending/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
