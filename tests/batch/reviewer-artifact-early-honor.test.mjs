/**
 * SP-295 — early artifact honor delivery (batch 20260618T000943 / issue #5).
 * Hung reviewer pi + on-disk APPROVE completes in seconds, not full stall timeout.
 *
 * SP-978 / #466 — deterministic under coverage load: the APPROVE artifact is
 * written only after the journal carries `review.started` (appended fully
 * synchronously before `spawnReviewerPi` arms the artifact poll loop), and the
 * spawn timeout is bounded at 30 s so a regression fails fast instead of
 * burning the 300 s stall budget.
 */

import assert from "node:assert/strict";
import { chmodSync } from "node:fs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import test from "node:test";
import { readJournalEvents } from "../../src/batch/journal.mjs";
import {
	ARTIFACT_READY_HONOR_REASON,
	runStepReview,
} from "../../src/batch/review.mjs";
import { buildReviewArtifactPath } from "../../src/batch/review-shared.mjs";
import { DEFAULT_REVIEW_SPAWN_TIMEOUT_MS } from "../../src/batch/review-spawn.mjs";

/** Reviewer spawn budget for this test: a miss must fail fast, not burn 300 s (SP-978). */
const TEST_REVIEW_TIMEOUT_MS = 30_000;

/** Bound for waiting on the `review.started` journal signal before writing the artifact. */
const REVIEW_STARTED_SIGNAL_TIMEOUT_MS = 10_000;

/** node:test timeout: signal wait (10 s) + spawn budget (30 s) + teardown headroom. */
const TEST_TIMEOUT_MS = 45_000;

/** Poll cadence while waiting for the `review.started` journal signal. */
const SIGNAL_WAIT_POLL_MS = 5;

/**
 * Batch 20260618T000943 stall shape: SP-279 code review at step 2.
 *
 * @param {string} root
 */
function writeCodeReviewTask(root) {
	const taskFolder = path.join(root, "spine-tasks", "SP-279-stall");
	fs.mkdirSync(taskFolder, { recursive: true });
	fs.writeFileSync(
		path.join(taskFolder, "PROMPT.md"),
		`# Task: SP-279 — Stall fixture

**Size:** S

## Review Level: 2 (Plan and Code)

## Mission
Fixture for hung code review with on-disk APPROVE (batch 20260618T000943).

## File Scope
- \`src/fixture.txt\`

## Steps
### Step 2: Code review checkpoint
- [ ] done
`,
		"utf-8",
	);
	return taskFolder;
}

/**
 * @param {string} dir
 */
async function installHangingPiShim(dir) {
	const shimPath = path.join(dir, "pi");
	await writeFile(
		shimPath,
		"#!/usr/bin/env node\nsetInterval(() => {}, 1_000);\n",
		"utf-8",
	);
	chmodSync(shimPath, 0o755);
}

/**
 * @param {string} artifactPath
 */
function writeApproveArtifact(artifactPath) {
	fs.mkdirSync(path.dirname(artifactPath), { recursive: true });
	const body = [
		"## Code Review: Code review checkpoint",
		"",
		"### Verdict: APPROVE",
		"",
		"### Summary",
		"Fixture APPROVE from batch 20260618T000943 pattern.",
		"",
		"```json",
		JSON.stringify({ verdict: "APPROVE", feedback: "Fixture APPROVE." }, null, 2),
		"```",
		"",
	].join("\n");
	fs.writeFileSync(artifactPath, body, "utf-8");
}

/**
 * Wait until `eventType` is visible in the batch journal (SP-978 / #466).
 *
 * `journalReviewEvent("review.started", ...)` (src/batch/review-step-run.mjs) and
 * the artifact-poll arming inside `spawnReviewerPi` (src/batch/review-spawn.mjs)
 * run in the same synchronous block, and `appendJournalEvent` writes with
 * `appendJsonlLineSync`. Observing the event — only possible after this test has
 * yielded — therefore guarantees the poll loop is already armed, so the APPROVE
 * artifact can never race ahead of polling. Partial jsonl lines from an in-flight
 * append are skipped by `parseJournalLines`, so a mid-write read stays safe.
 *
 * @param {string} projectRoot
 * @param {string} batchId
 * @param {string} eventType
 * @param {number} timeoutMs
 */
async function waitForJournalEvent(projectRoot, batchId, eventType, timeoutMs) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		const events = readJournalEvents(projectRoot, batchId);
		if (events.some((event) => event.type === eventType)) return;
		await new Promise((resolve) => setTimeout(resolve, SIGNAL_WAIT_POLL_MS));
	}
	throw new Error(
		`journal event "${eventType}" not observed within ${timeoutMs}ms — runStepReview never reached the pre-spawn stage; the artifact write would not be deterministic against the poll loop`,
	);
}

test("DEFAULT_REVIEW_SPAWN_TIMEOUT_MS remains 90 minutes (backstop unchanged)", () => {
	assert.equal(DEFAULT_REVIEW_SPAWN_TIMEOUT_MS, 90 * 60 * 1000);
});

test(
	"runStepReview honors on-disk APPROVE while pi hangs — seconds not stall timeout",
	{ timeout: TEST_TIMEOUT_MS },
	async () => {
	const projectRoot = await mkdtemp(path.join(os.tmpdir(), "spine-artifact-honor-"));
	const batchId = "20260618T000943";
	const taskId = "SP-279";
	const shimDir = await mkdtemp(path.join(os.tmpdir(), "spine-pi-shim-honor-"));
	const taskFolder = writeCodeReviewTask(projectRoot);
	const stepNumber = 2;
	const artifactPath = buildReviewArtifactPath(taskFolder, stepNumber);

	const prevPath = process.env.PATH;
	const prevTimeout = process.env.SPINE_REVIEW_TIMEOUT_MS;
	const prevPoll = process.env.SPINE_REVIEW_ARTIFACT_POLL_MS;
	const prevQuiescence = process.env.SPINE_REVIEW_ARTIFACT_QUIESCENCE_MS;
	const prevWorkerRunner = process.env.SPINE_WORKER_RUNNER;

	await installHangingPiShim(shimDir);
	process.env.PATH = `${shimDir}${path.delimiter}${prevPath ?? ""}`;
	process.env.SPINE_REVIEW_TIMEOUT_MS = String(TEST_REVIEW_TIMEOUT_MS);
	process.env.SPINE_REVIEW_ARTIFACT_POLL_MS = "100";
	process.env.SPINE_REVIEW_ARTIFACT_QUIESCENCE_MS = "100";
	delete process.env.SPINE_WORKER_RUNNER;

	const startedAt = Date.now();

	try {
		const reviewPromise = runStepReview({
			taskFolder,
			worktreePath: projectRoot,
			stepNumber,
			reviewType: "code",
			journal: { projectRoot, batchId, taskId, laneNumber: 1 },
			stub: false,
		});

		// SP-978 / #466: write the APPROVE artifact only after the journal proves
		// the reviewer reached the pre-spawn stage — never on a fixed wall-clock timer.
		await waitForJournalEvent(
			projectRoot,
			batchId,
			"review.started",
			REVIEW_STARTED_SIGNAL_TIMEOUT_MS,
		);
		writeApproveArtifact(artifactPath);

		const result = await reviewPromise;
		const elapsedMs = Date.now() - startedAt;

		assert.equal(result.ok, true, `expected review ok, got: ${JSON.stringify(result)}`);
		assert.equal(result.verdict, "APPROVE");
		assert.equal(
			result.honored,
			true,
			"spawn ran to its timeout without honoring the on-disk APPROVE — early-honor poll missed the artifact",
		);
		assert.equal(result.honorReason, ARTIFACT_READY_HONOR_REASON);
		assert.equal(result.spawnFailed, false);
		assert.ok(elapsedMs < 10_000, `expected early honor in seconds, took ${elapsedMs}ms`);
		assert.ok(
			elapsedMs < Number(process.env.SPINE_REVIEW_TIMEOUT_MS),
			"should not wait for full review spawn timeout",
		);

		const events = readJournalEvents(projectRoot, batchId);
		const completed = events.find((event) => event.type === "review.completed");
		assert.ok(completed, "expected review.completed journal event");
		assert.equal(completed.payload?.honorReason, ARTIFACT_READY_HONOR_REASON);
		assert.equal(completed.payload?.verdict, "APPROVE");
		assert.ok(!events.some((event) => event.type === "review.failed"));
	} finally {
		process.env.PATH = prevPath;
		if (prevTimeout === undefined) delete process.env.SPINE_REVIEW_TIMEOUT_MS;
		else process.env.SPINE_REVIEW_TIMEOUT_MS = prevTimeout;
		if (prevPoll === undefined) delete process.env.SPINE_REVIEW_ARTIFACT_POLL_MS;
		else process.env.SPINE_REVIEW_ARTIFACT_POLL_MS = prevPoll;
		if (prevQuiescence === undefined) delete process.env.SPINE_REVIEW_ARTIFACT_QUIESCENCE_MS;
		else process.env.SPINE_REVIEW_ARTIFACT_QUIESCENCE_MS = prevQuiescence;
		if (prevWorkerRunner === undefined) delete process.env.SPINE_WORKER_RUNNER;
		else process.env.SPINE_WORKER_RUNNER = prevWorkerRunner;
		await rm(projectRoot, { recursive: true, force: true });
		await rm(shimDir, { recursive: true, force: true });
	}
});
