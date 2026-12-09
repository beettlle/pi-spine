#!/usr/bin/env node
/**
 * Worker runner invoked by spine engine in lane worktree.
 * --stub: create .DONE for CI / tests when pi is unavailable.
 * --pi: run `pi -p` with task PROMPT unless SPINE_WORKER_PI_AGENT=0.
 *
 * Batch context env (set by worker-host.mjs, inherited by pi child):
 *   SPINE_TASK_FOLDER   — absolute path to taskplane-tasks/TP-NNN-…/
 *   SPINE_WORKTREE      — lane git worktree root
 *   SPINE_PROJECT_ROOT  — pi-spine project root (journal + gate paths)
 *   SPINE_RULES_PROJECT_ROOT — lane worktree for rules manifest reads (SP-317)
 *   SPINE_BATCH_ID      — active batch id
 *   SPINE_TASK_ID       — e.g. TP-038
 *   SPINE_LANE_NUMBER   — 1-based lane index
 *   SPINE_LANE_ID       — optional alias (falls back to lane number in CLIs)
 *   SPINE_LANE_CORRELATION_ID — journal correlation id for this lane run
 *   SPINE_JOURNAL_ATTACH — "1" when batch journal writes are enabled
 */

import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import {
	assertReviewToolAvailable,
	readReviewLevel,
	resolveBatchJournalContext,
	runStepReview,
} from "../src/batch/review.mjs";
import { reportTaskProgress } from "../src/worker-tools/report-progress.mjs";
import { isCliEntrypoint } from "./spine-cli/shared.mjs";
import { loadSpineConfig } from "./spine-config.mjs";
import { isStubDeliveryOnlyScope } from "../src/batch/contract-stub-delivery.mjs";
import {
	resolveWorkerOutputConfig,
	truncateLiveLogBytes,
	writeWorkerDoneMarker,
} from "../src/batch/worker-output.mjs";
import {
	createPiJsonUsageAccumulator,
	extractTextFromPiJsonStream,
	sumUsageFromPiJsonStream,
} from "../src/batch/pi-json-usage.mjs";
import { buildWorkerTailPrompt, taskIdFromFolder } from "../src/batch/worker-prompt.mjs";
import { taskIdFromFolderName } from "../src/tasks/packet/discover.mjs";
import { DEFAULT_TASKS_ROOT } from "../src/config/spine-init-constants.mjs";
import {
	isPiExtensionConflictOutput,
	shouldWorkerUsePiNoExtensions,
} from "../src/doctor/pi-extension-conflict.mjs";
import { PROMPT_THINKING_LEVELS, parseContract, parsePrompt } from "../src/tasks/packet/parse-prompt.mjs";

/** Grace period after a timeout SIGTERM before a hung pi worker receives SIGKILL. */
const WORKER_PI_KILL_GRACE_MS = 5_000;

/**
 * Append one child-output chunk while retaining only the trailing diagnostic
 * budget. NDJSON usage is parsed independently, so dropping older output here
 * never drops provider usage. Memory is bounded by the capture budget plus the
 * current chunk (and, in the usage parser, one incomplete NDJSON record).
 *
 * @param {string} current
 * @param {string|Buffer} chunk
 * @param {number} maxBytes
 * @returns {string}
 */
function appendWorkerPiCapture(current, chunk, maxBytes) {
	const next = current + String(chunk);
	const encoded = Buffer.from(next, "utf-8");
	if (encoded.byteLength <= maxBytes) return next;
	return encoded.subarray(encoded.byteLength - maxBytes).toString("utf-8");
}

/**
 * Actionable diagnostics for asynchronous worker spawn/stream failures.
 * Streaming removes the former whole-session ENOBUFS cap, but an OS-reported
 * pipe or filesystem failure still gets an explicit recovery path.
 *
 * @param {NodeJS.ErrnoException} error
 * @returns {string}
 */
export function formatWorkerPiRuntimeError(error) {
	if (error?.code === "ENOBUFS") {
		return (
			"pi worker output streaming failed with ENOBUFS; no whole-session maxBuffer is configured. " +
			"Retry the task with noisy pi extensions disabled; if it persists, report the worker output log."
		);
	}
	if (error?.code === "ENOSPC" || error?.code === "EDQUOT") {
		return (
			`pi worker failed with ${error.code} (filesystem full or over quota). ` +
			"Free disk space or raise the worktree filesystem quota, then retry the task."
		);
	}
	return `pi worker failed: ${error?.message ?? String(error)}`;
}

/**
 * Run one `pi --mode json` worker without buffering the whole session. stdout
 * and stderr retain bounded trailing diagnostics; usage is accumulated from
 * complete NDJSON records as chunks arrive. The close event fires after stdio
 * drains, so a trailing usage record is persisted even after timeout SIGTERM.
 *
 * @param {object} options
 * @param {string[]} options.piArgs
 * @param {string} [options.worktreePath]
 * @param {number} options.timeoutMs
 * @param {number} options.maxBytes
 * @returns {Promise<{stdout: string, stderr: string, status: number|null, signal: NodeJS.Signals|null, error?: NodeJS.ErrnoException, usage: {tokensIn?: number, tokensOut?: number, estimatedUsd?: number}}>}
 */
export function spawnWorkerPiJson({ piArgs, worktreePath, timeoutMs, maxBytes }) {
	return new Promise((resolve) => {
		const child = spawn("pi", piArgs, {
			cwd: worktreePath || process.cwd(),
			stdio: ["ignore", "pipe", "pipe"],
		});
		const usageAccumulator = createPiJsonUsageAccumulator();
		let stdout = "";
		let stderr = "";
		let timedOut = false;
		let settled = false;
		/** @type {NodeJS.ErrnoException|undefined} */
		let streamError;
		/** @type {NodeJS.Timeout|undefined} */
		let killTimer;

		const timer = setTimeout(() => {
			timedOut = true;
			child.kill("SIGTERM");
			killTimer = setTimeout(() => {
				if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
			}, WORKER_PI_KILL_GRACE_MS);
		}, timeoutMs);

		/** @param {{status?: number|null, signal?: NodeJS.Signals|null, error?: NodeJS.ErrnoException}} [terminal] */
		const finish = (terminal = {}) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			clearTimeout(killTimer);
			resolve({
				stdout,
				stderr,
				status: terminal.status ?? null,
				signal: terminal.signal ?? null,
				...(terminal.error ? { error: terminal.error } : {}),
				usage: usageAccumulator.finish(),
			});
		};

		child.stdout?.on("data", (chunk) => {
			stdout = appendWorkerPiCapture(stdout, chunk, maxBytes);
			usageAccumulator.push(chunk);
		});
		child.stderr?.on("data", (chunk) => {
			stderr = appendWorkerPiCapture(stderr, chunk, maxBytes);
		});
		const handleStreamError = /** @param {NodeJS.ErrnoException} error */ (error) => {
			streamError ??= error;
			child.kill("SIGTERM");
		};
		child.stdout?.on("error", handleStreamError);
		child.stderr?.on("error", handleStreamError);

		child.on("error", (error) => finish({ error }));
		child.on("close", (status, signal) => {
			if (timedOut) {
				const error = /** @type {NodeJS.ErrnoException} */ (
					new Error(`pi worker timed out after ${timeoutMs}ms`)
				);
				error.code = "ETIMEDOUT";
				finish({ status, signal, error });
				return;
			}
			finish({ status, signal, ...(streamError ? { error: streamError } : {}) });
		});
	});
}

/**
 * Actionable hint when pi worker spawn fails on duplicate extension tool registration.
 *
 * @param {string} output
 * @returns {string|null}
 */
export function formatPiExtensionConflictHint(output) {
	if (!isPiExtensionConflictOutput(output)) return null;
	return [
		"pi extension tool conflict detected (often duplicate pi-web-access npm + local checkout).",
		"Batch workers pass pi -ne only when spine doctor detects duplicate pi-web-access sources.",
		"Fix pi settings with `pi remove npm:pi-web-access -l` or remove the local path from",
		"~/.pi/agent/settings.json, then retry the task.",
	].join(" ");
}

function buildReviewJournal() {
	return resolveBatchJournalContext();
}

/**
 * Append worker model/thinking flags from spine-config (mirrors reviewer spawn in review.mjs).
 * `SPINE_WORKER_THINKING_OVERRIDE` (per-task `**Thinking:**`, SP-835 / #340) wins over
 * `agents.worker.thinking`; invalid values warn on stderr and are ignored.
 *
 * @param {string[]} piArgs
 * @param {object} [config]
 * @param {Record<string, string|undefined>} [env] Defaults to `process.env`.
 */
export function appendWorkerAgentModelArgs(piArgs, config = {}, env = process.env) {
	const workerModel = config?.agents?.worker?.model;
	let workerThinking = config?.agents?.worker?.thinking;
	const thinkingOverride = env?.SPINE_WORKER_THINKING_OVERRIDE?.trim();
	if (thinkingOverride) {
		if (PROMPT_THINKING_LEVELS.includes(thinkingOverride)) {
			workerThinking = thinkingOverride;
		} else {
			console.error(
				`SPINE_WORKER_THINKING_OVERRIDE="${thinkingOverride}" ignored (expected ${PROMPT_THINKING_LEVELS.join("|")})`,
			);
		}
	}
	if (workerModel && workerModel !== "inherit") {
		piArgs.push("--model", workerModel);
	}
	if (workerThinking && workerThinking !== "off") {
		piArgs.push("--thinking", workerThinking);
	}
}

/**
 * Build argv for `pi -p` worker spawn (exported for unit tests).
 *
 * @param {object} options
 * @param {string|null|undefined} options.worktreePath
 * @param {string} options.taskFolder
 * @param {string} options.donePath
 * @param {object} [options.spineConfig]
 * @param {ReturnType<typeof resolveBatchJournalContext>} [options.journal]
 * @returns {Promise<string[]>}
 */
export async function buildWorkerPiArgs({
	worktreePath,
	taskFolder,
	donePath,
	spineConfig = {},
	journal = buildReviewJournal(),
}) {
	const promptPath = path.join(taskFolder, "PROMPT.md");
	const workerAgentPath = worktreePath
		? path.join(worktreePath, ".spine", "agents", "worker.md")
		: null;

	const projectRoot =
		process.env.SPINE_RULES_PROJECT_ROOT || worktreePath || process.env.SPINE_PROJECT_ROOT || process.cwd();
	const piArgs = [];
	if (shouldWorkerUsePiNoExtensions({ projectRoot })) {
		piArgs.push("-ne");
	}
	// SP-879 (#338): JSON mode turns stdout into a structured NDJSON event
	// stream so provider-reported usage can be persisted into run-metrics.
	// Positional contract: `-ne? -p --no-session --mode json …` — existing
	// argv tests assert indexes before this point and the tail prompt last.
	piArgs.push("-p", "--no-session", "--mode", "json");
	if (workerAgentPath && fs.existsSync(workerAgentPath)) {
		piArgs.push("--append-system-prompt", workerAgentPath);
	}
	if (fs.existsSync(promptPath)) {
		piArgs.push(`@${promptPath}`);
	}
	appendWorkerAgentModelArgs(piArgs, spineConfig);
	const taskFileScope = resolveTaskFileScope(taskFolder);
	const tailPrompt = await buildWorkerTailPrompt({
		worktreePath,
		taskFolder,
		donePath,
		taskIdHint: taskIdFromFolder(taskFolder),
		reviewLevel: readReviewLevel(taskFolder),
		includePromptInclude: false,
		includeAgentInclude: false,
		config: spineConfig,
		projectRoot,
		taskFileScope,
		journal,
	});
	piArgs.push(tailPrompt);
	return piArgs;
}

/**
 * SP-708 (#253): build the pi stdout/stderr flush payload for the DONE-missing path.
 * Mirrors the non-zero exit path so operators keep salvage context when pi exits 0
 * without writing .DONE. Each stream is byte-capped with the same truncation helper
 * as terminal worker-output capture; the cap comes from lanes.workerOutputMaxBytes
 * (default 262144 bytes, see resolveWorkerOutputConfig).
 *
 * @param {{stdout?: string|null, stderr?: string|null}} result
 * @param {object} [config] spine-config object (lanes.workerOutputMaxBytes override)
 * @returns {{stdout: string, stderr: string}}
 */
export function buildDoneMissingPiOutputFlush(result, config = {}) {
	const maxBytes = resolveWorkerOutputConfig(config).maxBytes;
	return {
		stderr: truncateLiveLogBytes(result?.stderr ?? "", maxBytes),
		stdout: truncateLiveLogBytes(result?.stdout ?? "", maxBytes),
	};
}

/** Sidecar filename the engine reads in recordLaneTaskMetric (engine-lanes/queue.mjs). Keep both definitions in sync. */
const WORKER_USAGE_SIDECAR_FILENAME = "worker-usage.json";

/**
 * True when the parsed pi JSON stream reported at least one usage counter.
 *
 * @param {{tokensIn?: number, tokensOut?: number, estimatedUsd?: number}} usage
 * @returns {boolean}
 */
export function hasWorkerUsage(usage) {
	return usage.tokensIn !== undefined || usage.tokensOut !== undefined || usage.estimatedUsd !== undefined;
}

/**
 * Read provider-reported usage from a streaming pi spawn result. The legacy
 * whole-stdout fallback keeps this helper compatible with existing callers;
 * non-JSON output yields `{}` so no usage is ever invented.
 *
 * @param {{stdout?: string|null, usage?: {tokensIn?: number, tokensOut?: number, estimatedUsd?: number}}} result
 * @returns {{tokensIn?: number, tokensOut?: number, estimatedUsd?: number}}
 */
export function workerUsageFromResult(result) {
	if (result?.usage && typeof result.usage === "object") return result.usage;
	const stdout = typeof result?.stdout === "string" ? result.stdout : "";
	if (stdout.length === 0) return {};
	return sumUsageFromPiJsonStream(stdout);
}

/**
 * Remove a stale usage sidecar left by a previous attempt. Must run before
 * every pi spawn so an attempt that produces no usage cannot inherit the
 * previous attempt's totals.
 *
 * @param {string} taskFolder
 * @returns {void}
 */
export function clearWorkerUsageSidecar(taskFolder) {
	try {
		fs.rmSync(path.join(taskFolder, WORKER_USAGE_SIDECAR_FILENAME), { force: true });
	} catch {
		// Sidecar hygiene is best-effort; a leftover file at worst carries a
		// previous attempt's real usage, never an invented one.
	}
}

/**
 * Persist provider-reported usage next to the task packet. The engine reads
 * this sidecar in recordLaneTaskMetric (engine-lanes/queue.mjs) and copies
 * the finite counters onto the task metric record. Called only with totals
 * the parser actually reported — never with defaults or guesses.
 *
 * @param {object} params
 * @param {string} params.taskFolder
 * @param {{tokensIn?: number, tokensOut?: number, estimatedUsd?: number}} params.usage
 * @returns {string | null} sidecar path, or null when there is nothing to persist.
 */
export function persistWorkerUsageSidecar({ taskFolder, usage }) {
	if (!taskFolder || !hasWorkerUsage(usage)) return null;
	const sidecarPath = path.join(taskFolder, WORKER_USAGE_SIDECAR_FILENAME);
	try {
		fs.writeFileSync(
			sidecarPath,
			`${JSON.stringify(
				{
					schemaVersion: 1,
					recordType: "worker-usage",
					source: "pi-json-stdout",
					endedAt: new Date().toISOString(),
					...usage,
				},
				null,
				"\t",
			)}\n`,
			"utf-8",
		);
		return sidecarPath;
	} catch {
		// Metrics are advisory: a read-only task folder must not fail the run.
		return null;
	}
}

/**
 * Human-readable assistant text from a pi JSON-mode stream, for tee-ing into
 * run logs now that stdout carries NDJSON instead of prose. Empty when the
 * stream holds no assistant text segments. Capped by the caller.
 *
 * @param {{stdout?: string|null}} result
 * @returns {string}
 */
export function workerPiLogTextFromResult(result) {
	const stdout = typeof result?.stdout === "string" ? result.stdout : "";
	if (stdout.length === 0) return "";
	try {
		return extractTextFromPiJsonStream(stdout).join("\n\n");
	} catch {
		// extractText only throws on non-string/non-iterable input, which the
		// guard above rules out; kept defensive so log tee-ing never kills a run.
		return "";
	}
}

/**
 * @param {string} taskFolder
 * @returns {string[]}
 */
const STUB_DELIVERY_CURRENT_STEP = "Complete";
const STUB_DELIVERY_STATUS = "✅ Complete";

/**
 * Update STATUS.md header lines or append a minimal stub delivery block.
 *
 * @param {string} [existingContent]
 * @returns {string}
 */
export function applyStubDeliveryStatusBlock(existingContent = "") {
	const lines = String(existingContent ?? "").split("\n");
	let foundCurrentStep = false;
	let foundStatus = false;
	const updated = lines.map((line) => {
		if (/^\*\*Current Step:\*\*/.test(line)) {
			foundCurrentStep = true;
			return `**Current Step:** ${STUB_DELIVERY_CURRENT_STEP}`;
		}
		if (/^\*\*Status:\*\*/.test(line)) {
			foundStatus = true;
			return `**Status:** ${STUB_DELIVERY_STATUS}`;
		}
		return line;
	});

	const additions = [];
	if (!foundCurrentStep) {
		additions.push(`**Current Step:** ${STUB_DELIVERY_CURRENT_STEP}`);
	}
	if (!foundStatus) {
		additions.push(`**Status:** ${STUB_DELIVERY_STATUS}`);
	}

	if (additions.length === 0) {
		return updated.join("\n");
	}

	const titleIdx = updated.findIndex((line) => /^#\s/.test(line));
	if (titleIdx >= 0) {
		let insertAt = titleIdx + 1;
		if (insertAt < updated.length && updated[insertAt].trim() === "") {
			insertAt += 1;
		}
		updated.splice(insertAt, 0, ...additions, "");
		return updated.join("\n");
	}

	if (updated.length > 0 && updated[updated.length - 1].trim() !== "") {
		updated.push("");
	}
	updated.push(...additions, "");
	return updated.join("\n");
}

/**
 * @param {string[]} patterns
 */
function stubDeliveryRequiresStatusTouch(patterns) {
	return patterns.some((pattern) => {
		const normalized = String(pattern ?? "").replace(/\\/g, "/").trim();
		if (normalized.includes("STATUS.md")) {
			return true;
		}
		if (normalized.endsWith("/**")) {
			return true;
		}
		return false;
	});
}

/**
 * When stub mode has delivery-only fileScopeMustChange, write STATUS.md before .DONE.
 *
 * @param {object} options
 * @param {string} options.taskFolder
 * @param {string} [options.tasksRoot]
 * @returns {boolean} Whether STATUS.md was updated
 */
export function writeStubDeliveryStatusIfNeeded({ taskFolder, tasksRoot = DEFAULT_TASKS_ROOT }) {
	const promptPath = path.join(taskFolder, "PROMPT.md");
	if (!fs.existsSync(promptPath)) {
		return false;
	}

	const parsed = parseContract(fs.readFileSync(promptPath, "utf-8"));
	const patterns = parsed.fileScopeMustChange ?? [];
	if (!isStubDeliveryOnlyScope(patterns, tasksRoot)) {
		return false;
	}
	if (!stubDeliveryRequiresStatusTouch(patterns)) {
		return false;
	}

	const statusPath = path.join(taskFolder, "STATUS.md");
	const existing = fs.existsSync(statusPath) ? fs.readFileSync(statusPath, "utf-8") : "";
	fs.writeFileSync(statusPath, applyStubDeliveryStatusBlock(existing), "utf-8");
	return true;
}

/**
 * Resolve the task File Scope. `SPINE_TASK_FILE_SCOPE` (written by worker-spawn
 * from the parsed Contract) wins when set. SP-877 (#319): a set-but-malformed
 * value fails loudly instead of silently falling back to a PROMPT.md re-parse,
 * which could hand the worker a stale or empty file scope.
 *
 * @param {string} taskFolder
 * @returns {string[]}
 * @throws {Error} when SPINE_TASK_FILE_SCOPE is set but is not valid JSON, not
 *   an array, or contains non-string entries.
 */
export function resolveTaskFileScope(taskFolder) {
	const envScope = process.env.SPINE_TASK_FILE_SCOPE;
	if (envScope) {
		let parsed;
		try {
			parsed = JSON.parse(envScope);
		} catch (err) {
			const reason = err instanceof Error ? err.message : String(err);
			throw new Error(
				`SPINE_TASK_FILE_SCOPE is not valid JSON (${reason}); fix the value or unset it to re-parse PROMPT.md`,
			);
		}
		if (!Array.isArray(parsed)) {
			throw new Error(
				`SPINE_TASK_FILE_SCOPE must be a JSON array of file paths, got ${typeof parsed}`,
			);
		}
		return parsed.map((entry, index) => {
			if (typeof entry !== "string") {
				throw new Error(
					`SPINE_TASK_FILE_SCOPE[${index}] must be a string, got ${typeof entry}`,
				);
			}
			return entry;
		});
	}

	const promptPath = path.join(taskFolder, "PROMPT.md");
	if (!fs.existsSync(promptPath)) {
		return [];
	}
	return parsePrompt(fs.readFileSync(promptPath, "utf-8")).fileScope ?? [];
}

async function enforceStubReviewIfConfigured(taskFolder, worktreePath) {
	if (process.env.SPINE_WORKER_STUB_ENFORCE_REVIEW !== "1") return;
	if (readReviewLevel(taskFolder) <= 0) return;

	const reviewResult = await runStepReview({
		taskFolder,
		worktreePath: worktreePath || process.cwd(),
		stepNumber: Number(process.env.SPINE_WORKER_STUB_REVIEW_STEP || 1),
		reviewType: process.env.SPINE_WORKER_STUB_REVIEW_TYPE === "code" ? "code" : "plan",
		stub: true,
		journal: buildReviewJournal(),
	});

	if (!reviewResult.ok) {
		console.error(reviewResult.error ?? `review failed: ${reviewResult.verdict ?? "spawn"}`);
		process.exit(reviewResult.exitCode ?? 1);
	}
}

async function runWorkerRunner() {
	const taskFolder = process.env.SPINE_TASK_FOLDER;
	const worktreePath = process.env.SPINE_WORKTREE;
	if (!taskFolder) {
		console.error("SPINE_TASK_FOLDER required");
		process.exit(1);
	}

	const reviewGate = assertReviewToolAvailable({ taskFolder });
	if (!reviewGate.ok) {
		console.error(reviewGate.error);
		process.exit(1);
	}

	const mode = process.argv.includes("--stub") ? "stub" : "pi";

	if (mode === "stub") {
		// SP-879 (#338): a stub attempt never produces usage; drop any sidecar a
		// previous real-pi attempt left so stub metrics carry no inherited costs.
		clearWorkerUsageSidecar(taskFolder);
		const parsedTaskId = taskIdFromFolderName(path.basename(taskFolder)) ?? "";
		const failTasks = String(process.env.SPINE_WORKER_STUB_FAIL_TASKS ?? "")
			.split(/[,\s]+/)
			.filter(Boolean);
		// SP-809 (#329): after a quota fallback hop the worker host pins
		// SPINE_AGENT_PROFILE_OVERRIDE to the fallback profile; when the test
		// marks that profile as passing, the retry takes the normal stub path.
		const passProfile = process.env.SPINE_WORKER_STUB_PASS_PROFILE;
		const passOnFallback =
			typeof passProfile === "string" &&
			passProfile !== "" &&
			passProfile === process.env.SPINE_AGENT_PROFILE_OVERRIDE;
		if (failTasks.includes(parsedTaskId) && !passOnFallback) {
			const dirtyRel = process.env.SPINE_WORKER_STUB_DIRTY_FILE;
			if (dirtyRel && worktreePath) {
				const dirtyPath = path.join(worktreePath, dirtyRel);
				fs.mkdirSync(path.dirname(dirtyPath), { recursive: true });
				fs.writeFileSync(dirtyPath, `stub dirty ${new Date().toISOString()}\n`, "utf-8");
			}
			// SP-806 (#329): optional provider payload forwarded on stderr so stub
			// runs can drive quota classification in the worker host. Printed before
			// the forced-failure line so the payload stays the terminal status-JSON.
			const failOutput = process.env.SPINE_WORKER_STUB_FAIL_OUTPUT;
			if (failOutput) console.error(failOutput);
			console.error(`stub worker forced failure for ${parsedTaskId}`);
			process.exit(1);
		}

		if (process.env.SPINE_WORKER_STUB_SAT020 === "1") {
			const journal = buildReviewJournal();
			const laneNumber = Number(process.env.SPINE_LANE_NUMBER || 1);
			const taskId = process.env.SPINE_TASK_ID || parsedTaskId;
			const correlationId = process.env.SPINE_LANE_CORRELATION_ID;
			// Let the host poll once before checkpoint signals land.
			spawnSync("sleep", ["1"], { stdio: "ignore" });
			if (journal?.projectRoot && journal?.batchId && taskId) {
				for (const step of [0, 1]) {
					reportTaskProgress({
						projectRoot: journal.projectRoot,
						batchId: journal.batchId,
						taskId,
						laneNumber,
						step,
						checkboxesComplete: step + 1,
						checkboxesTotal: 2,
						correlationId,
					});
				}
			}
			// Separate poll epochs: checkpoint progress first, then file-scope activity only.
			spawnSync("sleep", ["4"], { stdio: "ignore" });
			const scopeRel = process.env.SPINE_WORKER_STUB_FILE_SCOPE;
			const postScopeMs = Number(process.env.SPINE_WORKER_STUB_SAT020_POST_SCOPE_MS || 10_000);
			const scopeBumpMs = Math.min(5_000, Math.max(0, postScopeMs));
			const postScopeRemainderMs = Math.max(0, postScopeMs - scopeBumpMs);
			if (scopeRel && worktreePath) {
				const scopePath = path.join(worktreePath, scopeRel);
				fs.mkdirSync(path.dirname(scopePath), { recursive: true });
				fs.writeFileSync(scopePath, `sat020 scope touch ${new Date().toISOString()}\n`, "utf-8");
				if (scopeBumpMs > 0) {
					spawnSync("sleep", [String(scopeBumpMs / 1000)], { stdio: "ignore" });
					// Second touch gives the host a fresh activity epoch after step_completed settles.
					fs.writeFileSync(scopePath, `sat020 scope touch ${new Date().toISOString()}\n`, "utf-8");
				}
			}
			if (postScopeRemainderMs > 0) {
				spawnSync("sleep", [String(postScopeRemainderMs / 1000)], { stdio: "ignore" });
			}
		}

		const delayMs = Number(process.env.SPINE_WORKER_STUB_DELAY_MS || 0);
		const hangMs = Number(process.env.SPINE_WORKER_STUB_HANG_MS || 0);
		if (process.env.SPINE_WORKER_STUB_OUTPUT) {
			console.error(process.env.SPINE_WORKER_STUB_OUTPUT);
		}
		if (hangMs > 0 || process.env.SPINE_WORKER_STUB_SAT020 === "1") {
			const effectiveHang =
				hangMs > 0 ? hangMs : Number(process.env.SPINE_WORKER_STUB_SAT020_HANG_MS || 25_000);
			// Wall-clock deadline: summing slice lengths ignores per-spawn overhead, which
			// stretched a 6s hang past 30s on loaded hosts and flipped stall-budget tests.
			const step = 100;
			const hangDeadline = Date.now() + effectiveHang;
			for (let remaining = effectiveHang; remaining > 0; remaining = hangDeadline - Date.now()) {
				spawnSync("sleep", [String(Math.min(step, remaining) / 1000)], { stdio: "ignore" });
			}
			console.error("stub worker hang finished without .DONE");
			process.exit(1);
		}

		if (delayMs > 0) {
			const dirtyRel = process.env.SPINE_WORKER_STUB_DIRTY_FILE;
			if (dirtyRel && worktreePath) {
				const dirtyPath = path.join(worktreePath, dirtyRel);
				fs.mkdirSync(path.dirname(dirtyPath), { recursive: true });
				fs.writeFileSync(dirtyPath, `stub dirty ${new Date().toISOString()}\n`, "utf-8");
			}
			spawnSync("sleep", [String(delayMs / 1000)], { stdio: "ignore" });
		}
		if (process.env.SPINE_WORKER_STUB_TOUCH === "1" && worktreePath) {
			fs.writeFileSync(
				path.join(worktreePath, "stub-worker-touch.txt"),
				`stub touch ${new Date().toISOString()}\n`,
				"utf-8",
			);
		}

		await enforceStubReviewIfConfigured(taskFolder, worktreePath);

		writeStubDeliveryStatusIfNeeded({ taskFolder });

		const donePath = path.join(taskFolder, ".DONE");
		const stubTaskId = process.env.SPINE_TASK_ID || taskIdFromFolder(taskFolder) || "stub";
		writeWorkerDoneMarker(donePath, { taskId: stubTaskId });
		process.exit(0);
	}

	const version = spawnSync("pi", ["--version"], { encoding: "utf-8" });
	if (version.status !== 0) {
		console.error("pi not available:", version.stderr);
		process.exit(1);
	}

	const donePath = path.join(taskFolder, ".DONE");
	if (fs.existsSync(donePath)) {
		process.exit(0);
	}

	if (process.env.SPINE_WORKER_PI_AGENT === "0") {
		console.error(
			"pi worker mode requires manual agent completion (.DONE in task folder). Set SPINE_WORKER_PI_AGENT=1 to run pi -p.",
		);
		process.exit(1);
	}

	const projectRoot = process.env.SPINE_PROJECT_ROOT || worktreePath || process.cwd();
	const spineConfig = loadSpineConfig(projectRoot).config ?? {};
	// SP-877 (#319): malformed SPINE_TASK_FILE_SCOPE surfaces as a clear worker
	// failure instead of an unhandled-rejection stack trace.
	let piArgs;
	try {
		piArgs = await buildWorkerPiArgs({
			worktreePath,
			taskFolder,
			donePath,
			spineConfig,
			journal: buildReviewJournal(),
		});
	} catch (err) {
		console.error(err instanceof Error ? err.message : String(err));
		process.exit(1);
	}

	const timeoutMs = Number(process.env.SPINE_WORKER_PI_TIMEOUT_MS || 60 * 60 * 1000);
	// SP-879 (#338): a sidecar from a previous attempt must never survive into
	// this attempt's metrics — clear it before pi runs.
	clearWorkerUsageSidecar(taskFolder);
	const result = await spawnWorkerPiJson({
		piArgs,
		worktreePath,
		timeoutMs,
		maxBytes: resolveWorkerOutputConfig(spineConfig).maxBytes,
	});

	// SP-879 (#338): persist provider-reported usage before any terminal exit so
	// success, done-missing, and non-zero paths all carry real spend. The parser
	// only counts events pi reported; when the stream holds nothing parseable no
	// sidecar is written and no usage is invented (stub/execute never reach here).
	const usage = workerUsageFromResult(result);
	persistWorkerUsageSidecar({ taskFolder, usage });
	const piLogText = workerPiLogTextFromResult(result);

	if (result.error?.code === "ETIMEDOUT") {
		console.error("pi worker timed out");
		if (piLogText) process.stdout.write(`\n[pi assistant output]\n${truncateLiveLogBytes(piLogText, resolveWorkerOutputConfig(spineConfig).maxBytes)}\n`);
		process.exit(124);
	}

	if (result.error) {
		console.error(formatWorkerPiRuntimeError(result.error));
		if (piLogText) {
			process.stdout.write(
				`\n[pi assistant output]\n${truncateLiveLogBytes(piLogText, resolveWorkerOutputConfig(spineConfig).maxBytes)}\n`,
			);
		}
		process.exit(1);
	}

	if (result.status !== 0) {
		const combined = `${result.stderr ?? ""}${result.stdout ?? ""}`;
		const conflictHint = formatPiExtensionConflictHint(combined);
		if (conflictHint) {
			console.error(conflictHint);
		}
		process.stderr.write(result.stderr ?? "");
		process.stdout.write(result.stdout ?? "");
		if (piLogText) {
			process.stdout.write(
				`\n[pi assistant output]\n${truncateLiveLogBytes(piLogText, resolveWorkerOutputConfig(spineConfig).maxBytes)}\n`,
			);
		}
		process.exit(result.status ?? 1);
	}

	if (!fs.existsSync(donePath)) {
		console.error("pi exited but .DONE was not created");
		// SP-708 (#253): flush capped pi output for salvage context, same as non-zero path.
		const flush = buildDoneMissingPiOutputFlush(result, spineConfig);
		if (flush.stderr) process.stderr.write(flush.stderr);
		if (flush.stdout) process.stdout.write(flush.stdout);
		if (piLogText) {
			process.stdout.write(
				`\n[pi assistant output]\n${truncateLiveLogBytes(piLogText, resolveWorkerOutputConfig(spineConfig).maxBytes)}\n`,
			);
		}
		process.exit(1);
	}

	process.exit(0);
}

if (isCliEntrypoint(import.meta.url)) {
	await runWorkerRunner();
}
