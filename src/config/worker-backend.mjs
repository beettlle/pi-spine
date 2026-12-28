// @ts-nocheck
/**
 * Lane worker execution backend (TP-050).
 * @see docs/adoption/create-agent-session-spike.md
 */

import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

/** @typedef {"subprocess" | "agentSession"} WorkerBackend */

export const WORKER_BACKENDS = Object.freeze(["subprocess", "agentSession"]);

export const DEFAULT_WORKER_BACKEND = /** @type {const} */ ("subprocess");

/** Doctor check label — subprocess is the production default (FR-SHIP-09 / SP-219). */
export const WORKER_BACKEND_DOCTOR_LABEL = "worker backend (lanes.workerBackend)";

const SUBPROCESS_DETAIL =
	"subprocess — pi -p via spine-worker-runner (production default per FR-SHIP-09)";

/**
 * @param {unknown} value
 * @returns {value is WorkerBackend}
 */
export function isWorkerBackend(value) {
	return typeof value === "string" && WORKER_BACKENDS.includes(value);
}

/**
 * Resolve effective worker backend from spine config.
 * Missing or invalid values fall back to subprocess (safe default).
 *
 * @param {object} [config]
 * @returns {WorkerBackend}
 */
export function resolveWorkerBackend(config = {}) {
	const raw = config.lanes?.workerBackend;
	if (raw == null || raw === "") {
		return DEFAULT_WORKER_BACKEND;
	}
	if (isWorkerBackend(raw)) {
		return raw;
	}
	return DEFAULT_WORKER_BACKEND;
}

/**
 * Resolve the pi-coding-agent peer URL, or throw when it is not installed.
 *
 * `import.meta.resolve` is tried first because the peer is ESM-only (its exports
 * map has no `require` condition, so plain `require.resolve` throws
 * ERR_PACKAGE_PATH_NOT_EXPORTED even for an installed package); the CJS probe
 * stays as a fallback for hypothetical CJS-only peers.
 *
 * @returns {string} Resolved module URL.
 * @throws {Error} When the peer is not installed.
 */
function resolvePiCodingAgentPeer() {
	try {
		return import.meta.resolve("@earendil-works/pi-coding-agent");
	} catch (importError) {
		try {
			return require.resolve("@earendil-works/pi-coding-agent");
		} catch {
			throw importError;
		}
	}
}

/**
 * Fail-closed suggestion for isolation-guard rejections (SP-1008). Switching to
 * subprocess fixes every guard cause; the remaining gap — matrix `extraEnv` via
 * shared `process.env` — is narrowed by SP-1020's per-lane tool context (#317).
 */
export const AGENT_SESSION_FAIL_CLOSED_COMMAND =
	"spine settings set lanes.workerBackend subprocess";

/**
 * Isolation-guard issues for the opt-in agentSession backend (SP-1008, #317).
 *
 * SP-1020 landed per-lane tool context (AsyncLocalStorage + per-session
 * `customTools`), so multi-lane agentSession runs (`maxParallel > 1`) are no
 * longer rejected: worker tools attribute progress, reviews, and gates per
 * lane instead of via shared `process.env`.
 *
 * The remaining gap is matrix task packets: matrix rows inject `SPINE_MATRIX_*`
 * `extraEnv` (#229), which the in-process runner applies to the shared
 * `process.env` for the worker lifetime (SP-1019 parity the subprocess path
 * relies on). That is only safe while matrix sub-lanes do not overlap, so it
 * still fails closed.
 *
 * Pure — no fs or peer resolution; deterministic for tests.
 *
 * @param {object} [_config] Spine config; unused since the SP-1020 multi-lane
 *   lift, kept for call-shape stability with the doctor wiring.
 * @param {{ matrixExtraEnvRequired?: boolean }} [options]
 * @returns {string[]} Empty when the agentSession run shape is safe.
 */
export function agentSessionIsolationIssues(_config = {}, options = {}) {
	/** @type {string[]} */
	const issues = [];
	if (options.matrixExtraEnvRequired === true) {
		issues.push(
			"matrix task packets present: matrix rows inject SPINE_MATRIX_* extraEnv through the shared process.env, which is not isolated between concurrent in-process lanes (#317)",
		);
	}
	return issues;
}

/**
 * Doctor/preflight check for lanes.workerBackend.
 * Subprocess is the default; agentSession is opt-in and requires the pi-coding-agent peer.
 * SP-1008: agentSession fails closed when it cannot isolate lanes. SP-1020's
 * per-lane tool context lifted the multi-lane (`maxParallel > 1`) cause; the
 * remaining cause is matrix packets that require `extraEnv`
 * (options.matrixExtraEnvRequired, detected by the doctor wiring).
 *
 * @param {object} [config]
 * @param {{ matrixExtraEnvRequired?: boolean }} [options]
 */
export function buildWorkerBackendDoctorCheck(config = {}, options = {}) {
	const backend = resolveWorkerBackend(config);
	const configuredRaw = config.lanes?.workerBackend;

	if (backend !== "agentSession") {
		const unset = configuredRaw == null || configuredRaw === "";
		return {
			label: WORKER_BACKEND_DOCTOR_LABEL,
			ok: true,
			detail: unset ? `${SUBPROCESS_DETAIL}; config unset (falls back to default)` : SUBPROCESS_DETAIL,
		};
	}

	/** @type {string[]} */
	const isolationIssues = agentSessionIsolationIssues(config, options);
	const issues = [...isolationIssues];
	try {
		resolvePiCodingAgentPeer();
	} catch {
		issues.push("@earendil-works/pi-coding-agent not installed");
	}

	if (issues.length === 0) {
		return {
			label: WORKER_BACKEND_DOCTOR_LABEL,
			ok: true,
			warning: true,
			detail:
				"agentSession (opt-in) — pi-coding-agent peer available; subprocess remains default until land-loop dogfood passes",
			suggestedCommand: "./scripts/stub-free-dogfood.sh --agent-session",
		};
	}

	const isolationBlocked = isolationIssues.length > 0;
	return {
		label: WORKER_BACKEND_DOCTOR_LABEL,
		ok: false,
		detail: `agentSession (opt-in): ${issues.join("; ")}`,
		suggestedCommand: isolationBlocked
			? AGENT_SESSION_FAIL_CLOSED_COMMAND
			: "npm install @earendil-works/pi-coding-agent",
	};
}

/** @deprecated Use buildWorkerBackendDoctorCheck */
export const buildAgentSessionDoctorCheck = buildWorkerBackendDoctorCheck;

/**
 * Validate optional lanes.workerBackend for spine-config schema.
 *
 * @param {object} config
 * @returns {{ code: string, message: string, suggestedCommand: string } | null}
 */
export function validateWorkerBackendConfig(config) {
	const raw = config.lanes?.workerBackend;
	if (raw == null || raw === "") {
		return null;
	}
	if (isWorkerBackend(raw)) {
		return null;
	}
	return {
		code: "CONFIG_WORKER_BACKEND_INVALID",
		message: `lanes.workerBackend must be one of: ${WORKER_BACKENDS.join(", ")}`,
		suggestedCommand: "spine settings set lanes.workerBackend subprocess",
	};
}
