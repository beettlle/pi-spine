/**
 * SP-928 (#422) — worker pi JSON sessions stream without a whole-session
 * spawnSync maxBuffer while retaining usage and terminal exit semantics.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { formatWorkerPiRuntimeError } from "../../bin/spine-worker-runner.mjs";
import { minimalValidPromptMarkdown } from "../helpers/smoke-task-prompt.mjs";
import { withoutLiveJournalEnv } from "../helpers/live-journal-env.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const RUNNER_PATH = path.join(REPO_ROOT, "bin", "spine-worker-runner.mjs");

function writeSmokeTask(root, taskId = "SP-928") {
	const taskFolder = path.join(root, "spine-tasks", taskId);
	fs.mkdirSync(taskFolder, { recursive: true });
	fs.writeFileSync(
		path.join(taskFolder, "PROMPT.md"),
		`${minimalValidPromptMarkdown(taskId, { fileScope: "src/smoke.txt" })}\n\n## Review Level: 0\n`,
		"utf-8",
	);
	return taskFolder;
}

/** @param {string} root @param {string} source */
function writeFakePi(root, source) {
	const binDir = path.join(root, "bin");
	fs.mkdirSync(binDir, { recursive: true });
	fs.writeFileSync(
		path.join(binDir, "pi"),
		`#!/usr/bin/env node\nif (process.argv[2] === "--version") { console.log("pi 0.0.0-fake"); process.exit(0); }\n${source}\n`,
		{ mode: 0o755 },
	);
	return binDir;
}

function runRunner(root, taskFolder, extraEnv = {}) {
	return spawnSync(process.execPath, [RUNNER_PATH], {
		encoding: "utf-8",
		timeout: 30_000,
		env: {
			...withoutLiveJournalEnv(),
			PATH: `${path.join(root, "bin")}${path.delimiter}${process.env.PATH ?? ""}`,
			SPINE_TASK_FOLDER: taskFolder,
			SPINE_WORKTREE: root,
			SPINE_PROJECT_ROOT: root,
			...extraEnv,
		},
	});
}

test("session output larger than the former 64 MiB maxBuffer succeeds and retains usage", async () => {
	const root = await mkdtemp(path.join(os.tmpdir(), "spine-928-stream-"));
	try {
		const taskFolder = writeSmokeTask(root, "SP-928-large");
		const donePath = path.join(taskFolder, ".DONE");
		const usageEvent = JSON.stringify({
			type: "message_end",
			message: {
				role: "assistant",
				content: [{ type: "text", text: "large session complete" }],
				usage: { input: 12, output: 7, cost: { total: 0.25 } },
			},
		});
		writeFakePi(
			root,
			`
const fs = require("node:fs");
const largeEvent = JSON.stringify({ type: "session_started", padding: "x".repeat(1024 * 1024) }) + "\\n";
for (let index = 0; index < 66; index += 1) process.stdout.write(largeEvent);
process.stdout.write(${JSON.stringify(`${usageEvent}\n`)});
fs.writeFileSync(${JSON.stringify(donePath)}, "done\\n");
`,
		);

		const result = runRunner(root, taskFolder);
		assert.equal(result.status, 0, `expected streamed success: ${result.stderr}`);
		assert.doesNotMatch(result.stderr, /ENOBUFS|maxBuffer/);
		const usage = JSON.parse(fs.readFileSync(path.join(taskFolder, "worker-usage.json"), "utf-8"));
		assert.equal(usage.tokensIn, 12);
		assert.equal(usage.tokensOut, 7);
		assert.equal(usage.estimatedUsd, 0.25);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("non-zero pi exit and stderr diagnostics remain intact", async () => {
	const root = await mkdtemp(path.join(os.tmpdir(), "spine-928-exit-"));
	try {
		const taskFolder = writeSmokeTask(root, "SP-928-exit");
		fs.mkdirSync(path.join(root, ".spine"), { recursive: true });
		fs.writeFileSync(
			path.join(root, ".spine", "spine-config.json"),
			JSON.stringify({
				configVersion: 1,
				project: { name: "stream-test", description: "" },
				paths: { tasksRoot: "spine-tasks" },
				baseBranch: "main",
				testing: { build: "", test: "", testWithCoverage: "" },
				agents: {
					worker: { model: "inherit", thinking: "high" },
					reviewer: { model: "inherit", thinking: "medium" },
					supervisor: { model: "inherit", thinking: "off" },
				},
				lanes: { maxParallel: 1, queueExcess: true, workerBackend: "subprocess", workerOutputMaxBytes: 4096 },
				gates: { requireBeforeIntegrate: true },
			}),
		);
		writeFakePi(
			root,
			`process.stdout.write("x".repeat(32 * 1024) + "STREAM_STDOUT_MARKER", () => {
	process.stderr.write("y".repeat(32 * 1024) + "STREAM_STDERR_MARKER\\n", () => process.exit(7));
});`,
		);

		const result = runRunner(root, taskFolder);
		assert.equal(result.status, 7);
		assert.match(result.stdout, /STREAM_STDOUT_MARKER/);
		assert.match(result.stderr, /STREAM_STDERR_MARKER/);
		assert.ok(
			Buffer.byteLength(result.stdout, "utf-8") <= 4096,
			`stdout capture was ${Buffer.byteLength(result.stdout, "utf-8")} bytes`,
		);
		assert.ok(
			Buffer.byteLength(result.stderr, "utf-8") <= 4096,
			`stderr capture was ${Buffer.byteLength(result.stderr, "utf-8")} bytes`,
		);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("timeout still exits 124 and drains usage emitted on SIGTERM", async () => {
	const root = await mkdtemp(path.join(os.tmpdir(), "spine-928-timeout-"));
	try {
		const taskFolder = writeSmokeTask(root, "SP-928-timeout");
		const usageEvent = JSON.stringify({
			type: "message_end",
			message: {
				role: "assistant",
				content: [{ type: "text", text: "timeout usage" }],
				usage: { input: 5, output: 2, cost: { total: 0.5 } },
			},
		});
		writeFakePi(
			root,
			`
process.on("SIGTERM", () => {
	process.stdout.write(${JSON.stringify(`${usageEvent}\n`)}, () => process.exit(0));
});
setInterval(() => {}, 1000);
`,
		);

		const result = runRunner(root, taskFolder, { SPINE_WORKER_PI_TIMEOUT_MS: "1000" });
		assert.equal(result.status, 124);
		assert.match(result.stderr, /pi worker timed out/);
		const usage = JSON.parse(fs.readFileSync(path.join(taskFolder, "worker-usage.json"), "utf-8"));
		assert.equal(usage.tokensIn, 5);
		assert.equal(usage.tokensOut, 2);
		assert.equal(usage.estimatedUsd, 0.5);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});
test("stream and filesystem failures retain actionable diagnostics", () => {
	const enobufs = /** @type {NodeJS.ErrnoException} */ (new Error("buffer failure"));
	enobufs.code = "ENOBUFS";
	assert.match(formatWorkerPiRuntimeError(enobufs), /no whole-session maxBuffer/);
	assert.match(formatWorkerPiRuntimeError(enobufs), /Retry the task/);

	const diskFull = /** @type {NodeJS.ErrnoException} */ (new Error("disk full"));
	diskFull.code = "ENOSPC";
	assert.match(formatWorkerPiRuntimeError(diskFull), /Free disk space/);
	assert.match(formatWorkerPiRuntimeError(diskFull), /retry the task/);
});
