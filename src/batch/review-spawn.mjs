// @ts-nocheck
/**
 * Reviewer pi spawn assembly and child process (FR-REV spawn contract).
 * SP-259 strangler extract from review.mjs.
 */

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { commandExists as pathCommandExists } from "../util/command-exists.mjs";
import { parseReviewVerdict } from "./review-shared.mjs";
import {
	resolveReviewerModelPin,
	resolveReviewerThinkingPin,
} from "../config/agent-model-resolve.mjs";
import {
	captureWorkerOutputTail,
	redactWorkerOutput,
	resolveWorkerOutputConfig,
} from "./worker-output.mjs";
import {
	createPiJsonUsageAccumulator,
	extractTextFromPiJsonStream,
} from "./pi-json-usage.mjs";
import {
	parseTaskSizeFromFolder,
	resolveReviewArtifactPollIntervalMs,
	resolveReviewArtifactQuiescenceMs,
	resolveReviewSpawnTimeoutMs,
} from "./task-stall-budget.mjs";

/** Exit code from reviewer spawn when `timeout` elapses (SP-221/SP-249/SP-279). */
export const REVIEW_SPAWN_TIMEOUT_EXIT_CODE = 124;

/** Journal `review.failed` payload reason when reviewer spawn exceeds budget. */
export const REVIEW_TIMEOUT_REASON = "review_timeout";

/** Journal `review.completed` honorReason when on-disk artifact is honored early. */
export const ARTIFACT_READY_HONOR_REASON = "artifact_ready";

/** Default reviewer `pi` spawn timeout (90m); override with `SPINE_REVIEW_TIMEOUT_MS`. */
export const DEFAULT_REVIEW_SPAWN_TIMEOUT_MS = 90 * 60 * 1000;

/** Grace period after SIGTERM before SIGKILL on hung reviewer children. */
const REVIEW_SPAWN_KILL_GRACE_MS = 5_000;

/**
 * Append a stdout/stderr chunk while keeping only the trailing `maxBytes` so a
 * chatty reviewer child cannot grow engine memory without bound (SP-814 / #332).
 * Mirrors the worker output tail budget from `resolveWorkerOutputConfig`.
 *
 * @param {string} current
 * @param {string|Buffer} chunk
 * @param {number} maxBytes
 */
function appendBoundedCapture(current, chunk, maxBytes) {
	const next = current + String(chunk);
	const encoded = Buffer.from(next, "utf-8");
	if (encoded.byteLength <= maxBytes) return next;
	return encoded.subarray(encoded.byteLength - maxBytes).toString("utf-8");
}

/** Set by {@link buildWorkerChildEnv} when the batch engine launches a pi worker child. */
export function isActiveWorkerSession() {
	const marker = process.env.SPINE_WORKER_RUNNER;
	return typeof marker === "string" && marker.length > 0;
}

/**
 * True when this process is a live pi worker child that must not spawn nested reviewers.
 * Requires {@link isActiveWorkerSession} plus `SPINE_TASK_FOLDER` from
 * {@link buildWorkerChildEnv} so engine processes that only inherited `SPINE_WORKER_RUNNER`
 * can still spawn engine-owned reviewers (SP-285 / issue #8).
 */
export function shouldBlockNestedReviewerSpawn() {
	if (!isActiveWorkerSession()) return false;
	const taskFolder = process.env.SPINE_TASK_FOLDER;
	return typeof taskFolder === "string" && taskFolder.length > 0;
}

/**
 * Reviewer `pi` child env: inherit parent env but strip the worker session marker so
 * reviewer subprocesses are not treated as nested worker sessions.
 *
 * @param {object} params
 * @param {string} params.taskFolder
 * @param {string} params.worktreePath
 * @returns {NodeJS.ProcessEnv}
 */
export function buildReviewerChildEnv({ taskFolder, worktreePath }) {
	/** @type {NodeJS.ProcessEnv} */
	const env = {
		...process.env,
		SPINE_TASK_FOLDER: taskFolder,
		SPINE_WORKTREE: worktreePath,
	};
	delete env.SPINE_WORKER_RUNNER;
	return env;
}

export const NESTED_REVIEW_SPAWN_BLOCKED =
	"Nested reviewer spawn blocked inside pi worker session. Skip in-worker plan/code review — the batch engine runs reviews after worker success (SP-195).";

export const NESTED_REVIEW_SPAWN_REASON = "nested_spawn_blocked";

/**
 * @param {string} cmd
 */
function reviewerPiCommandExists(cmd) {
	if (process.env.SPINE_REVIEW_TEST_NO_PI === "1") return false;
	return pathCommandExists(cmd);
}

/**
 * Build the argv for a reviewer `pi` spawn.
 *
 * SP-819 / #334: reviewers pass `-ne` (pi `--no-extensions`) by default so operator-installed
 * pi extensions (e.g. context-rewriting hooks) cannot break review runs. Core tools are not
 * extensions, so reviewers keep read/bash/write. `agents.reviewer.loadUserExtensions: true`
 * opts back into user extensions.
 *
 * SP-880 / #338: reviewers run `--mode json` so pi's per-message `usage`/`cost` reaches
 * {@link spawnReviewerPi}, which sums it into the spawn result; human-readable reviewer text
 * is recovered from the stream's `message_end` events instead of discarded.
 *
 * @param {object} params
 */
export function buildReviewerPiArgs({
	worktreePath,
	_taskFolder,
	reviewPrompt,
	systemPrompt,
	config = {},
	reviewType = "code",
}) {
	const reviewerAgentPath = path.join(worktreePath, ".spine", "agents", "reviewer.md");
	const reviewerModel = resolveReviewerModelPin(config, reviewType);
	const reviewerThinking = resolveReviewerThinkingPin(config, reviewType);

	const piArgs = [];
	if (config?.agents?.reviewer?.loadUserExtensions !== true) {
		piArgs.push("-ne");
	}
	piArgs.push("-p", "--no-session", "--mode", "json");
	if (reviewerAgentPath && fs.existsSync(reviewerAgentPath)) {
		piArgs.push("--append-system-prompt", reviewerAgentPath);
	}
	if (systemPrompt) {
		piArgs.push("--append-system-prompt", systemPrompt);
	}
	if (reviewerModel && reviewerModel !== "inherit") {
		piArgs.push("--model", reviewerModel);
	}
	if (reviewerThinking && reviewerThinking !== "off") {
		piArgs.push("--thinking", reviewerThinking);
	}
	piArgs.push(reviewPrompt);

	return piArgs;
}

/**
 * @typedef {{ lastMtimeMs: number|null, quiescentSinceMs: number|null }} ArtifactPollState
 */

/**
 * When artifact mtime is unchanged for the quiescence window, parse a terminal verdict.
 *
 * @param {object} params
 * @param {string} [params.artifactPath]
 * @param {"plan"|"code"|"final"} [params.reviewType]
 * @param {number} params.quiescenceMs
 * @param {ArtifactPollState} params.state
 * @returns {"APPROVE"|"REVISE"|"PASS"|"REPLAN"|null}
 */
export function pollTerminalReviewVerdict({
	artifactPath,
	reviewType = "code",
	quiescenceMs,
	state,
}) {
	if (!artifactPath || !fs.existsSync(artifactPath)) {
		state.lastMtimeMs = null;
		state.quiescentSinceMs = null;
		return null;
	}

	const mtimeMs = fs.statSync(artifactPath).mtimeMs;
	if (state.lastMtimeMs !== mtimeMs) {
		state.lastMtimeMs = mtimeMs;
		state.quiescentSinceMs = Date.now();
		return null;
	}

	if (state.quiescentSinceMs === null) {
		state.quiescentSinceMs = Date.now();
		return null;
	}

	if (Date.now() - state.quiescentSinceMs < quiescenceMs) {
		return null;
	}

	const reviewContent = fs.readFileSync(artifactPath, "utf-8");
	const { verdict } = parseReviewVerdict(reviewContent, { reviewType });
	return verdict;
}

/**
 * Final-review early honor uses the same contract guard as spawn-timeout honor.
 *
 * @param {"plan"|"code"|"final"} reviewType
 * @param {{ ok?: boolean }|null} contractVerifyResult
 */
export function isEarlyArtifactHonorAllowed(reviewType, contractVerifyResult) {
	if (reviewType === "final" && contractVerifyResult && !contractVerifyResult.ok) {
		return false;
	}
	return true;
}

/**
 * Human-readable stdout tail for a reviewer spawn (SP-880 / #338).
 *
 * Reviewers run `pi --mode json`, so raw stdout is JSONL events. The tail
 * carries the assistant text recovered from `message_end` events instead of
 * JSON noise. When the stream yields no text — plain-text output, or a JSON
 * stream cut before any assistant message ended — the raw (redacted) tail is
 * kept so pre-stream diagnostics stay explainable.
 *
 * @param {string} raw
 * @param {{ maxBytes: number }} outputConfig
 * @returns {string}
 */
function buildReviewerHumanStdoutTail(raw, outputConfig) {
	if (!raw) return "";
	let segments;
	try {
		segments = extractTextFromPiJsonStream(raw);
	} catch {
		segments = [];
	}
	if (segments.length === 0) return redactWorkerOutput(raw, outputConfig);
	return redactWorkerOutput(segments.join("\n\n"), outputConfig);
}

/**
 * @param {object} params
 * @returns {Promise<object>} Resolves with the reviewer spawn result (real async child-process wait).
 *
 * The result carries `usage` (`{tokensIn?, tokensOut?, estimatedUsd?}`, SP-880 / #338) summed
 * from the pi JSON stream via the SP-878 parser whenever pi reported at least one finite
 * value; the key is omitted entirely when pi reported none so rows never invent usage.
 */
export function spawnReviewerPi({
	worktreePath,
	taskFolder,
	reviewPrompt,
	systemPrompt,
	config = {},
	timeoutMs,
	artifactPath,
	reviewType = "code",
	contractVerifyResult = null,
}) {
	if (!reviewerPiCommandExists("pi")) {
		return Promise.resolve({
			spawnFailed: true,
			exitCode: 127,
			error: "pi not available for reviewer spawn",
			durationMs: 0,
			stdoutTail: "",
			stderrTail: "",
		});
	}

	const piArgs = buildReviewerPiArgs({
		worktreePath,
		taskFolder,
		reviewPrompt,
		systemPrompt,
		config,
		reviewType,
	});

	const taskSize = parseTaskSizeFromFolder(taskFolder);
	const spawnTimeoutMs =
		timeoutMs ??
		resolveReviewSpawnTimeoutMs({
			config,
			taskSize,
		});
	const pollIntervalMs = resolveReviewArtifactPollIntervalMs({ config });
	const quiescenceMs = resolveReviewArtifactQuiescenceMs({ config });
	// Reviewer output capture reuses the worker output policy (redaction + tail
	// caps) so spawn diagnostics obey the same conventions as worker logs.
	const outputConfig = resolveWorkerOutputConfig(config);
	/** @type {ArtifactPollState} */
	const artifactPollState = { lastMtimeMs: null, quiescentSinceMs: null };

	return new Promise((resolve) => {
		const startedAtMs = Date.now();
		const child = spawn("pi", piArgs, {
			cwd: worktreePath || path.dirname(taskFolder),
			env: buildReviewerChildEnv({ taskFolder, worktreePath }),
			stdio: ["ignore", "pipe", "pipe"],
		});

		let stdout = "";
		let stderr = "";
		// Usage is accumulated from complete JSONL records independently of the
		// bounded human tail, so truncation cannot discard a trailing message_end.
		const usageAccumulator = createPiJsonUsageAccumulator();
		let timedOut = false;
		let settled = false;
		/** @type {object|null} */
		let pendingArtifactResult = null;
		let killTimer = /** @type {NodeJS.Timeout|undefined} */ (undefined);

		/** @param {object} result */
		const finish = (result) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			clearInterval(pollTimer);
			clearTimeout(killTimer);
			// SP-880 / #338: only finite values pi actually reported appear on the
			// result — never invented. SP-922 parses records incrementally so the
			// bounded human-output tail cannot drop trailing usage.
			const usage = usageAccumulator.finish();
			// Every result — including exit 0 — carries capture diagnostics so the
			// engine can journal them when the reviewer produced no artifact.
			resolve({
				durationMs: Date.now() - startedAtMs,
				stdoutTail: captureWorkerOutputTail(
					buildReviewerHumanStdoutTail(stdout, outputConfig),
					outputConfig,
				),
				stderrTail: captureWorkerOutputTail(
					redactWorkerOutput(stderr, outputConfig),
					outputConfig,
				),
				...(Object.keys(usage).length > 0 ? { usage } : {}),
				...result,
			});
		};

		const terminateHungChild = () => {
			child.kill("SIGTERM");
			killTimer = setTimeout(() => {
				if (!child.killed) {
					child.kill("SIGKILL");
				}
			}, REVIEW_SPAWN_KILL_GRACE_MS);
		};

		const checkArtifact = () => {
			if (settled || pendingArtifactResult || !artifactPath) return;
			if (!isEarlyArtifactHonorAllowed(reviewType, contractVerifyResult)) return;

			const verdict = pollTerminalReviewVerdict({
				artifactPath,
				reviewType,
				quiescenceMs,
				state: artifactPollState,
			});
			if (!verdict) return;

			// The artifact is authoritative, but stdout may still carry the final
			// message_end. Stop the timeout/polls, terminate the reviewer, and let
			// the close event finish after stdio has drained.
			pendingArtifactResult = {
				spawnFailed: false,
				exitCode: 0,
				error: "",
				honored: true,
				honorReason: ARTIFACT_READY_HONOR_REASON,
				artifactPath,
				verdict,
			};
			clearTimeout(timer);
			clearInterval(pollTimer);
			terminateHungChild();
		};

		child.stdout?.on("data", (chunk) => {
			stdout = appendBoundedCapture(stdout, chunk, outputConfig.maxBytes);
			usageAccumulator.push(chunk);
		});

		child.stderr?.on("data", (chunk) => {
			stderr = appendBoundedCapture(stderr, chunk, outputConfig.maxBytes);
		});

		const pollTimer = setInterval(checkArtifact, pollIntervalMs);
		checkArtifact();

		const timer = setTimeout(() => {
			timedOut = true;
			child.kill("SIGTERM");
			killTimer = setTimeout(() => {
				if (!child.killed) {
					child.kill("SIGKILL");
				}
			}, REVIEW_SPAWN_KILL_GRACE_MS);
		}, spawnTimeoutMs);

		child.on("error", (error) => {
			finish({
				spawnFailed: true,
				exitCode: 1,
				error: error.message,
			});
		});

		child.on("close", (code) => {
			if (settled) return;
			// Node emits close after the child's stdio streams have closed, so all
			// trailing data chunks have reached the incremental usage accumulator.
			if (pendingArtifactResult) {
				finish(pendingArtifactResult);
				return;
			}
			if (timedOut) {
				finish({
					spawnFailed: true,
					exitCode: REVIEW_SPAWN_TIMEOUT_EXIT_CODE,
					error: "reviewer spawn timed out",
					reason: REVIEW_TIMEOUT_REASON,
				});
				return;
			}
			if (code !== 0) {
				finish({
					spawnFailed: true,
					exitCode: code ?? 1,
					error: stderr.trim() || `reviewer exited with code ${code ?? 1}`,
				});
				return;
			}
			finish({ spawnFailed: false, exitCode: 0, error: "" });
		});
	});
}
