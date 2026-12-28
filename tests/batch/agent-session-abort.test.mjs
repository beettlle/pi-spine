import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { journalPath } from "../../src/batch/journal.mjs";
import { startAgentSessionWorker } from "../../src/batch/agent-session-worker.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

test("agent session abort failure journals lane.worker_abort_failed", async () => {
	const projectRoot = await initGitRepo("spine-agent-abort-");
	const batchId = "20260611T130000";
	// SP-1020: identity flows through the per-lane journal context — kill()
	// attributes via the lane context, not the shared process.env.
	const journal = { projectRoot, batchId, taskId: "SP-1", laneNumber: 1 };

	const taskFolder = path.join(projectRoot, "spine-tasks", "SP-1");
	fs.mkdirSync(taskFolder, { recursive: true });
	fs.writeFileSync(path.join(taskFolder, "PROMPT.md"), "# Task\n", "utf-8");

	let sessionReady;
	const sessionReadyPromise = new Promise((resolve) => {
		sessionReady = resolve;
	});

	const child = startAgentSessionWorker(
		{ worktreePath: projectRoot, taskFolder, projectRoot, journal },
		{
			createAgentSession: async () => {
				const session = {
					abort: async () => {
						throw new Error("abort failed");
					},
					dispose: () => {},
					prompt: async () => {
						await new Promise((resolve) => setTimeout(resolve, 500));
					},
				};
				sessionReady();
				return { session };
			},
		},
	);

	await sessionReadyPromise;
	await new Promise((resolve) => setTimeout(resolve, 50));
	child.kill("SIGTERM");
	await new Promise((resolve) => setTimeout(resolve, 25));
	await child.wait();

	const journalFile = journalPath(projectRoot, batchId);
	assert.ok(fs.existsSync(journalFile));
	const lines = fs.readFileSync(journalFile, "utf-8").trim().split("\n");
	const events = lines.map((line) => JSON.parse(line));
	const abortEvent = events.find((event) => event.type === "lane.worker_abort_failed");
	assert.ok(abortEvent);
	assert.equal(abortEvent.taskId, "SP-1");
	assert.equal(abortEvent.laneId, "lane-1");

	await destroyGitRepo(projectRoot);
});
