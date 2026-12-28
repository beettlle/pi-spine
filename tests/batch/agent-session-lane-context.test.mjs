/**
 * SP-1020 — Per-lane tool context for agentSession workers (#317).
 *
 * In-process agentSession lanes share one `process.env`. Worker tools
 * (`spine_report_progress`, `spine_review_step`, `spine_request_gate`) must
 * resolve lane identity from the per-lane AsyncLocalStorage context (and the
 * per-session `customTools` bound to it), never from shared env — otherwise
 * concurrent lanes mis-attribute progress, reviews, and gate requests.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
	createLaneContext,
	getLaneContext,
	laneContextValue,
	runWithLaneContext,
} from "../../src/batch/agent-session-lane-context.mjs";
import { startAgentSessionWorker } from "../../src/batch/agent-session-worker.mjs";
import { readJournalEvents } from "../../src/batch/journal.mjs";
import { writeWorkerDoneMarker } from "../../src/batch/worker-output.mjs";
import { runSpineReportProgress } from "../../bin/spine-report-progress.mjs";
import { runSpineReviewStep } from "../../bin/spine-review-step.mjs";
import {
	bindSpineWorkerToolsToLaneContext,
	spineReportProgressTool,
} from "../../extensions/spine/worker-tools.ts";
import { LIVE_JOURNAL_ENV_KEYS } from "../helpers/live-journal-env.mjs";

/** Env vars that could feed lane identity or the live-journal attach path. */
const IDENTITY_ENV_KEYS = [
	...LIVE_JOURNAL_ENV_KEYS,
	"SPINE_TASK_FOLDER",
	"SPINE_WORKTREE",
	"SPINE_TASK_ID",
	"SPINE_LANE_NUMBER",
	"SPINE_LANE_ID",
	"SPINE_LANE_CORRELATION_ID",
	"SPINE_PROJECT_ROOT",
	"SPINE_BATCH_ID",
	"SPINE_AGENT_SESSION_STUB",
	"SPINE_AGENT_SESSION_STUB_FAIL",
];

/**
 * @param {string[]} keys
 * @returns {() => void}
 */
function snapshotEnv(keys) {
	const prev = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
	return () => {
		for (const key of keys) {
			if (prev[key] === undefined) delete process.env[key];
			else process.env[key] = prev[key];
		}
	};
}

/**
 * Minimal task packet: PROMPT.md + STATUS.md (engine prompt build reads both).
 *
 * @param {string} root
 * @param {string} folderName
 * @param {number} [reviewLevel]
 * @returns {string}
 */
function writeTaskPacket(root, folderName, reviewLevel = 2) {
	const taskFolder = path.join(root, "spine-tasks", folderName);
	fs.mkdirSync(taskFolder, { recursive: true });
	fs.writeFileSync(
		path.join(taskFolder, "PROMPT.md"),
		`# Task: ${folderName}\n\n## Review Level: ${reviewLevel} (Plan and Code)\n\n## Steps\n\n### Step 1: Work\n\n- [ ] do the thing\n`,
		"utf-8",
	);
	fs.writeFileSync(path.join(taskFolder, "STATUS.md"), "# Status\n", "utf-8");
	return taskFolder;
}

/**
 * Barrier that releases all `n` waiters once all of them arrived — forces true
 * overlap between concurrent lane prompts so shared-env identity would cross-
 * attribute if the lane context were not doing its job.
 *
 * @param {number} n
 * @returns {() => Promise<void>}
 */
function makeBarrier(n) {
	let arrived = 0;
	/** @type {() => void} */
	let release = () => {};
	const gate = new Promise((resolve) => {
		release = resolve;
	});
	return async () => {
		arrived += 1;
		if (arrived >= n) release();
		await gate;
	};
}

/**
 * Stub session factory whose prompt calls the REAL shared spine runners with
 * no explicit identity — they must resolve lane identity from the engine's
 * lane context. Records runner results and the context seen per call.
 *
 * @param {object} [options]
 * @param {() => Promise<void>} [options.enter] Barrier hook awaited before the tool calls.
 * @param {{ reportProgress?: boolean, reviewStep?: boolean }} [options.tools]
 */
function makeToolCallingStubDeps({ enter, tools = { reportProgress: true } } = {}) {
	/** @type {Array<Record<string, unknown>>} */
	const calls = [];
	return {
		calls,
		deps: {
			createAgentSession: async () => ({
				session: {
					get isStreaming() {
						return true;
					},
					abort: async () => {},
					dispose: () => {},
					subscribe: () => () => {},
					prompt: async () => {
						if (enter) await enter();
						const context = getLaneContext();
						assert.ok(context, "stub prompt must run inside the lane context");
						if (tools.reportProgress) {
							const result = runSpineReportProgress({ args: ["--step", "2"] });
							calls.push({ tool: "spine_report_progress", context, result });
						}
						if (tools.reviewStep) {
							const result = await runSpineReviewStep({
								args: ["--step", "1", "--stub"],
							});
							calls.push({ tool: "spine_review_step", context, result });
						}
						// Mirror the built-in stub: .DONE in the lane's task folder.
						writeWorkerDoneMarker(path.join(context.taskFolder, ".DONE"), {
							taskId: context.taskId,
						});
					},
				},
			}),
		},
	};
}

test("lane context resolves inside runWithLaneContext and clears outside", () => {
	assert.equal(getLaneContext(), undefined);
	assert.equal(laneContextValue("SPINE_TASK_FOLDER"), undefined);
	assert.equal(laneContextValue("SPINE_NOT_MAPPED"), undefined);

	const context = createLaneContext({
		taskFolder: "/tmp/spine-tasks/SP-1",
		taskId: "SP-1",
		laneNumber: 3,
	});
	const inner = runWithLaneContext(context, () => {
		assert.equal(laneContextValue("SPINE_TASK_FOLDER"), "/tmp/spine-tasks/SP-1");
		assert.equal(laneContextValue("SPINE_LANE_NUMBER"), 3);
		assert.equal(laneContextValue("SPINE_TASK_ID"), "SP-1");
		assert.equal(laneContextValue("SPINE_WORKTREE"), undefined);
		return getLaneContext();
	});
	assert.equal(inner?.taskId, "SP-1");
	assert.equal(getLaneContext(), undefined);

	// Nesting: inner overrides, outer restores, nothing leaks after exit.
	const outer = createLaneContext({ taskId: "SP-OUTER" });
	const { innerTaskId, outerAfterNested } = runWithLaneContext(outer, () => {
		const nested = createLaneContext({ taskId: "SP-INNER" });
		const innerTaskId = runWithLaneContext(nested, () => getLaneContext()?.taskId);
		return { innerTaskId, outerAfterNested: getLaneContext()?.taskId };
	});
	assert.equal(innerTaskId, "SP-INNER");
	assert.equal(outerAfterNested, "SP-OUTER");
	assert.equal(getLaneContext(), undefined);
});

test("interleaved async chains keep their own lane context", async () => {
	const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
	const contextA = createLaneContext({ taskId: "SP-A" });
	const contextB = createLaneContext({ taskId: "SP-B" });

	const [a, b] = await Promise.all([
		runWithLaneContext(contextA, async () => {
			await sleep(20);
			return getLaneContext()?.taskId;
		}),
		runWithLaneContext(contextB, async () => {
			await sleep(5);
			return getLaneContext()?.taskId;
		}),
	]);
	assert.equal(a, "SP-A");
	assert.equal(b, "SP-B");
});

test("two concurrent stub lanes journal spine_report_progress to the correct lane", async () => {
	const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spine-lane-ctx-"));
	const restoreEnv = snapshotEnv(IDENTITY_ENV_KEYS);
	const batchId = "20261228T010000";
	try {
		for (const key of IDENTITY_ENV_KEYS) delete process.env[key];
		const taskFolderA = writeTaskPacket(projectRoot, "SP-3010-lane-a");
		const taskFolderB = writeTaskPacket(projectRoot, "SP-3011-lane-b");
		const enter = makeBarrier(2);
		const laneA = makeToolCallingStubDeps({ enter });
		const laneB = makeToolCallingStubDeps({ enter });

		const workerA = startAgentSessionWorker(
			{
				worktreePath: projectRoot,
				taskFolder: taskFolderA,
				journal: {
					projectRoot,
					batchId,
					taskId: "SP-3010",
					laneNumber: 1,
					correlationId: "corr-a",
				},
			},
			laneA.deps,
		);
		const workerB = startAgentSessionWorker(
			{
				worktreePath: projectRoot,
				taskFolder: taskFolderB,
				journal: {
					projectRoot,
					batchId,
					taskId: "SP-3011",
					laneNumber: 2,
					correlationId: "corr-b",
				},
			},
			laneB.deps,
		);

		const [resultA, resultB] = await Promise.all([workerA.wait(), workerB.wait()]);
		assert.equal(resultA.exitCode, 0);
		assert.equal(resultB.exitCode, 0);
		assert.ok(fs.existsSync(path.join(taskFolderA, ".DONE")), "lane A .DONE in its task folder");
		assert.ok(fs.existsSync(path.join(taskFolderB, ".DONE")), "lane B .DONE in its task folder");

		const progressEvents = readJournalEvents(projectRoot, batchId).filter(
			(event) => event.type === "task.step_completed",
		);
		assert.equal(progressEvents.length, 2, "exactly one journal event per lane");

		// Journal entries carry taskId/laneId/correlationId at entry level
		// (laneNumber surfaces as laneId "lane-N" via resolveLaneId).
		const eventA = progressEvents.find((event) => event.taskId === "SP-3010");
		const eventB = progressEvents.find((event) => event.taskId === "SP-3011");
		assert.ok(eventA, "lane A progress event present");
		assert.ok(eventB, "lane B progress event present");

		// Each event carries ONLY its own lane identity — no cross-attribution.
		assert.equal(eventA.laneId, "lane-1");
		assert.equal(eventA.correlationId, "corr-a");
		assert.equal(eventA.payload?.step, 2);
		assert.equal(eventB.laneId, "lane-2");
		assert.equal(eventB.correlationId, "corr-b");
		assert.equal(eventB.payload?.step, 2);
		assert.equal(
			progressEvents.some((event) => event.taskId === "SP-3010" && event.laneId !== "lane-1"),
			false,
		);
		assert.equal(
			progressEvents.some((event) => event.taskId === "SP-3011" && event.laneId !== "lane-2"),
			false,
		);

		// Both runners saw their OWN context despite overlapping prompts.
		assert.equal(laneA.calls[0]?.context?.taskId, "SP-3010");
		assert.equal(laneB.calls[0]?.context?.taskId, "SP-3011");
		assert.equal(laneA.calls[0]?.result?.exitCode, 0);
		assert.equal(laneB.calls[0]?.result?.exitCode, 0);

		// No lane identity leaked into the shared env.
		assert.equal(process.env.SPINE_TASK_FOLDER, undefined);
	} finally {
		restoreEnv();
		fs.rmSync(projectRoot, { recursive: true, force: true });
	}
});

test("spine_review_step resolves the task folder from the lane context in stub mode", async () => {
	const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spine-lane-review-"));
	const restoreEnv = snapshotEnv(IDENTITY_ENV_KEYS);
	const batchId = "20261228T010100";
	try {
		for (const key of IDENTITY_ENV_KEYS) delete process.env[key];
		process.env.SPINE_REVIEW_STUB = "1";
		const taskFolder = writeTaskPacket(projectRoot, "SP-3012-review");

		const stub = makeToolCallingStubDeps({
			tools: { reportProgress: false, reviewStep: true },
		});
		const worker = startAgentSessionWorker(
			{
				worktreePath: projectRoot,
				taskFolder,
				journal: {
					projectRoot,
					batchId,
					taskId: "SP-3012",
					laneNumber: 1,
				},
			},
			stub.deps,
		);
		const result = await worker.wait();
		assert.equal(result.exitCode, 0, `worker failed: ${result.output}`);

		const call = stub.calls[0];
		assert.equal(call?.tool, "spine_review_step");
		assert.equal(call?.context?.taskFolder, taskFolder);

		const parsed = JSON.parse(call?.result?.output ?? "{}");
		assert.equal(parsed.verdict, "APPROVE");
		assert.ok(
			parsed.artifactPath.startsWith(taskFolder),
			`artifact must live in the lane task folder: ${parsed.artifactPath}`,
		);
		assert.ok(fs.existsSync(parsed.artifactPath), "stub review artifact written");

		// The env fallback never fed identity: SPINE_TASK_FOLDER stayed unset.
		assert.equal(process.env.SPINE_TASK_FOLDER, undefined);
	} finally {
		restoreEnv();
		fs.rmSync(projectRoot, { recursive: true, force: true });
	}
});

test("built-in stub session resolves its task folder from the lane context, not env", async () => {
	const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spine-lane-builtin-"));
	const restoreEnv = snapshotEnv(IDENTITY_ENV_KEYS);
	const batchId = "20261228T010200";
	try {
		for (const key of IDENTITY_ENV_KEYS) delete process.env[key];
		process.env.SPINE_AGENT_SESSION_STUB = "1";
		// Distinct worktree vs task folder: the pre-SP-1020 fallback resolved the
		// stub task folder to worktreePath, so .DONE would land in the wrong
		// place and the engine would report "finished but .DONE was not created".
		const taskFolder = writeTaskPacket(projectRoot, "SP-3013-builtin");
		const worktreePath = fs.mkdtempSync(path.join(os.tmpdir(), "spine-lane-wt-"));
		try {
			const worker = startAgentSessionWorker({
				worktreePath,
				taskFolder,
				journal: { projectRoot, batchId, taskId: "SP-3013", laneNumber: 1 },
			});
			const result = await worker.wait();
			assert.equal(result.exitCode, 0, `worker failed: ${result.output}`);
			assert.ok(fs.existsSync(path.join(taskFolder, ".DONE")));
			assert.ok(!fs.existsSync(path.join(worktreePath, ".DONE")));
			assert.equal(process.env.SPINE_TASK_FOLDER, undefined);
		} finally {
			fs.rmSync(worktreePath, { recursive: true, force: true });
		}
	} finally {
		restoreEnv();
		fs.rmSync(projectRoot, { recursive: true, force: true });
	}
});

test("bindSpineWorkerToolsToLaneContext pins identity regardless of ambient context or env", async () => {
	const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spine-lane-bind-"));
	const restoreEnv = snapshotEnv(IDENTITY_ENV_KEYS);
	const batchId = "20261228T010300";
	try {
		for (const key of IDENTITY_ENV_KEYS) delete process.env[key];
		const taskFolderA = writeTaskPacket(projectRoot, "SP-3014-bind-a");

		// Env carries a DIFFERENT lane's identity — the bound context must win.
		process.env.SPINE_TASK_ID = "SP-9999";
		process.env.SPINE_LANE_NUMBER = "9";
		process.env.SPINE_PROJECT_ROOT = projectRoot;
		process.env.SPINE_BATCH_ID = batchId;

		const laneA = createLaneContext({
			taskFolder: taskFolderA,
			taskId: "SP-3014",
			laneNumber: 4,
			projectRoot,
			batchId,
		});
		const bound = bindSpineWorkerToolsToLaneContext(laneA);
		assert.deepEqual(
			bound.map((tool) => tool.name).sort(),
			["spine_report_progress", "spine_request_gate", "spine_review_step"].sort(),
		);

		// Ambient context points at ANOTHER lane — the registration binding wins.
		const ambient = createLaneContext({ taskId: "SP-AMBIENT", laneNumber: 7 });
		const reportTool = bound.find((tool) => tool.name === spineReportProgressTool.name);
		assert.ok(reportTool);
		const toolResult = await runWithLaneContext(ambient, () =>
			/** @type {any} */ (reportTool).execute("tc-1", { step: 2 }, undefined, undefined, undefined),
		);
		assert.equal(toolResult.isError, false);
		assert.equal(toolResult.details?.ok, true);

		const progressEvents = readJournalEvents(projectRoot, batchId).filter(
			(event) => event.type === "task.step_completed",
		);
		assert.equal(progressEvents.length, 1);
		assert.equal(progressEvents[0].taskId, "SP-3014");
		assert.equal(progressEvents[0].laneId, "lane-4");

		// Without a context, the shared definitions pass through unchanged.
		const unbound = bindSpineWorkerToolsToLaneContext();
		assert.equal(
			unbound.find((tool) => tool.name === spineReportProgressTool.name),
			spineReportProgressTool,
		);
	} finally {
		restoreEnv();
		fs.rmSync(projectRoot, { recursive: true, force: true });
	}
});
