/**
 * Per-lane tool context for in-process agentSession workers (SP-1020, #317).
 *
 * In-process lanes share one `process.env`, so worker tools that read lane
 * identity from env mis-attribute progress, reviews, and gate requests when
 * lanes run concurrently. This module provides an `AsyncLocalStorage` context
 * that the engine populates per lane; shared tool runners (report progress,
 * review step, request gate) resolve identity from it first and fall back to
 * the legacy env reads for the subprocess path, where no in-process context
 * exists.
 *
 * Leaf module: only `node:async_hooks`, no spine imports — safe to load from
 * `bin/*` and `extensions/spine/worker-tools.ts` without cycles.
 */

import { AsyncLocalStorage } from "node:async_hooks";

/**
 * @typedef {object} LaneContext
 * @property {string} [taskFolder] Lane task packet folder (`SPINE_TASK_FOLDER`).
 * @property {string} [worktreePath] Lane worktree (`SPINE_WORKTREE`).
 * @property {string} [taskId] Lane task id (`SPINE_TASK_ID`).
 * @property {number} [laneNumber] Lane number (`SPINE_LANE_NUMBER`).
 * @property {string} [laneId] Lane id (`SPINE_LANE_ID`).
 * @property {string} [laneCorrelationId] Lane correlation id (`SPINE_LANE_CORRELATION_ID`).
 * @property {string} [projectRoot] Batch project root (`SPINE_PROJECT_ROOT`).
 * @property {string} [batchId] Batch id (`SPINE_BATCH_ID`).
 */

/** @type {AsyncLocalStorage<LaneContext>} */
const laneContextStorage = new AsyncLocalStorage();

/**
 * Build an immutable lane context from engine-side lane fields.
 *
 * @param {Partial<LaneContext>} [params]
 * @returns {LaneContext}
 */
export function createLaneContext(params = {}) {
	return Object.freeze({
		taskFolder: params.taskFolder,
		worktreePath: params.worktreePath,
		taskId: params.taskId,
		laneNumber: params.laneNumber,
		laneId: params.laneId,
		laneCorrelationId: params.laneCorrelationId,
		projectRoot: params.projectRoot,
		batchId: params.batchId,
	});
}

/**
 * Run `fn` with `context` as the current lane context. Async chains started
 * inside `fn` (awaits, tool executions driven by the prompt loop) observe the
 * same context via {@link getLaneContext}.
 *
 * @template T
 * @param {LaneContext} context
 * @param {() => T} fn
 * @returns {T}
 */
export function runWithLaneContext(context, fn) {
	return laneContextStorage.run(context, fn);
}

/**
 * Current lane context, or undefined outside `runWithLaneContext` (e.g. the
 * subprocess worker path, which keeps reading `process.env`).
 *
 * @returns {LaneContext | undefined}
 */
export function getLaneContext() {
	return laneContextStorage.getStore();
}

/**
 * Env-var name → lane context field. Keeps resolution call sites declarative:
 * `laneContextValue("SPINE_TASK_FOLDER") ?? process.env.SPINE_TASK_FOLDER`.
 *
 * @type {Record<string, keyof LaneContext>}
 */
const LANE_CONTEXT_ENV_KEYS = {
	SPINE_TASK_FOLDER: "taskFolder",
	SPINE_WORKTREE: "worktreePath",
	SPINE_TASK_ID: "taskId",
	SPINE_LANE_NUMBER: "laneNumber",
	SPINE_LANE_ID: "laneId",
	SPINE_LANE_CORRELATION_ID: "laneCorrelationId",
	SPINE_PROJECT_ROOT: "projectRoot",
	SPINE_BATCH_ID: "batchId",
};

/**
 * Resolve the lane-context value for a `SPINE_*` env-var name. Returns
 * undefined when the name is unmapped or the field is unset, so callers fall
 * through to their legacy env read.
 *
 * @param {string} envName
 * @returns {string | number | undefined}
 */
export function laneContextValue(envName) {
	const key = LANE_CONTEXT_ENV_KEYS[envName];
	if (!key) return undefined;
	return getLaneContext()?.[key];
}
