/**
 * Shared tri-state result for gate and reconcile checks (SP-929 / #361).
 *
 * `unknown` means the check could not run. It is neither a pass nor a fail and
 * must fail closed: only an explicit `pass` result is passing or gate-clearing.
 */

/** @typedef {"pass" | "fail" | "unknown"} CheckStatus */

/**
 * @typedef {object} CheckResult
 * @property {CheckStatus} status
 * @property {string} [error]
 * @property {Record<string, unknown>} [detail]
 */

/**
 * @param {unknown} error
 * @returns {string}
 */
function errorMessage(error) {
	if (error instanceof Error) return error.message;
	return typeof error === "string" ? error : String(error);
}

/**
 * @param {Record<string, unknown>} [detail]
 * @returns {CheckResult}
 */
export function pass(detail) {
	return Object.freeze({
		status: "pass",
		...(detail === undefined ? {} : { detail }),
	});
}

/**
 * @param {unknown} [error] Optional failure reason; Error instances are serialized by message.
 * @param {Record<string, unknown>} [detail]
 * @returns {CheckResult}
 */
export function fail(error, detail) {
	return Object.freeze({
		status: "fail",
		...(error === undefined || error === null ? {} : { error: errorMessage(error) }),
		...(detail === undefined ? {} : { detail }),
	});
}

/**
 * @param {unknown} error Underlying check error; required so `unknown` cannot lose its cause.
 * @param {Record<string, unknown>} [detail]
 * @returns {CheckResult}
 */
export function unknown(error, detail) {
	if (error === undefined || error === null) {
		throw new TypeError("Unknown check results require a non-empty error");
	}
	const message = errorMessage(error);
	if (message.trim() === "") {
		throw new TypeError("Unknown check results require a non-empty error");
	}
	return Object.freeze({
		status: "unknown",
		error: message,
		...(detail === undefined ? {} : { detail }),
	});
}

/**
 * Only an explicit pass is passing. Missing or malformed results fail closed.
 *
 * @param {unknown} result
 * @returns {result is CheckResult & { status: "pass" }}
 */
export function isPassing(result) {
	return (
		typeof result === "object" &&
		result !== null &&
		/** @type {{ status?: unknown }} */ (result).status === "pass"
	);
}

/**
 * Fail, unknown, and malformed results all block gate auto-approval.
 *
 * @param {unknown} result
 * @returns {boolean}
 */
export function blocksGate(result) {
	return !isPassing(result);
}
