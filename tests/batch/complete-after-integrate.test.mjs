/**
 * SP-977 / #463 — `spine batch complete` works right after `spine integrate`.
 *
 * Detached-mode land loop: the engine clears its PID and saves BEFORE opening
 * the integrate gate (#198), then spends minutes collecting extended gate
 * evidence (full test suite) while the on-disk phase stays `running`. After the
 * host approves the gate and integrates (orch merged to base), the engine's
 * remaining finalize work is redundant — guarded post-archive by #293 — so
 * `batch complete` closes the land loop itself instead of pending for the whole
 * evidence window, and diagnosis names the activity instead of plain `running`.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { approveIntegrateGate, openIntegrateGate } from "../../src/batch/gate.mjs";
import { loadSpineConfig } from "../../bin/spine-config.mjs";
import { integrateOrchToBase } from "../../src/batch/integrate.mjs";
import { archiveBatchStatePath, completeBatch, dismissBatch } from "../../src/batch/lifecycle.mjs";
import { reloadStateForTerminalWrite } from "../../src/batch/lifecycle-archive.mjs";
import { readJournalEvents } from "../../src/batch/journal.mjs";
import { finalizeBatchForIntegrate } from "../../src/batch/post-merge-limbo.mjs";
import { reconcileBatch } from "../../src/batch/reconcile.mjs";
import { buildDiagnosisOutput, isPostIntegrateEvidenceTail } from "../../src/batch/diagnosis.mjs";
import { loadSpineBatchState, recordBatchEnginePid } from "../../src/batch/state.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

const DEAD_PID = 4_000_000;
const LIVE_PID = process.pid;

/**
 * Land a real gate approve + host integrate for `state` so the journal carries
 * the production signals (gate.opened, gate.approved, integrate.completed) and
 * orch is genuinely an ancestor of base.
 */
function landGateAndIntegrate(projectRoot, state) {
	const config = loadSpineConfig(projectRoot).config;
	openIntegrateGate({ projectRoot, batchId: state.batchId, batchState: state, config });
	approveIntegrateGate({ projectRoot, batchId: state.batchId });
	const integrate = integrateOrchToBase({ projectRoot, batchId: state.batchId });
	assert.equal(integrate.ok, true, integrate.error ?? "integrate failed");
}

function writeActiveBatchState(projectRoot, state) {
	fs.mkdirSync(path.join(projectRoot, ".spine"), { recursive: true });
	fs.writeFileSync(
		path.join(projectRoot, ".spine", "batch-state.json"),
		`${JSON.stringify(state, null, 2)}\n`,
		"utf-8",
	);
}

/**
 * Engine-finalize-window fixture (#463): all tasks succeeded, phase still
 * `running`, engine PID cleared (#198) while gate evidence collection runs.
 */
function engineFinalizeWindowFixture(batchId, orchBranch, taskStatus = "succeeded") {
	return {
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
				taskId: "SP-968",
				status: taskStatus,
				taskFolder: path.join("spine-tasks", "SP-968-complete-after-integrate"),
				doneFileFound: true,
			},
		],
	};
}

function commitOrchWork(projectRoot, orchBranch) {
	execFileSync("git", ["checkout", "-b", orchBranch], { cwd: projectRoot, stdio: "ignore" });
	fs.writeFileSync(path.join(projectRoot, "orch-work.txt"), "lane merge landed on orch", "utf-8");
	execFileSync("git", ["add", "orch-work.txt"], { cwd: projectRoot, stdio: "ignore" });
	execFileSync("git", ["commit", "-m", "orch work"], { cwd: projectRoot, stdio: "ignore" });
	execFileSync("git", ["checkout", "main"], { cwd: projectRoot, stdio: "ignore" });
}

test("integrate → batch complete succeeds without an intervening wait while the engine is mid-finalize (#463)", async () => {
	const projectRoot = await initGitRepo("spine-977-complete-after-integrate-");
	const batchId = "20261220T194843";
	const orchBranch = `orch/spine-${batchId}`;
	try {
		commitOrchWork(projectRoot, orchBranch);
		const state = engineFinalizeWindowFixture(batchId, orchBranch);
		writeActiveBatchState(projectRoot, state);
		landGateAndIntegrate(projectRoot, state);

		const events = readJournalEvents(projectRoot, batchId).map((event) => event.type);
		assert.ok(events.includes("gate.opened"), "setup: gate.opened must be journaled");
		assert.ok(events.includes("gate.approved"), "setup: gate.approved must be journaled");
		assert.ok(events.includes("integrate.completed"), "setup: integrate.completed must be journaled");

		const result = completeBatch({ projectRoot, batchId });
		assert.equal(result.ok, true, result.headline ?? result.error);
		assert.equal(result.diagnosis, "completed");
		assert.ok(fs.existsSync(archiveBatchStatePath(projectRoot, batchId)));
		assert.ok(!fs.existsSync(path.join(projectRoot, ".spine", "batch-state.json")));

		// The archive carries the stamped terminal snapshot, not the stale running phase.
		const archived = JSON.parse(fs.readFileSync(archiveBatchStatePath(projectRoot, batchId), "utf-8"));
		assert.equal(archived.phase, "completed");
		assert.ok(archived.endedAt != null, "archived snapshot must carry endedAt");

		// Land loop closed exactly once, on the host's behalf.
		const finalizeEvents = readJournalEvents(projectRoot, batchId).filter(
			(event) => event.type === "batch.land_loop_finalized",
		);
		assert.equal(finalizeEvents.length, 1);
		assert.equal(finalizeEvents[0]?.payload?.source, "host_batch_complete");
		assert.ok(
			readJournalEvents(projectRoot, batchId).some((event) => event.type === "batch.completed"),
			"batch.completed must be journaled",
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("the engine's late finalize after that archive stays guard-rejected (#293 protects the #463 path)", async () => {
	const projectRoot = await initGitRepo("spine-977-late-finalize-guard-");
	const batchId = "20261220T194844";
	const orchBranch = `orch/spine-${batchId}`;
	try {
		commitOrchWork(projectRoot, orchBranch);
		const state = engineFinalizeWindowFixture(batchId, orchBranch);
		writeActiveBatchState(projectRoot, state);
		landGateAndIntegrate(projectRoot, state);

		const result = completeBatch({ projectRoot, batchId });
		assert.equal(result.ok, true, result.headline ?? result.error);
		assert.equal(loadSpineBatchState(projectRoot).raw, null, "active state must be gone");

		// The engine finishes evidence collection and resumes its finalize —
		// it must not resurrect the archived batch.
		const late = finalizeBatchForIntegrate({
			projectRoot,
			state: loadSpineBatchState(projectRoot).raw ?? state,
			batchId,
			orchBranch,
			resumed: false,
		});
		assert.equal(late.ok, true, late.output ?? late.error);
		assert.equal(late.lateFinalizeSkipped, "archived");
		assert.equal(loadSpineBatchState(projectRoot).raw, null, "late finalize recreated batch-state.json");

		const rejected = readJournalEvents(projectRoot, batchId).filter(
			(event) => event.type === "batch.state_write_rejected",
		);
		assert.ok(
			rejected.some((event) => event.payload?.reason === "archived_batch_resurrection"),
			"pre-gate save must be journaled as archived_batch_resurrection",
		);
		assert.equal(
			readJournalEvents(projectRoot, batchId).filter((event) => event.type === "batch.late_finalize_skipped")
				.length,
			1,
			"late_finalize_skipped journaled exactly once",
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("diagnosis names the gate-evidence activity with a bounded wait instead of plain running (#463)", async () => {
	const projectRoot = await initGitRepo("spine-977-diagnosis-");
	const batchId = "20261220T194845";
	const orchBranch = `orch/spine-${batchId}`;
	try {
		commitOrchWork(projectRoot, orchBranch);
		const state = engineFinalizeWindowFixture(batchId, orchBranch);
		writeActiveBatchState(projectRoot, state);
		landGateAndIntegrate(projectRoot, state);

		const reconciliation = reconcileBatch({
			projectRoot,
			batchStatePath: path.join(projectRoot, ".spine", "batch-state.json"),
			batchState: state,
		});
		assert.equal(reconciliation.diagnosis, "running");
		assert.match(
			reconciliation.headline ?? "",
			/collecting gate evidence \(full test suite\) after integrate/,
			"headline must name the engine's activity",
		);
		assert.equal(reconciliation.suggestedCommand, "spine wait --until completed --timeout 5m");
		assert.ok(
			(reconciliation.alternatives ?? []).includes("spine batch complete"),
			"batch complete must stay an alternative",
		);

		// The evidence-tail predicate gates the new branch (unit-level pins).
		const baseCtx = {
			integrateCompleted: true,
			allTasksTerminalSuccess: true,
			hasRunningTasks: false,
			phase: "running",
		};
		assert.equal(isPostIntegrateEvidenceTail(baseCtx), true);
		assert.equal(isPostIntegrateEvidenceTail({ ...baseCtx, phase: "merging" }), true);
		assert.equal(isPostIntegrateEvidenceTail({ ...baseCtx, integrateCompleted: false }), false);
		assert.equal(isPostIntegrateEvidenceTail({ ...baseCtx, allTasksTerminalSuccess: false }), false);
		assert.equal(isPostIntegrateEvidenceTail({ ...baseCtx, hasRunningTasks: true }), false);
		assert.equal(isPostIntegrateEvidenceTail({ ...baseCtx, phase: "planning" }), false);
		const output = buildDiagnosisOutput("running", baseCtx);
		assert.match(output.headline, /collecting gate evidence/);
		assert.equal(output.suggestedCommand, "spine wait --until completed --timeout 5m");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("#371/#379 protections hold: recorded live/dead PIDs and missing land proof still refuse", async () => {
	const projectRoot = await initGitRepo("spine-977-refusal-preservation-");
	const batchId = "20261220T194846";
	const orchBranch = `orch/spine-${batchId}`;
	try {
		commitOrchWork(projectRoot, orchBranch);
		const state = engineFinalizeWindowFixture(batchId, orchBranch);
		writeActiveBatchState(projectRoot, state);
		landGateAndIntegrate(projectRoot, state);
		const statePath = path.join(projectRoot, ".spine", "batch-state.json");
		const reload = (raw, deps = {}) =>
			reloadStateForTerminalWrite({
				projectRoot,
				batchStatePath: statePath,
				batchId,
				action: "complete",
				requireTerminalPhase: true,
				allowIntegrateLandedFinalize: true,
				deps,
			});

		// Recorded live engine + full land signals → #371 pending refusal wins.
		writeActiveBatchState(projectRoot, recordPidInState(state, LIVE_PID));
		const live = reload(JSON.parse(fs.readFileSync(statePath, "utf-8")), { isEngineAlive: () => true });
		assert.equal(live.refusal?.pending, true);
		assert.equal(live.refusal?.error, "engine_finishing_land_loop");

		// Recorded dead engine + full land signals → generic hard refusal.
		writeActiveBatchState(projectRoot, recordPidInState(state, DEAD_PID));
		const dead = reload(JSON.parse(fs.readFileSync(statePath, "utf-8")));
		assert.equal(dead.refusal?.pending, undefined);
		assert.equal(dead.refusal?.error, "batch_state_changed_during_terminal_write");

		// PID-less but a task is still running → the #463 path must not fire; the
		// state falls back to the #379 pending wait (approval signals are already
		// journaled) — never archive over possibly-live work.
		writeActiveBatchState(projectRoot, engineFinalizeWindowFixture(batchId, orchBranch, "running"));
		const busy = reload(JSON.parse(fs.readFileSync(statePath, "utf-8")));
		assert.equal(busy.refusal?.pending, true);
		assert.equal(busy.refusal?.error, "engine_finishing_land_loop");
		assert.ok(fs.existsSync(statePath), "running-task state must not be archived");

		// PID-less, full signals, but the merge is NOT on base per git (injected
		// probe false — stale integrate.completed) → same fail-closed fallback.
		writeActiveBatchState(projectRoot, state);
		const notAncestor = reload(JSON.parse(fs.readFileSync(statePath, "utf-8")), {
			isOrchAncestorOfBase: () => false,
		});
		assert.equal(notAncestor.refusal?.pending, true);
		assert.equal(notAncestor.refusal?.error, "engine_finishing_land_loop");
		assert.ok(fs.existsSync(statePath), "stale-ancestry state must not be archived");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("gate.approved without integrate.completed still pends for the engine (#379 preserved under the #463 opt-in)", async () => {
	const projectRoot = await initGitRepo("spine-977-approve-only-");
	const batchId = "20261220T194847";
	const orchBranch = `orch/spine-${batchId}`;
	try {
		commitOrchWork(projectRoot, orchBranch);
		const state = engineFinalizeWindowFixture(batchId, orchBranch);
		writeActiveBatchState(projectRoot, state);
		// Open + approve the gate but never integrate: journal lacks
		// integrate.completed, so the land work is NOT proven done.
		const config = loadSpineConfig(projectRoot).config;
		openIntegrateGate({ projectRoot, batchId, batchState: state, config });
		approveIntegrateGate({ projectRoot, batchId });

		const { refusal } = reloadStateForTerminalWrite({
			projectRoot,
			batchStatePath: path.join(projectRoot, ".spine", "batch-state.json"),
			batchId,
			action: "complete",
			requireTerminalPhase: true,
			allowIntegrateLandedFinalize: true,
		});
		assert.equal(refusal?.pending, true);
		assert.equal(refusal?.error, "engine_finishing_land_loop");
		assert.ok(fs.existsSync(path.join(projectRoot, ".spine", "batch-state.json")));
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("dismiss does not take the land-complete shortcut — it still pends for the engine (#463 scope pin)", async () => {
	const projectRoot = await initGitRepo("spine-977-dismiss-scope-");
	const batchId = "20261220T194848";
	const orchBranch = `orch/spine-${batchId}`;
	try {
		commitOrchWork(projectRoot, orchBranch);
		const state = engineFinalizeWindowFixture(batchId, orchBranch);
		writeActiveBatchState(projectRoot, state);
		landGateAndIntegrate(projectRoot, state);

		// Dismiss never opted into the #463 land-complete shortcut — it refuses
		// (pre-lock diagnosis gate) and must not archive the land-complete batch.
		const result = dismissBatch({ projectRoot, batchId });
		assert.equal(result.ok, false);
		assert.ok(fs.existsSync(path.join(projectRoot, ".spine", "batch-state.json")));
		assert.ok(!fs.existsSync(archiveBatchStatePath(projectRoot, batchId)));
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

/**
 * @param {object} state
 * @param {number} pid
 */
function recordPidInState(state, pid) {
	const copy = structuredClone(state);
	recordBatchEnginePid(copy, pid);
	return copy;
}
