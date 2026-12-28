import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { spawnWorkerHandle } from "../../src/batch/worker-spawn.mjs";
import {
	agentSessionIsolationIssues,
	buildWorkerBackendDoctorCheck,
} from "../../src/config/worker-backend.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

/**
 * Snapshot env keys a test will touch and restore them afterwards, so the
 * shared engine `process.env` never leaks between tests (SP-1019).
 * @param {string[]} keys
 * @returns {() => void} restore function
 */
function snapshotEnv(keys) {
	/** @type {Record<string, string | undefined>} */
	const prior = {};
	for (const key of keys) prior[key] = process.env[key];
	return () => {
		for (const key of keys) {
			if (prior[key] === undefined) {
				delete process.env[key];
			} else {
				process.env[key] = prior[key];
			}
		}
	};
}

/**
 * @param {string} taskFolder
 */
function createStubAgentSessionDeps(taskFolder) {
	const donePath = path.join(taskFolder, ".DONE");
	let created = 0;
	return {
		get createCount() {
			return created;
		},
		deps: {
			// Provide sessionManager so the runner skips env-based stub detection
			// and never imports the pi-coding-agent peer.
			sessionManager: {},
			createAgentSession: async () => {
				created += 1;
				return {
					session: {
						abort: async () => {},
						dispose: () => {},
						subscribe: () => () => {},
						prompt: async () => {
							fs.writeFileSync(
								donePath,
								`stub ${new Date().toISOString()}\n`,
								"utf-8",
							);
						},
					},
				};
			},
		},
	};
}

test("agentSession spawn passes extraEnv and piTimeoutMs to the in-process runner and restores env on settle", async () => {
	const projectRoot = await initGitRepo("spine-agent-env-");
	const restoreEnv = snapshotEnv([
		"SPINE_TEST_MATRIX_ID",
		"SPINE_WORKER_PI_TIMEOUT_MS",
	]);
	// Precondition: no parent override. Spine itself sets SPINE_WORKER_PI_TIMEOUT_MS
	// in worker environments (this suite may run inside one), so delete it to
	// exercise the piTimeoutMs branch of the parity expression.
	delete process.env.SPINE_WORKER_PI_TIMEOUT_MS;
	try {
		const batchId = "20261227T120000";
		const taskFolder = path.join(projectRoot, "spine-tasks", "SP-1019");
		fs.mkdirSync(taskFolder, { recursive: true });
		fs.writeFileSync(path.join(taskFolder, "PROMPT.md"), "# Task\n", "utf-8");

		const stub = createStubAgentSessionDeps(taskFolder);
		const child = spawnWorkerHandle({
			worktreePath: projectRoot,
			taskFolder,
			useStub: false,
			timeoutMs: 12_345_678,
			piTimeoutMs: 4_567_890,
			projectRoot,
			batchId,
			taskId: "SP-1019",
			laneNumber: 1,
			config: { lanes: { workerBackend: "agentSession" } },
			workerBackendDeps: stub.deps,
			extraEnv: { SPINE_TEST_MATRIX_ID: "row-7" },
		});

		// Fields reach the runner synchronously (SP-1019): extras land on the
		// shared process env with matrix-row identity, and the pi-timeout budget
		// mirrors buildWorkerChildEnv's parent-override-wins expression.
		assert.equal(process.env.SPINE_TEST_MATRIX_ID, "row-7");
		assert.equal(process.env.SPINE_WORKER_PI_TIMEOUT_MS, "4567890");

		const result = await child.wait();
		assert.equal(result.exitCode, 0);
		assert.equal(stub.createCount, 1);

		// Env is restored once the worker settles — nothing leaks into later
		// tasks running in the same engine process.
		assert.ok(!("SPINE_TEST_MATRIX_ID" in process.env));
		assert.ok(!("SPINE_WORKER_PI_TIMEOUT_MS" in process.env));
	} finally {
		restoreEnv();
		await destroyGitRepo(projectRoot);
	}
});

test("parent SPINE_WORKER_PI_TIMEOUT_MS overrides piTimeoutMs like buildWorkerChildEnv", async () => {
	const projectRoot = await initGitRepo("spine-agent-env-parent-");
	const restoreEnv = snapshotEnv(["SPINE_WORKER_PI_TIMEOUT_MS"]);
	try {
		process.env.SPINE_WORKER_PI_TIMEOUT_MS = "999999";
		const taskFolder = path.join(projectRoot, "spine-tasks", "SP-1019");
		fs.mkdirSync(taskFolder, { recursive: true });
		fs.writeFileSync(path.join(taskFolder, "PROMPT.md"), "# Task\n", "utf-8");

		const stub = createStubAgentSessionDeps(taskFolder);
		const child = spawnWorkerHandle({
			worktreePath: projectRoot,
			taskFolder,
			useStub: false,
			timeoutMs: 12_345_678,
			piTimeoutMs: 8_888_888,
			projectRoot,
			batchId: "20261227T120100",
			taskId: "SP-1019",
			laneNumber: 1,
			config: { lanes: { workerBackend: "agentSession" } },
			workerBackendDeps: stub.deps,
		});

		assert.equal(process.env.SPINE_WORKER_PI_TIMEOUT_MS, "999999");

		const result = await child.wait();
		assert.equal(result.exitCode, 0);
		assert.equal(process.env.SPINE_WORKER_PI_TIMEOUT_MS, "999999");
	} finally {
		restoreEnv();
		await destroyGitRepo(projectRoot);
	}
});

test("SP-1008 guard still rejects multi-lane agentSession after the env pass-through", () => {
	const multiLaneConfig = {
		lanes: { workerBackend: "agentSession", maxParallel: 2 },
	};
	const issues = agentSessionIsolationIssues(multiLaneConfig);
	assert.ok(issues.length > 0);
	assert.ok(issues[0].includes("maxParallel=2"));

	const check = buildWorkerBackendDoctorCheck(multiLaneConfig);
	assert.equal(check.ok, false);
	assert.ok(check.detail.includes("maxParallel=2"));
});
