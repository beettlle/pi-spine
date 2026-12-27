import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { inspectHumanBaseSync, reconcileBatch } from "../../src/batch/reconcile.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

function writeSpineBatchState(projectRoot, fixture) {
	fs.mkdirSync(path.join(projectRoot, ".spine"), { recursive: true });
	fs.writeFileSync(
		path.join(projectRoot, ".spine", "batch-state.json"),
		JSON.stringify(fixture, null, 2),
		"utf-8",
	);
}

function completedBatchFixture(orchBranch, batchId = "20261224T120000") {
	return {
		batchId,
		phase: "completed",
		baseBranch: "main",
		orchBranch,
		startedAt: Date.now() - 60_000,
		endedAt: Date.now(),
		failedTasks: 0,
		mergeResults: [
			{
				waveIndex: 0,
				status: "succeeded",
				failedLane: null,
				failureReason: null,
				mergeCommit: "deadbeef",
			},
		],
		tasks: [
			{
				taskId: "TP-012",
				status: "succeeded",
				taskFolder: "TP-012-single-lane-worker",
				doneFileFound: true,
			},
		],
		segments: [{ segmentId: "TP-012::default", taskId: "TP-012", status: "succeeded" }],
	};
}

function revParse(projectRoot, ref) {
	return execFileSync("git", ["rev-parse", ref], { cwd: projectRoot, encoding: "utf-8" }).trim();
}

function commitFile(projectRoot, filePath, content, message) {
	fs.writeFileSync(path.join(projectRoot, filePath), content, "utf-8");
	execFileSync("git", ["add", filePath], { cwd: projectRoot, stdio: "ignore" });
	execFileSync("git", ["commit", "-m", message], { cwd: projectRoot, stdio: "ignore" });
}

// #462: the release flow fixes post-integrate regressions directly on main. When the
// orch land is already an ancestor of the operator's HEAD, a later human commit that
// overlaps an orch-touched path is a normal post-land fix — not human_base_diverged.
test("post-land human fix on an orch-touched path is not human_base_diverged", async () => {
	const projectRoot = await initGitRepo("spine-post-land-fix-");
	const orchBranch = "orch/spine-20261224T130000";
	const batchId = "20261224T130000";
	try {
		const snapshotHead = revParse(projectRoot, "main");

		execFileSync("git", ["checkout", "-b", orchBranch], { cwd: projectRoot, stdio: "ignore" });
		commitFile(projectRoot, "shared.txt", "orch version\n", "orch shared");
		execFileSync("git", ["checkout", "main"], { cwd: projectRoot, stdio: "ignore" });

		// Land: orch merges into main, then the release flow fixes a regression on main
		// touching the same path the land touched.
		execFileSync("git", ["merge", "--no-ff", orchBranch, "-m", "land orch shared"], {
			cwd: projectRoot,
			stdio: "ignore",
		});
		commitFile(projectRoot, "shared.txt", "post-land fix\n", "fix post-land regression");

		const fixture = completedBatchFixture(orchBranch, batchId);
		fixture.baseBranchHeadAtStart = snapshotHead;
		writeSpineBatchState(projectRoot, fixture);

		const inspection = inspectHumanBaseSync({
			projectRoot,
			baseBranch: "main",
			baseBranchHeadAtStart: snapshotHead,
			orchBranch,
			git: {
				inGitRepo: true,
				orchMergedToBase: true,
				orchBranchExists: true,
				mergedOrchBranch: orchBranch,
			},
			journalEvents: [],
		});
		assert.equal(inspection, null);

		const reconciliation = reconcileBatch({ projectRoot, verbose: true });
		assert.equal(reconciliation.diagnosis, "completed");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

// Regression guard: while the orch land is NOT yet in the operator's HEAD, an
// overlapping human commit remains genuine pre-integrate divergence.
test("pre-land overlap (orch not landed) still reports human_base_diverged", async () => {
	const projectRoot = await initGitRepo("spine-pre-land-overlap-");
	const orchBranch = "orch/spine-20261224T140000";
	const batchId = "20261224T140000";
	try {
		const snapshotHead = revParse(projectRoot, "main");

		execFileSync("git", ["checkout", "-b", orchBranch], { cwd: projectRoot, stdio: "ignore" });
		commitFile(projectRoot, "shared.txt", "orch version\n", "orch shared");
		execFileSync("git", ["checkout", "main"], { cwd: projectRoot, stdio: "ignore" });
		commitFile(projectRoot, "shared.txt", "human version\n", "human shared");

		const fixture = {
			...completedBatchFixture(orchBranch, batchId),
			phase: "running",
			endedAt: null,
		};
		fixture.baseBranchHeadAtStart = snapshotHead;
		writeSpineBatchState(projectRoot, fixture);

		const inspection = inspectHumanBaseSync({
			projectRoot,
			baseBranch: "main",
			baseBranchHeadAtStart: snapshotHead,
			orchBranch,
			git: { inGitRepo: true, orchMergedToBase: false, orchBranchExists: true },
			journalEvents: [],
		});
		assert.ok(inspection);
		assert.equal(inspection.diagnosis, "human_base_diverged");
		assert.ok(inspection.overlapPaths?.includes("shared.txt"));

		const reconciliation = reconcileBatch({ projectRoot, verbose: true });
		assert.equal(reconciliation.diagnosis, "human_base_diverged");
		assert.equal(reconciliation.suggestedCommand, "spine sync-base");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
