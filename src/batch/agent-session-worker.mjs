// @ts-nocheck
/**
 * In-process lane worker via pi-coding-agent createAgentSession (TP-050 spike).
 */

import fs from "node:fs";
import path from "node:path";
import { appendJournalEvent } from "./journal.mjs";
import {
	createLaneContext,
	getLaneContext,
	runWithLaneContext,
} from "./agent-session-lane-context.mjs";
import { resolvePiSpineRoot } from "../config/pi-spine-root.mjs";
import { readReviewLevel } from "./review.mjs";
import { writeWorkerDoneMarker, createWorkerLiveLogWriter } from "./worker-output.mjs";
import { buildWorkerTailPrompt } from "./worker-prompt.mjs";

const LIVE_LOG_FLUSH_INTERVAL_MS = 2_000;

/**
 * @param {string} taskFolder
 */
function resolveTaskIdFromFolder(taskFolder) {
	return (
		process.env.SPINE_TASK_ID ||
		path.basename(taskFolder).match(/^([A-Z]+-\d+)/)?.[1] ||
		"unknown"
	);
}

/**
 * @param {object} params
 * @param {string} params.worktreePath
 * @param {string} params.taskFolder
 * @param {object} [params.config]
 * @param {string[]} [params.taskFileScope]
 * @param {import("../config/worker-context.mjs").WorkerRulesJournalContext} [params.journal]
 */
export async function buildAgentSessionWorkerPrompt({
	worktreePath,
	taskFolder,
	config = {},
	taskFileScope = [],
	journal,
}) {
	const donePath = path.join(taskFolder, ".DONE");
	return buildWorkerTailPrompt({
		worktreePath,
		taskFolder,
		donePath,
		reviewLevel: readReviewLevel(taskFolder),
		includePromptInclude: true,
		config,
		projectRoot: worktreePath || process.cwd(),
		taskFileScope,
		journal,
	});
}

/**
 * @param {object} params
 * @param {string} params.worktreePath
 * @param {string} params.taskFolder
 * @param {boolean} [params.fail]
 */
export function createStubAgentSession({ worktreePath, taskFolder, fail = false }) {
	const donePath = path.join(taskFolder, ".DONE");
	let streaming = false;
	let aborted = false;

	return {
		get isStreaming() {
			return streaming;
		},
		abort: async () => {
			aborted = true;
			streaming = false;
		},
		dispose: () => {},
		prompt: async () => {
			if (fail) {
				throw new Error("stub agent session failed");
			}
			streaming = true;
			if (aborted) {
				streaming = false;
				return;
			}
			if (process.env.SPINE_AGENT_SESSION_STUB_TOUCH === "1" && worktreePath) {
				fs.writeFileSync(
					path.join(worktreePath, "agent-session-stub-touch.txt"),
					`agent session stub ${new Date().toISOString()}\n`,
					"utf-8",
				);
			}
			writeWorkerDoneMarker(donePath, { taskId: resolveTaskIdFromFolder(taskFolder) });
			streaming = false;
		},
		subscribe: () => () => {},
	};
}

/**
 * @param {object} [deps]
 */
async function loadCreateAgentSession(deps = {}) {
	if (deps.createAgentSession) {
		return deps.createAgentSession;
	}
	if (
		process.env.SPINE_AGENT_SESSION_STUB === "1" ||
		process.env.SPINE_WORKER_STUB === "1" ||
		process.env.SPINE_WORKER_STUB === "true"
	) {
		return async (options = {}) => ({
			session: createStubAgentSession({
				worktreePath: options.cwd ?? process.cwd(),
				// SP-1020: task identity comes from the per-lane AsyncLocalStorage
				// context — the engine no longer writes SPINE_TASK_FOLDER to env.
				taskFolder: getLaneContext()?.taskFolder ?? options.cwd ?? process.cwd(),
				fail: process.env.SPINE_AGENT_SESSION_STUB_FAIL === "1",
			}),
		});
	}
	const pi = await import("@earendil-works/pi-coding-agent");
	return pi.createAgentSession;
}

/**
 * @param {{ transcript: string }} state
 * @param {string} message
 */
function appendAgentSessionOutput(state, message) {
	const parts = [];
	if (state.transcript.trim()) parts.push(state.transcript.trim());
	if (message) parts.push(message);
	return parts.join("\n\n");
}

/**
 * @param {unknown} event
 */
function formatAgentSessionEvent(event) {
	if (!event || typeof event !== "object") return "";
	const record = /** @type {Record<string, unknown>} */ (event);
	if (typeof record.text === "string" && record.text) {
		return `${record.text}\n`;
	}
	if (typeof record.content === "string" && record.content) {
		return `${record.content}\n`;
	}
	if (typeof record.delta === "string" && record.delta) {
		return record.delta;
	}
	if (record.message && typeof record.message === "object") {
		const message = /** @type {Record<string, unknown>} */ (record.message);
		if (typeof message.content === "string" && message.content) {
			return `${message.content}\n`;
		}
	}
	return "";
}

/**
 * @param {object} config
 */
function resolveThinkingLevel(config) {
	const level = config.agents?.worker?.thinking;
	if (level === "off" || level === "low" || level === "medium" || level === "high") {
		return level;
	}
	return "high";
}

/**
 * Start an in-process agent session worker compatible with worker-host polling.
 *
 * @param {object} params
 * @param {string} params.worktreePath
 * @param {string} params.taskFolder
 * @param {object} [params.config]
 * @param {string[]} [params.taskFileScope]
 * @param {import("../config/worker-context.mjs").WorkerRulesJournalContext} [params.journal]
 * @param {number} [params.timeoutMs] Overall worker wall clock; enforced by the host poll loop, same as the subprocess path where `spawnWorkerChild` ignores it (SP-1019).
 * @param {number} [params.piTimeoutMs] Per-pi-call budget; applied in-process as `SPINE_WORKER_PI_TIMEOUT_MS` with parent-env override winning, mirroring `buildWorkerChildEnv` (SP-1019).
 * @param {Record<string, string>} [params.extraEnv] Extra worker env (matrix/quota identity); applied to `process.env` for the worker lifetime and restored on settle (SP-1019).
 * @param {object} [deps]
 */
export function startAgentSessionWorker(
	{ worktreePath, taskFolder, config = {}, taskFileScope = [], journal, projectRoot, timeoutMs: _timeoutMs, piTimeoutMs, extraEnv },
	deps = {},
) {
	const donePath = path.join(taskFolder, ".DONE");
	const state = {
		exitCode: /** @type {number | null} */ (null),
		output: "",
		transcript: "",
		session: /** @type {{ abort?: () => Promise<void>; dispose?: () => void; subscribe?: (fn: (event: unknown) => void) => () => void } | null} */ (
			null
		),
		aborted: false,
	};

	const piSpineRoot = resolvePiSpineRoot(config, projectRoot ?? process.cwd());
	process.env.PI_SPINE_ROOT = piSpineRoot;

	// SP-1020 (#317): per-lane identity context. journal is lane-scoped (built
	// by spawnWorkerHandle from per-lane fields); taskId falls back to the task
	// folder name, never to ambient env, so concurrent lanes cannot share
	// identity. Everything the worker runs happens inside this context.
	const laneContext = createLaneContext({
		taskFolder,
		worktreePath,
		taskId:
			journal?.taskId ??
			path.basename(taskFolder).match(/^([A-Z]+-\d+)/)?.[1] ??
			"unknown",
		laneNumber: journal?.laneNumber,
		laneCorrelationId: journal?.correlationId,
		laneId: journal?.laneId,
		projectRoot: journal?.projectRoot ?? projectRoot,
		batchId: journal?.batchId,
	});

	// SP-1019 (#317): the runner shares the host process, so the env fields the
	// subprocess path bakes into the child env are applied to `process.env` here
	// with `buildWorkerChildEnv` semantics — parent `SPINE_WORKER_PI_TIMEOUT_MS`
	// wins over piTimeoutMs, explicit extras are assigned last so they win — and
	// restored to their prior values when the worker settles so nothing leaks
	// into later tasks in the same engine process.
	/** @type {string[]} */
	const touchedEnvKeys = [];
	/** @type {Record<string, string | undefined>} */
	const priorEnvValues = {};
	const setWorkerEnv = (/** @type {string} */ key, /** @type {unknown} */ value) => {
		if (!(key in priorEnvValues)) {
			touchedEnvKeys.push(key);
			priorEnvValues[key] = process.env[key];
		}
		process.env[key] = /** @type {string} */ (/** @type {unknown} */ (value));
	};
	if (piTimeoutMs != null && Number.isFinite(piTimeoutMs) && piTimeoutMs > 0) {
		setWorkerEnv(
			"SPINE_WORKER_PI_TIMEOUT_MS",
			String(process.env.SPINE_WORKER_PI_TIMEOUT_MS ?? piTimeoutMs),
		);
	}
	if (extraEnv && typeof extraEnv === "object") {
		for (const key of Object.keys(extraEnv)) {
			setWorkerEnv(key, extraEnv[key]);
		}
	}
	const restoreWorkerEnv = () => {
		for (const key of touchedEnvKeys) {
			const prior = priorEnvValues[key];
			if (prior === undefined) {
				delete process.env[key];
			} else {
				process.env[key] = prior;
			}
		}
	};

	const liveLogWriter = createWorkerLiveLogWriter({
		projectRoot: laneContext.projectRoot,
		batchId: laneContext.batchId,
		laneNumber: laneContext.laneNumber,
		taskId: laneContext.taskId,
		config,
	});
	let lastFlushedTranscriptLength = 0;
	/** @type {ReturnType<typeof setInterval> | null} */
	let liveLogFlushTimer = null;

	const flushTranscriptToLiveLog = () => {
		if (!liveLogWriter) return;
		const delta = state.transcript.slice(lastFlushedTranscriptLength);
		if (!delta) return;
		liveLogWriter.append(delta);
		lastFlushedTranscriptLength = state.transcript.length;
	};

	if (liveLogWriter) {
		liveLogFlushTimer = setInterval(flushTranscriptToLiveLog, LIVE_LOG_FLUSH_INTERVAL_MS);
	}

	const donePromise = (async () => {
		try {
			// SP-1020 (#317): the whole worker lifetime runs inside the lane's
			// AsyncLocalStorage context, so every spine tool execution driven by
			// the prompt loop (stub sessions included) resolves lane identity from
			// this context instead of the shared process.env.
			await runWithLaneContext(laneContext, async () => {
				const createAgentSession = await loadCreateAgentSession(deps);
				const promptText = await buildAgentSessionWorkerPrompt({
					worktreePath,
					taskFolder,
					config,
					taskFileScope,
					journal,
				});
				const thinkingLevel = resolveThinkingLevel(config);

				/** @type {Record<string, unknown>} */
				const sessionOptions = {
					cwd: worktreePath,
					thinkingLevel,
				};

				if (deps.sessionManager) {
					sessionOptions.sessionManager = deps.sessionManager;
				} else if (
					process.env.SPINE_AGENT_SESSION_STUB === "1" ||
					process.env.SPINE_WORKER_STUB === "1" ||
					process.env.SPINE_WORKER_STUB === "true"
				) {
					// SP-1020: stub sessions resolve task identity from the lane
					// context — no SPINE_TASK_FOLDER env write (shared env would
					// mis-attribute concurrent lanes).
				} else {
					const pi = await import("@earendil-works/pi-coding-agent");
					sessionOptions.sessionManager = pi.SessionManager.inMemory();
					// SP-1020: register lane-bound copies of the spine worker tools
					// for this session. pi merges customTools after extension tools
					// into a name-keyed registry, so these override any
					// extension-registered copies. Gated on runtime TS support
					// (strip-types is default only from Node 23.6; engines allows
					// 22.19): without it the extension-loaded context-aware tools
					// still run inside the lane context above.
					if (process.features.typescript) {
						const { bindSpineWorkerToolsToLaneContext } = await import(
							"../../extensions/spine/worker-tools.ts"
						);
						sessionOptions.customTools = bindSpineWorkerToolsToLaneContext(laneContext);
					}
				}

				const { session } = await createAgentSession(sessionOptions);
				state.session = session;

				// Agent sessions do not expose a subprocess stdout/stderr stream; append
				// streamed assistant/tool text when subscribe is available (pi-coding-agent).
				let unsubscribe = () => {};
				if (typeof session.subscribe === "function") {
					unsubscribe = session.subscribe((event) => {
						const chunk = formatAgentSessionEvent(event);
						if (chunk) state.transcript += chunk;
					});
				}

				try {
					await session.prompt(promptText);
				} finally {
					unsubscribe();
				}

				if (state.aborted) {
					state.exitCode = 130;
					state.output = appendAgentSessionOutput(state, "agent session aborted");
					return;
				}

				if (!fs.existsSync(donePath)) {
					state.exitCode = 1;
					state.output = appendAgentSessionOutput(
						state,
						"agent session finished but .DONE was not created",
					);
					return;
				}

				state.exitCode = 0;
				state.output = state.transcript.trim();
			});
		} catch (err) {
			state.exitCode = 1;
			state.output = appendAgentSessionOutput(
				state,
				err instanceof Error ? err.message : String(err),
			);
		} finally {
			restoreWorkerEnv();
			if (liveLogFlushTimer) {
				clearInterval(liveLogFlushTimer);
				liveLogFlushTimer = null;
			}
			flushTranscriptToLiveLog();
			state.session?.dispose?.();
			state.session = null;
		}
	})();

	return {
		pid: process.pid,
		get exitCode() {
			return state.exitCode;
		},
		kill: (signal) => {
			state.aborted = true;
			if (signal === "SIGKILL") {
				state.exitCode = 137;
			}
			const session = state.session;
			if (session?.abort) {
				void session.abort().catch((err) => {
					// SP-1020: attribute abort failures via the lane context, not the
					// shared process.env (concurrent lanes would mis-attribute).
					const root =
						laneContext.projectRoot ?? projectRoot ?? process.cwd();
					const batchId = laneContext.batchId;
					if (batchId) {
						appendJournalEvent(root, batchId, "lane.worker_abort_failed", {
							taskId: laneContext.taskId,
							laneNumber: laneContext.laneNumber,
							error: err instanceof Error ? err.message : String(err),
						});
					}
				});
			}
		},
		wait: async () => {
			await donePromise;
			return { exitCode: state.exitCode ?? 1, output: state.output };
		},
	};
}
