/**
 * Reconcile git probes surface CheckResult `unknown` for fatal failures (#361 / SP-952).
 *
 * A probe that could not run (timeout, missing git binary, signal) is neither a
 * pass nor a confident no: reconcile helpers keep their conservative booleans /
 * lists for control flow, but must surface CheckResult `unknown` with the probe
 * error on `probeUnknownChecks`, keep the #310 `gitInspectionError` (diagnosis
 * fail-closes to `git_unavailable`), and journal `check.unknown`
 * `{ check, site, error }` when batch context exists. A definitive git "no"
 * (exit 1/128) stays a real negative — never `unknown`.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { deriveDiagnosis, inspectGitState, listGitChangedPaths } from "../../src/batch/reconcile.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

const BATCH_ID = "20260531T165700";

function journalPathFor(projectRoot, batchId) {
	return path.join(projectRoot, ".spine", "runtime", batchId, "journal", "events.jsonl");
}

function readJournalEvents(projectRoot, batchId) {
	const filePath = journalPathFor(projectRoot, batchId);
	if (!fs.existsSync(filePath)) return [];
	return fs
		.readFileSync(filePath, "utf-8")
		.split("\n")
		.filter((line) => line.trim() !== "")
		.map((line) => JSON.parse(line));
}

/** A `git` on PATH that never answers — execFileSync hits the 5s probe timeout (ETIMEDOUT). */
function makeSlowGitShim(shimDir) {
	fs.writeFileSync(path.join(shimDir, "git"), "#!/bin/sh\nsleep 30\n", { mode: 0o755 });
	return shimDir;
}

function withGitShimOnPath(shimDir) {
	const previous = process.env.PATH ?? "";
	process.env.PATH = `${shimDir}${path.delimiter}${previous}`;
	return () => {
		process.env.PATH = previous;
	};
}

/** Fully replaces PATH — makes the git binary unresolvable (spawnSync ENOENT). */
function withGitBinaryHidden(emptyDir) {
	const previous = process.env.PATH ?? "";
	process.env.PATH = emptyDir;
	return () => {
		process.env.PATH = previous;
	};
}

test("fatal probe timeout surfaces CheckResult unknown — not a confident false — and journals check.unknown (#361)", async () => {
	const projectRoot = await initGitRepo("spine-checkresult-reconcile-");
	const restorePath = withGitShimOnPath(makeSlowGitShim(fs.mkdtempSync(path.join(os.tmpdir(), "git-shim-slow-"))));
	try {
		const git = inspectGitState({ projectRoot, batchId: BATCH_ID, baseBranch: "main", orchBranch: null });

		// Conservative control-flow value kept (#310), but the outcome is no longer
		// a silent definitive-no: a CheckResult unknown carries the probe error.
		assert.equal(git.inGitRepo, false);
		assert.equal(git.probeUnknownChecks.length, 1, JSON.stringify(git.probeUnknownChecks));
		const check = git.probeUnknownChecks[0];
		assert.equal(check.status, "unknown");
		assert.match(String(check.error), /ETIMEDOUT/i);
		assert.equal(check.detail?.site, "inside_work_tree");
		assert.match(String(git.gitInspectionError), /inside_work_tree:/);
		assert.match(String(git.gitInspectionError), /ETIMEDOUT/i);

		// The unknown is journaled when batch context (projectRoot + batchId) exists.
		const unknownEvents = readJournalEvents(projectRoot, BATCH_ID).filter(
			(event) => event.type === "check.unknown",
		);
		assert.equal(unknownEvents.length, 1, `expected one check.unknown event, got: ${JSON.stringify(readJournalEvents(projectRoot, BATCH_ID).map((event) => event.type))}`);
		assert.equal(unknownEvents[0].payload.check, "reconcile.git_probe");
		assert.equal(unknownEvents[0].payload.site, "inside_work_tree");
		assert.match(String(unknownEvents[0].payload.error), /ETIMEDOUT/i);
	} finally {
		restorePath();
		await destroyGitRepo(projectRoot);
	}
});

test("missing git binary surfaces unknown — the check could not run, so it is not a real negative (#361)", async () => {
	const projectRoot = await initGitRepo("spine-checkresult-reconcile-");
	const restorePath = withGitBinaryHidden(fs.mkdtempSync(path.join(os.tmpdir(), "git-shim-empty-")));
	try {
		const git = inspectGitState({ projectRoot, batchId: BATCH_ID, baseBranch: "main", orchBranch: null });

		assert.equal(git.inGitRepo, false);
		assert.equal(git.probeUnknownChecks.length, 1);
		assert.equal(git.probeUnknownChecks[0].status, "unknown");
		assert.match(String(git.probeUnknownChecks[0].error), /ENOENT/i);
		assert.equal(git.probeUnknownChecks[0].detail?.site, "inside_work_tree");
		assert.match(String(git.gitInspectionError), /ENOENT/i);
	} finally {
		restorePath();
		await destroyGitRepo(projectRoot);
	}
});

test("definitive git no (exit 1/128) is not unknown — missing orch ref stays a real negative (#361)", async () => {
	const projectRoot = await initGitRepo("spine-checkresult-reconcile-");
	try {
		const git = inspectGitState({ projectRoot, batchId: BATCH_ID, baseBranch: "main", orchBranch: null });

		// Healthy repo, no orch branch anywhere: ref_exists(orch/spine-…) answers
		// exit 1 — a definitive no. Nothing is unknown and nothing is recorded.
		assert.deepEqual(git.probeUnknownChecks, []);
		assert.equal(git.gitInspectionError, null);
		// …and the confident negative classification is preserved.
		assert.equal(git.orchBranchExists, false);
		assert.equal(git.orchMergedToBase, false);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("listGitChangedPaths: fatal probe is [] plus unknown CheckResult; healthy empty diff is [] with no unknown (#361)", async () => {
	const projectRoot = await initGitRepo("spine-checkresult-reconcile-");
	const emptyPathDir = fs.mkdtempSync(path.join(os.tmpdir(), "git-shim-empty-"));
	try {
		// Fatal (git binary missing): the conservative [] is kept for callers, but
		// the sink must surface a CheckResult unknown — not a silent empty list.
		const restorePath = withGitBinaryHidden(emptyPathDir);
		const fatalSink = /** @type {Record<string, any>} */ ({ gitInspectionError: null });
		try {
			const paths = listGitChangedPaths(projectRoot, "main", "HEAD", fatalSink);
			assert.deepEqual(paths, []);
			assert.equal(fatalSink.probeUnknownChecks.length, 1);
			assert.equal(fatalSink.probeUnknownChecks[0].status, "unknown");
			assert.match(String(fatalSink.probeUnknownChecks[0].error), /ENOENT/i);
			assert.equal(fatalSink.probeUnknownChecks[0].detail?.site, "changed_paths(main..HEAD)");
			assert.match(String(fatalSink.gitInspectionError), /changed_paths\(main\.\.HEAD\):/);
		} finally {
			restorePath();
		}

		// Healthy empty diff (HEAD is main): a [] answer is real — no unknown.
		const healthySink = /** @type {Record<string, any>} */ ({ gitInspectionError: null });
		const healthyPaths = listGitChangedPaths(projectRoot, "main", "HEAD", healthySink);
		assert.deepEqual(healthyPaths, []);
		assert.deepEqual(healthySink.probeUnknownChecks ?? [], []);
		assert.equal(healthySink.gitInspectionError, null);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("diagnosis fail-closes on unknown probes: git_unavailable wins over a confident needs_integrate (#310, #361)", () => {
	const probeUnknownChecks = [
		{ status: "unknown", error: "spawnSync git ENOENT", detail: { site: "ref_exists(orch/spine-x)" } },
	];
	const result = deriveDiagnosis({
		phase: "completed",
		endedAt: 1731490000000,
		failedTasks: 0,
		allTasksTerminalSuccess: true,
		hasRunningTasks: false,
		hasPendingTasks: false,
		hasFailedTasks: false,
		hasSegmentDrift: false,
		failedTaskId: null,
		mergeResultsEmpty: true,
		// Completed + unmerged orch branch would read needs_integrate on healthy
		// signals; a fatal probe must keep the diagnosis fail-closed instead.
		git: {
			orchBranchExists: true,
			orchMergedToBase: false,
			gitInspectionError: "ref_exists(orch/spine-x): spawnSync git ENOENT",
			probeUnknownChecks,
		},
		orphanRunning: null,
		raw: { tasks: [] },
	});

	assert.equal(result.diagnosis, "git_unavailable");
	assert.notEqual(result.diagnosis, "needs_integrate");
});

test("diagnosis fail-closes on unknown probes: git_unavailable wins over limbo_stale (#310, #361)", () => {
	const result = deriveDiagnosis({
		phase: "stopped",
		endedAt: null,
		failedTasks: 0,
		allTasksTerminalSuccess: true,
		hasRunningTasks: false,
		hasPendingTasks: false,
		hasFailedTasks: false,
		hasSegmentDrift: false,
		failedTaskId: null,
		mergeResultsEmpty: true,
		git: {
			orchBranchExists: false,
			orchMergedToBase: false,
			gitInspectionError: "inside_work_tree: spawnSync git ENOENT",
			probeUnknownChecks: [
				{ status: "unknown", error: "spawnSync git ENOENT", detail: { site: "inside_work_tree" } },
			],
		},
		orphanRunning: null,
		raw: { tasks: [] },
	});

	assert.equal(result.diagnosis, "git_unavailable");
	assert.notEqual(result.diagnosis, "limbo_stale");
});

test("healthy inspection with batch context journals no check.unknown events (#361)", async () => {
	const projectRoot = await initGitRepo("spine-checkresult-reconcile-");
	try {
		const git = inspectGitState({ projectRoot, batchId: BATCH_ID, baseBranch: "main", orchBranch: null });

		assert.deepEqual(git.probeUnknownChecks, []);
		const unknownEvents = readJournalEvents(projectRoot, BATCH_ID).filter(
			(event) => event.type === "check.unknown",
		);
		assert.equal(
			unknownEvents.length,
			0,
			"healthy probes must not journal check.unknown",
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
