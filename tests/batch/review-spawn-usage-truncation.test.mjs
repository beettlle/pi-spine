/**
 * SP-922 (#423) — reviewer usage survives bounded output and early artifacts.
 *
 * The fake reviewer emits complete NDJSON records whose human-output tail is
 * truncated, including a message_end larger than the entire capture budget.
 * A second regression emits usage only in response to the SIGTERM triggered by
 * artifact_ready, proving finish() waits for the close/stdout-drain boundary.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { buildReviewMetricRecord } from "../../src/batch/metrics.mjs";
import {
	ARTIFACT_READY_HONOR_REASON,
	spawnReviewerPi,
} from "../../src/batch/review-spawn.mjs";

const CAPTURE_BYTES = 4096;

/**
 * @param {string} root
 * @param {string} source JavaScript body for a fake Node.js pi executable.
 */
function writeFakePi(root, source) {
	const binDir = path.join(root, "bin");
	fs.mkdirSync(binDir, { recursive: true });
	fs.writeFileSync(path.join(binDir, "pi"), `#!/usr/bin/env node\n${source}\n`, {
		mode: 0o755,
	});
	return binDir;
}

/**
 * @param {string} root
 * @param {string} source
 * @param {() => Promise<void>} run
 * @param {Record<string, string>} [extraEnv]
 */
async function withFakePi(root, source, run, extraEnv = {}) {
	const binDir = writeFakePi(root, source);
	const keys = [
		"PATH",
		"SPINE_WORKER_RUNNER",
		"SPINE_TASK_FOLDER",
		"SPINE_REVIEW_TEST_NO_PI",
		"SPINE_IS_WORKER",
		"SPINE_REVIEW_STUB",
		"SPINE_WORKER_STUB",
		...Object.keys(extraEnv),
	];
	const previous = new Map(keys.map((key) => [key, process.env[key]]));
	process.env.PATH = `${binDir}${path.delimiter}${process.env.PATH ?? ""}`;
	for (const key of keys) {
		if (key !== "PATH") delete process.env[key];
	}
	for (const [key, value] of Object.entries(extraEnv)) process.env[key] = value;
	try {
		await run();
	} finally {
		for (const [key, value] of previous) {
			if (value === undefined) delete process.env[key];
			else process.env[key] = value;
		}
	}
}

/** @param {string} prefix */
async function makeSpawnFixture(prefix) {
	const root = await mkdtemp(path.join(os.tmpdir(), prefix));
	const taskFolder = path.join(root, "spine-tasks", "SP-922");
	fs.mkdirSync(taskFolder, { recursive: true });
	return { root, taskFolder };
}

/** @param {{ input: number, output: number, cost: number, text?: string }} event */
function messageEnd(event) {
	return JSON.stringify({
		type: "message_end",
		message: {
			role: "assistant",
			content: [{ type: "text", text: event.text ?? "review output" }],
			usage: {
				input: event.input,
				output: event.output,
				cost: { total: event.cost },
			},
		},
	});
}

/** @param {Parameters<typeof spawnReviewerPi>[0]} options */
function spawnReviewer(options) {
	return spawnReviewerPi({
		reviewPrompt: "# Review Request: SP-922",
		systemPrompt: "",
		timeoutMs: 10_000,
		...options,
	});
}

test("oversized NDJSON and a huge trailing message_end retain usage on the metric row", async () => {
	const { root, taskFolder } = await makeSpawnFixture("spine-922-truncated-usage-");
	try {
		const source = `
const lines = [
	${JSON.stringify(messageEnd({ input: 7, output: 3, cost: 0.125 }))},
	JSON.stringify({ type: "message_end", message: { role: "assistant", content: [{ type: "text", text: "p".repeat(${CAPTURE_BYTES * 2}) }] } }),
	${JSON.stringify(messageEnd({ input: 101, output: 53, cost: 0.375, text: "z".repeat(CAPTURE_BYTES * 2) }))},
];
process.stdout.write(lines.join("\\n") + "\\n");
`;
		await withFakePi(root, source, async () => {
			const result = await spawnReviewer({
				worktreePath: root,
				taskFolder,
				config: { lanes: { workerOutputMaxBytes: CAPTURE_BYTES } },
			});
			assert.equal(result.spawnFailed, false);
			assert.equal(result.exitCode, 0);
			assert.deepEqual(result.usage, { tokensIn: 108, tokensOut: 56, estimatedUsd: 0.5 });
			assert.ok(
				Buffer.byteLength(result.stdoutTail ?? "", "utf8") <= CAPTURE_BYTES,
				"human stdout must remain bounded",
			);

			const row = buildReviewMetricRecord({
				batchId: "20261207T000000",
				taskId: "SP-922",
				reviewType: "code",
				verdict: "APPROVE",
				attempt: 1,
				usage: result.usage,
			});
			assert.equal(row.tokensIn, 108);
			assert.equal(row.tokensOut, 56);
			assert.equal(row.estimatedUsd, 0.5);
		});
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("oversized NDJSON without usage still omits every usage key", async () => {
	const { root, taskFolder } = await makeSpawnFixture("spine-922-truncated-no-usage-");
	try {
		const source = `
process.stdout.write(JSON.stringify({ type: "session_started", id: "s1" }) + "\\n");
process.stdout.write(JSON.stringify({ type: "message_end", message: { role: "assistant", content: [{ type: "text", text: "x".repeat(${CAPTURE_BYTES * 2}) }] } }) + "\\n");
`;
		await withFakePi(root, source, async () => {
			const result = await spawnReviewer({
				worktreePath: root,
				taskFolder,
				config: { lanes: { workerOutputMaxBytes: CAPTURE_BYTES } },
			});
			assert.equal(result.spawnFailed, false);
			assert.equal(result.usage, undefined);
		});
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test("artifact_ready waits for SIGTERM-triggered trailing usage before finishing", async () => {
	const { root, taskFolder } = await makeSpawnFixture("spine-922-artifact-drain-");
	const artifactPath = path.join(taskFolder, ".reviews", "step-1-code.md");
	try {
		const artifact = [
			"## Code Review: Step 1",
			"",
			"### Verdict: APPROVE",
			"",
			"### Summary",
			"Artifact is ready before the trailing usage event.",
			"",
		].join("\n");
		const trailingUsage = messageEnd({ input: 41, output: 9, cost: 0.25 });
		const source = `
const fs = require("node:fs");
const path = require("node:path");
process.on("SIGTERM", () => {
	process.stdout.write(${JSON.stringify(`${trailingUsage}\n`)}, () => process.exit(0));
});
fs.mkdirSync(path.dirname(${JSON.stringify(artifactPath)}), { recursive: true });
fs.writeFileSync(${JSON.stringify(artifactPath)}, ${JSON.stringify(artifact)});
setInterval(() => {}, 1000);
`;
		await withFakePi(
			root,
			source,
			async () => {
				const result = await spawnReviewer({
					worktreePath: root,
					taskFolder,
					artifactPath,
					reviewType: "code",
				});
				assert.equal(result.spawnFailed, false);
				assert.equal(result.honored, true);
				assert.equal(result.honorReason, ARTIFACT_READY_HONOR_REASON);
				assert.equal(result.verdict, "APPROVE");
				assert.deepEqual(result.usage, { tokensIn: 41, tokensOut: 9, estimatedUsd: 0.25 });
			},
			{
				SPINE_REVIEW_ARTIFACT_POLL_MS: "20",
				SPINE_REVIEW_ARTIFACT_QUIESCENCE_MS: "20",
			},
		);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});
