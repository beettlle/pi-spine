/**
 * Tracker issue-state resolver (SP-995, partial #469).
 *
 * Answers "is tracker issue N open or closed?" for the external-gate
 * resolver (SP-986) and plan/dispatch wiring (SP-987). Every failure path
 * fails closed: spawn error, timeout, non-zero `gh` exit, bad JSON, an
 * unsupported provider, or an invalid ref all return `state: "unknown"`
 * with an `error` string — never `"closed"`. GitHub lookups go through
 * `gh issue view <N> --json state` via the injectable `runGh` (default
 * `defaultRunGh`: array args, no shell). Results are memoized per resolved
 * `provider:number` for the resolver's lifetime, so a plan issues at most
 * one `gh` call per issue. GitLab and other providers are #468, not built.
 */

import { defaultRunGh } from "./providers/github.mjs";
import { INTEGRATIONS_DEFAULTS } from "../../config/defaults.mjs";

/**
 * @typedef {object} IssueRef
 * @property {string | null} provider Forge provider; `null` resolves to
 *   `config.integrations.issues.provider` (default `"github"`).
 * @property {number} number Issue number (positive integer).
 */

/**
 * @typedef {object} IssueState
 * @property {"open" | "closed" | "unknown"} state `unknown` on every
 *   failure — callers must treat it as "cannot decide" and fail closed.
 * @property {string} [error] Failure detail; present iff state is `unknown`.
 */

/**
 * @typedef {import("./providers/github.mjs").GhRunResult} GhRunResult
 */

/**
 * @typedef {(projectRoot: string, args: string[]) => GhRunResult} RunGh
 */

/**
 * Extract the failure text from a failed `runGh` result: prefer the spawn
 * error message (missing binary, timeout kill), then trimmed stderr
 * (non-zero exit), then a generic exit-status fallback.
 *
 * @param {GhRunResult} result
 * @returns {string}
 */
function ghFailureText(result) {
	if (result.error != null) {
		return result.error.message !== "" ? result.error.message : String(result.error);
	}
	const stderr = typeof result.stderr === "string" ? result.stderr.trim() : "";
	if (stderr !== "") return stderr;
	return `gh exited with status ${result.status ?? "null"}`;
}

/**
 * Resolve one ref without memoization. Order: validate the ref shape,
 * then the provider, then call `gh` — the first two never spawn `gh`.
 *
 * @param {IssueRef} ref
 * @param {string} providerName Resolved provider name.
 * @param {string} projectRoot
 * @param {RunGh} runGh
 * @returns {IssueState}
 */
function resolveRefOnce(ref, providerName, projectRoot, runGh) {
	if (!Number.isInteger(ref.number) || ref.number <= 0) {
		return { state: "unknown", error: "invalid_ref" };
	}
	if (providerName !== "github") {
		// GitLab et al. are #468 — fail closed without calling `gh`.
		return { state: "unknown", error: `provider_unsupported:${providerName}` };
	}
	const result = runGh(projectRoot, [
		"issue",
		"view",
		String(ref.number),
		"--json",
		"state",
	]);
	if (result.error != null || result.status !== 0) {
		return { state: "unknown", error: ghFailureText(result) };
	}
	/** @type {any} */
	let parsed;
	try {
		parsed = JSON.parse(typeof result.stdout === "string" ? result.stdout : "");
	} catch (err) {
		return {
			state: "unknown",
			error: `bad_json: ${err instanceof Error ? err.message : String(err)}`,
		};
	}
	const rawState = typeof parsed?.state === "string" ? parsed.state.trim() : "";
	if (rawState === "OPEN") return { state: "open" };
	if (rawState === "CLOSED") return { state: "closed" };
	return { state: "unknown", error: `unexpected_state:${rawState}` };
}

/**
 * Create a memoized issue-state resolver.
 *
 * @param {object} params
 * @param {string} params.projectRoot Repo root passed to `runGh` as cwd.
 * @param {Record<string, any> | null | undefined} params.config Effective
 *   spine config; `config.integrations.issues.provider` supplies the
 *   default provider (missing/unset falls back to `INTEGRATIONS_DEFAULTS`).
 * @param {RunGh} [params.runGh] Injectable `gh` runner (tests stub this);
 *   defaults to `defaultRunGh`.
 * @returns {(ref: IssueRef) => IssueState} Synchronous resolver, memoized
 *   per resolved `provider:number` for the resolver's lifetime (including
 *   `unknown` results, so one plan never re-calls `gh` for the same issue).
 */
export function createIssueStateResolver({ projectRoot, config, runGh = defaultRunGh }) {
	const configuredProvider = config?.integrations?.issues?.provider;
	const defaultProvider =
		configuredProvider != null
			? String(configuredProvider)
			: INTEGRATIONS_DEFAULTS.issues.provider;
	const run = runGh ?? defaultRunGh;
	/** @type {Map<string, IssueState>} */
	const memo = new Map();

	/**
	 * @param {IssueRef} ref
	 * @returns {IssueState}
	 */
	return function resolveIssueState(ref) {
		const providerName = ref?.provider != null ? String(ref.provider) : defaultProvider;
		const key = `${providerName}:${String(ref?.number)}`;
		const cached = memo.get(key);
		if (cached !== undefined) return cached;
		const resolved = Object.freeze(resolveRefOnce(ref ?? { provider: null, number: Number.NaN }, providerName, projectRoot, run));
		memo.set(key, resolved);
		return resolved;
	};
}
