// @ts-nocheck
/**
 * contract.mode config validation (SP-142, handoff §3.1).
 */

/** @type {readonly string[]} */
export const CONTRACT_MODES = Object.freeze(["required", "optional", "legacy"]);

/** Bounds for `contract.testTimeoutMs` (#369): 1 second to 4 hours. */
export const CONTRACT_TEST_TIMEOUT_MIN_MS = 1000;
export const CONTRACT_TEST_TIMEOUT_MAX_MS = 4 * 60 * 60 * 1000;

/**
 * Bounds for `contract.reviewTimeoutMs` (SP-845): same envelope as the test
 * timeout, but a 20-minute default because review runs once with no retries.
 */
export const CONTRACT_REVIEW_TIMEOUT_MIN_MS = CONTRACT_TEST_TIMEOUT_MIN_MS;
export const CONTRACT_REVIEW_TIMEOUT_MAX_MS = CONTRACT_TEST_TIMEOUT_MAX_MS;
export const CONTRACT_REVIEW_TIMEOUT_DEFAULT_MS = 20 * 60 * 1000;

/** Policies for `contract.reviewPolicy` (SP-845). */
export const CONTRACT_REVIEW_POLICIES = Object.freeze(["blocking", "advisory"]);

/**
 * Policies for `contract.enforceFileScope` (SP-953 / #360, partial).
 * Optional File Scope allow-list enforcement for paths **added** on the lane:
 * `warn` records added out-of-scope paths without failing the contract,
 * `fail` fails contract verification. Unset keeps today's behavior (off).
 */
export const CONTRACT_ENFORCE_FILE_SCOPE_POLICIES = Object.freeze(["warn", "fail"]);

/**
 * @param {unknown} config
 * @returns {{ code: string, message: string, suggestedCommand: string } | null}
 */
export function validateContractConfig(config) {
	if (config?.contract == null) {
		return null;
	}

	const contract = config.contract;
	if (typeof contract !== "object" || contract === null || Array.isArray(contract)) {
		return {
			code: "CONFIG_CONTRACT_INVALID",
			message: "contract must be an object when set",
			suggestedCommand: "spine init --force",
		};
	}

	if (contract.mode != null) {
		if (typeof contract.mode !== "string" || !CONTRACT_MODES.includes(contract.mode)) {
			return {
				code: "CONFIG_CONTRACT_MODE_INVALID",
				message: `contract.mode must be one of: ${CONTRACT_MODES.join(", ")}`,
				suggestedCommand: "spine settings set contract.mode required",
			};
		}
	}

	if (contract.testRetries != null) {
		if (typeof contract.testRetries !== "number" || !Number.isInteger(contract.testRetries) || contract.testRetries < 0) {
			return {
				code: "CONFIG_CONTRACT_TEST_RETRIES_INVALID",
				message: "contract.testRetries must be a non-negative integer when set",
				suggestedCommand: "spine settings set contract.testRetries 1",
			};
		}
	}

	if (contract.testTimeoutMs != null) {
		const timeoutMs = contract.testTimeoutMs;
		const isValid =
			typeof timeoutMs === "number" &&
			Number.isInteger(timeoutMs) &&
			timeoutMs >= CONTRACT_TEST_TIMEOUT_MIN_MS &&
			timeoutMs <= CONTRACT_TEST_TIMEOUT_MAX_MS;
		if (!isValid) {
			return {
				code: "CONFIG_CONTRACT_TEST_TIMEOUT_INVALID",
				message: `contract.testTimeoutMs must be an integer between ${CONTRACT_TEST_TIMEOUT_MIN_MS} and ${CONTRACT_TEST_TIMEOUT_MAX_MS} when set`,
				suggestedCommand: "spine settings set contract.testTimeoutMs 1200000",
			};
		}
	}

	if (contract.reviewTimeoutMs != null) {
		const reviewTimeoutMs = contract.reviewTimeoutMs;
		const isValidReviewTimeout =
			typeof reviewTimeoutMs === "number" &&
			Number.isInteger(reviewTimeoutMs) &&
			reviewTimeoutMs >= CONTRACT_REVIEW_TIMEOUT_MIN_MS &&
			reviewTimeoutMs <= CONTRACT_REVIEW_TIMEOUT_MAX_MS;
		if (!isValidReviewTimeout) {
			return {
				code: "CONFIG_CONTRACT_REVIEW_TIMEOUT_INVALID",
				message: `contract.reviewTimeoutMs must be an integer between ${CONTRACT_REVIEW_TIMEOUT_MIN_MS} and ${CONTRACT_REVIEW_TIMEOUT_MAX_MS} when set`,
				suggestedCommand: "spine settings set contract.reviewTimeoutMs 1200000",
			};
		}
	}

	if (contract.reviewPolicy != null) {
		if (
			typeof contract.reviewPolicy !== "string" ||
			!CONTRACT_REVIEW_POLICIES.includes(contract.reviewPolicy)
		) {
			return {
				code: "CONFIG_CONTRACT_REVIEW_POLICY_INVALID",
				message: `contract.reviewPolicy must be one of: ${CONTRACT_REVIEW_POLICIES.join(", ")}`,
				suggestedCommand: "spine settings set contract.reviewPolicy blocking",
			};
		}
	}

	if (contract.enforceFileScope != null) {
		if (
			typeof contract.enforceFileScope !== "string" ||
			!CONTRACT_ENFORCE_FILE_SCOPE_POLICIES.includes(contract.enforceFileScope)
		) {
			return {
				code: "CONFIG_CONTRACT_ENFORCE_FILE_SCOPE_INVALID",
				message: `contract.enforceFileScope must be one of: ${CONTRACT_ENFORCE_FILE_SCOPE_POLICIES.join(", ")}`,
				suggestedCommand: "spine settings set contract.enforceFileScope warn",
			};
		}
	}

	if (contract.legacyTaskIdPrefixes != null) {
		if (!Array.isArray(contract.legacyTaskIdPrefixes)) {
			return {
				code: "CONFIG_CONTRACT_LEGACY_INVALID",
				message: "contract.legacyTaskIdPrefixes must be an array of strings when set",
				suggestedCommand: "spine settings set contract.legacyTaskIdPrefixes '[\"TP-\"]'",
			};
		}
		for (const entry of contract.legacyTaskIdPrefixes) {
			if (typeof entry !== "string" || !entry.trim()) {
				return {
					code: "CONFIG_CONTRACT_LEGACY_INVALID",
					message: "contract.legacyTaskIdPrefixes entries must be non-empty strings",
					suggestedCommand: "spine settings set contract.legacyTaskIdPrefixes '[\"TP-\"]'",
				};
			}
		}
	}

	return null;
}
