import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { approveIntegrateGate, openIntegrateGate } from "../../src/batch/gate.mjs";
import { loadSpineConfig } from "../../bin/spine-config.mjs";
import { integrateOrchToBase } from "../../src/batch/integrate.mjs";
import { archiveBatchStatePath, completeBatch } from "../../src/batch/lifecycle.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";
test("complete closes the land loop right after integrate while the engine is still finalizing (#463, supersedes the #379 pending window)", async () => {
	const projectRoot = await initGitRepo("spine-complete-finalize-race-");
	const batchId = "20261122T234441";
	const orchBranch = `orch/spine-${batchId}`;

	try {
		// Real gate approve + integrate so the journal carries the production
		// finalize-window signals (gate.approved, integrate.completed).
		execFileSync("git", ["checkout", "-b", orchBranch], { cwd: projectRoot, stdio: "ignore" });
		fs.writeFileSync(path.join(projectRoot, "orch-work.txt"), "lane merge landed on orch", "utf-8");
		execFileSync("git", ["add", "orch-work.txt"], { cwd: projectRoot, stdio: "ignore" });
		execFileSync("git", ["commit", "-m", "orch work"], { cwd: projectRoot, stdio: "ignore" });
		execFileSync("git", ["checkout", "main"], { cwd: projectRoot, stdio: "ignore" });

		// #463 finalize window: the engine's PID-clear save (post-merge-limbo.mjs
		// finalizeBatchForIntegrate, #198) leaves phase running with no recorded
		// PID while the engine is still collecting extended gate evidence.
		const finalizeWindowState = {
			batchId,
			phase: "running",
			baseBranch: "main",
			orchBranch,
			startedAt: Date.now() - 60_000,
			failedTasks: 0,
			succeededTasks: 1,
			totalTasks: 1,
			mergeResults: [{ waveIndex: 0, status: "succeeded", mergeCommit: "cafef00d" }],
			tasks: [
				{
					taskId: "SP-886",
					status: "succeeded",
					taskFolder: path.join("spine-tasks", "SP-886-batch-complete-land-race"),
					doneFileFound: true,
				},
			],
		};
		fs.mkdirSync(path.join(projectRoot, ".spine"), { recursive: true });
		fs.writeFileSync(
			path.join(projectRoot, ".spine", "batch-state.json"),
			`${JSON.stringify(finalizeWindowState, null, 2)}\n`,
			"utf-8",
		);
		const config = loadSpineConfig(projectRoot).config;
		openIntegrateGate({ projectRoot, batchId, batchState: finalizeWindowState, config });
		approveIntegrateGate({ projectRoot, batchId });
		const integrate = integrateOrchToBase({ projectRoot, batchId });
		assert.equal(integrate.ok, true, integrate.error ?? "integrate failed");

		const eventsBefore = readJournalEvents(projectRoot, batchId).map((event) => event.type);
		assert.ok(eventsBefore.includes("gate.approved"), "setup: gate.approved must be journaled");
		assert.ok(eventsBefore.includes("integrate.completed"), "setup: integrate.completed must be journaled");

		// #463: the first complete no longer pends for the whole evidence window —
		// the land work is provably on base, so it closes the land loop and archives.
		const first = completeBatch({ projectRoot, batchId });
		assert.equal(first.ok, true, first.headline ?? first.error);
		assert.equal(first.diagnosis, "completed");
		assert.ok(fs.existsSync(archiveBatchStatePath(projectRoot, batchId)));
		assert.ok(!fs.existsSync(path.join(projectRoot, ".spine", "batch-state.json")));

		// The archive carries the stamped terminal snapshot.
		const archived = JSON.parse(fs.readFileSync(archiveBatchStatePath(projectRoot, batchId), "utf-8"));
		assert.equal(archived.phase, "completed");
		assert.equal(archived.endedAt != null, true, "archived snapshot must carry endedAt");

		const eventsAfter = readJournalEvents(projectRoot, batchId).map((event) => event.type);
		assert.ok(eventsAfter.includes("batch.completed"), "batch.completed must be journaled");
		assert.ok(eventsAfter.includes("batch.land_loop_finalized"), "land_loop_finalized must be journaled");
		assert.equal(
			eventsAfter.filter((type) => type === "batch.land_loop_finalized").length,
			1,
			"land_loop_finalized journaled exactly once",
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

import { readJournalEvents } from "../../src/batch/journal.mjs";
import { finalizeBatchForIntegrate } from "../../src/batch/post-merge-limbo.mjs";
import {
	createInitialBatchState,
	loadSpineBatchState,
	saveSpineBatchState,
} from "../../src/batch/state.mjs";

/**
 * Archive a batch the way `spine batch complete` does (#293 / SP-790): copy the
 * state into `.spine/runtime/<batchId>/archive/batch-state.json` and remove the
 * active `.spine/batch-state.json`.
 *
 * @param {string} projectRoot
 * @param {string} batchId
 * @param {Record<string, any>} state
 */
function archiveBatch(projectRoot, batchId, state) {
	const archiveDir = path.join(projectRoot, ".spine", "runtime", batchId, "archive");
	fs.mkdirSync(archiveDir, { recursive: true });
	fs.writeFileSync(
		path.join(archiveDir, "batch-state.json"),
		JSON.stringify(state, null, 2),
		"utf-8",
	);
	fs.rmSync(path.join(projectRoot, ".spine", "batch-state.json"));
}

test("late finalizeBatchForIntegrate after archive does not resurrect batch-state (#293)", async () => {
	const projectRoot = await initGitRepo("spine-late-finalize-");
	const batchId = "20260927T002714";
	const taskId = "SP-774";
	const orchBranch = `orch/spine-${batchId}`;

	try {
		const state = createInitialBatchState({
			batchId,
			baseBranch: "main",
			orchBranch,
			wavePlan: [[taskId]],
			tasks: [
				{
					taskId,
					laneNumber: 1,
					status: "succeeded",
					taskFolder: path.join("spine-tasks", `${taskId}-late`),
					doneFileFound: true,
				},
			],
			lanes: [
				{
					laneNumber: 1,
					laneId: "lane-1",
					worktreePath: projectRoot,
					branch: `task/spine-lane-1-${batchId}`,
					taskIds: [taskId],
				},
			],
		});
		state.phase = "running";
		state.mergeResults = [{ waveIndex: 0, status: "succeeded", mergeCommit: "cafebabe" }];
		saveSpineBatchState(projectRoot, state);

		// The operator runs gate approve → integrate → spine batch complete while
		// the engine is still collecting extended evidence inside
		// finalizeBatchForIntegrate. `batch complete` archives and removes the
		// active state; the engine's late finalize must not recreate it.
		archiveBatch(projectRoot, batchId, { ...state, phase: "completed" });
		assert.equal(loadSpineBatchState(projectRoot).raw, null);

		const result = finalizeBatchForIntegrate({
			projectRoot,
			state: loadSpineBatchState(projectRoot).raw ?? state,
			batchId,
			orchBranch,
			resumed: false,
		});

		assert.equal(result.ok, true, result.output ?? result.error);
		assert.equal(result.lateFinalizeSkipped, "archived");

		// Core #293 assertion: the active state file stays gone.
		assert.equal(loadSpineBatchState(projectRoot).raw, null, "late finalize recreated .spine/batch-state.json");

		const events = readJournalEvents(projectRoot, batchId);
		const skipped = events.filter((event) => event.type === "batch.late_finalize_skipped");
		assert.equal(skipped.length, 1, "batch.late_finalize_skipped should be journaled exactly once");
		assert.equal(skipped[0]?.payload?.reason, "archived");
		assert.equal(skipped[0]?.batchId, batchId);

		assert.equal(
			events.some((event) => event.type === "batch.land_loop_finalized"),
			false,
			"land_loop_finalized must not be journaled after archive",
		);

		// Defense in depth: the pre-gate save attempt is guard-rejected visibly.
		const rejected = events.filter((event) => event.type === "batch.state_write_rejected");
		assert.ok(
			rejected.some(
				(event) => event.payload?.reason === "archived_batch_resurrection",
			),
			"pre-gate save should be journaled as batch.state_write_rejected",
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("late finalize still persists when no archive raced the gate open (control)", async () => {
	const projectRoot = await initGitRepo("spine-late-finalize-control-");
	const batchId = "20260927T002715";
	const taskId = "SP-775";
	const orchBranch = `orch/spine-${batchId}`;

	try {
		const state = createInitialBatchState({
			batchId,
			baseBranch: "main",
			orchBranch,
			wavePlan: [[taskId]],
			tasks: [
				{
					taskId,
					laneNumber: 1,
					status: "succeeded",
					taskFolder: path.join("spine-tasks", `${taskId}-ctrl`),
					doneFileFound: true,
				},
			],
			lanes: [
				{
					laneNumber: 1,
					laneId: "lane-1",
					worktreePath: projectRoot,
					branch: `task/spine-lane-1-${batchId}`,
					taskIds: [taskId],
				},
			],
		});
		state.phase = "running";
		state.mergeResults = [{ waveIndex: 0, status: "succeeded", mergeCommit: "cafed00d" }];
		saveSpineBatchState(projectRoot, state);

		const result = finalizeBatchForIntegrate({
			projectRoot,
			state: loadSpineBatchState(projectRoot).raw ?? state,
			batchId,
			orchBranch,
			resumed: false,
		});

		assert.equal(result.ok, true, result.output ?? result.error);
		assert.equal(result.lateFinalizeSkipped, undefined);
		assert.equal(loadSpineBatchState(projectRoot).raw?.phase, "completed");

		const events = readJournalEvents(projectRoot, batchId);
		assert.ok(events.some((event) => event.type === "batch.land_loop_finalized"));
		assert.equal(
			events.some((event) => event.type === "batch.late_finalize_skipped"),
			false,
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
