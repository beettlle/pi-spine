/**
 * Optional File Scope allow-list enforcement for contract verification
 * (SP-953 / #360, partial).
 *
 * `contract.enforceFileScope` is off by default. When set to `warn` or `fail`,
 * contract verification inspects the lane paths **added** (git status A —
 * brand-new files, not modifications of pre-existing files) and flags every
 * added path that does not match the task's declared `## File Scope` section:
 *
 * - `warn` records the extras in the check list without failing the contract.
 * - `fail` produces a failing check, so contract verification fails.
 * - Unset keeps today's behavior: no added-path inspection at all.
 *
 * Fail-closed (SP-951 / #361 pattern): when the added-path change list or the
 * declared File Scope cannot be collected (failed/timed-out git probe,
 * unreadable PROMPT.md), the enforcement check fails in both modes —
 * "could not inspect" never passes as "inspected, nothing to record".
 */

import fs from "node:fs";
import path from "node:path";
import { parsePrompt, isRefusedContractMetacharCommand } from "../tasks/packet/parse-prompt.mjs";
import { matchesContractPattern } from "./contract-parse.mjs";
import { pass as passCheckResult, unknown as unknownCheckResult } from "./check-result.mjs";
import { runShellCommandAsync } from "./contract-spawn.mjs";

/** Default stdout/stderr capture limit for added-path git probes. */
export const FILE_SCOPE_ENFORCEMENT_MAX_BUFFER = 10 * 1024 * 1024;

/** Wall-clock cap for each added-path git probe — a wedged git must never block lanes (#305). */
export const FILE_SCOPE_ENFORCEMENT_PROBE_TIMEOUT_MS = 30 * 1000;

/**
 * Resolve the runtime enforcement mode from the `contract` config section.
 * Returns `"warn"`, `"fail"`, or `null` (off). Only the exact strings enable
 * enforcement — unset/empty/other values keep today's behavior. Invalid values
 * are rejected at config load (`CONFIG_CONTRACT_ENFORCE_FILE_SCOPE_INVALID`);
 * this resolver stays neutral-off so legacy configs that skipped validation
 * never silently enable enforcement.
 *
 * @param {{ enforceFileScope?: unknown }} [contractConfig]
 * @returns {"warn" | "fail" | null}
 */
export function resolveFileScopeEnforcementMode(contractConfig = undefined) {
	const value = contractConfig?.enforceFileScope;
	if (value === "warn" || value === "fail") {
		return value;
	}
	return null;
}

/**
 * Read the task's declared File Scope paths from PROMPT.md in `taskFolder`
 * (`## File Scope` bullet paths, parsed by the same parser as the packet
 * validator). Tri-state CheckResult: `unknown` when the packet cannot be read.
 *
 * @param {string | undefined} taskFolder Task folder path containing PROMPT.md.
 * @returns {import("./check-result.mjs").CheckResult} pass detail carries `{ paths: string[] }`.
 */
export function readDeclaredFileScopePaths(taskFolder) {
	if (!taskFolder || String(taskFolder).trim() === "") {
		return unknownCheckResult("no task folder provided — declared File Scope unavailable", {
			site: "file-scope-declared",
		});
	}
	const promptPath = path.join(taskFolder, "PROMPT.md");
	let markdown;
	try {
		markdown = fs.readFileSync(promptPath, "utf-8");
	} catch (error) {
		return unknownCheckResult(
			`PROMPT.md unreadable at ${promptPath}: ${error instanceof Error ? error.message : String(error)}`,
			{ site: "file-scope-declared" },
		);
	}
	const paths = parsePrompt(markdown).fileScope ?? [];
	return passCheckResult({ site: "file-scope-declared", paths });
}

/**
 * Collect the lane paths **added** since the verification base (git status A).
 * Committed additions come from the scoped range (`sinceCommit..HEAD`, or
 * `baseBranch...HEAD` when no resume anchor exists); staged or unstaged
 * additions come from `git diff --name-only --diff-filter=A HEAD`. Files only
 * *modified* (M) or deleted (D) are excluded — enforcement targets newly
 * added paths only.
 *
 * Tri-state CheckResult (SP-951): a failed, refused, or timed-out probe is
 * `unknown`, never a silent empty list — callers must fail closed on unknown.
 *
 * @param {string} worktreePath
 * @param {string} [baseBranch]
 * @param {string} [sinceCommit] When set, scope committed additions to `sinceCommit..HEAD`.
 * @param {{ maxBuffer?: number, timeoutMs?: number }} [options]
 * @returns {Promise<import("./check-result.mjs").CheckResult>} pass detail carries `{ paths: string[] }`.
 */
export async function listAddedLanePaths(worktreePath, baseBranch = "main", sinceCommit = undefined, options = {}) {
	const scopedSince = String(sinceCommit ?? "").trim();
	const committedRange = scopedSince.length > 0 ? `${scopedSince}..HEAD` : `${baseBranch}...HEAD`;
	const probes = [
		["committed", `git diff --name-only --diff-filter=A ${committedRange}`],
		["uncommitted", "git diff --name-only --diff-filter=A HEAD"],
	];

	const added = new Set();
	/** @type {Array<{ site: string, error: string }>} */
	const unknownSites = [];
	for (const [site, command] of probes) {
		if (isRefusedContractMetacharCommand(command)) {
			unknownSites.push({ site, error: `probe refused as unsafe: ${command}` });
			continue;
		}
		const result = await runShellCommandAsync(worktreePath, command, {
			timeoutMs: options.timeoutMs ?? FILE_SCOPE_ENFORCEMENT_PROBE_TIMEOUT_MS,
			maxBuffer: options.maxBuffer ?? FILE_SCOPE_ENFORCEMENT_MAX_BUFFER,
		});
		if (result.exitCode !== 0) {
			const reason = result.timedOut
				? `timed out after ${Math.round((options.timeoutMs ?? FILE_SCOPE_ENFORCEMENT_PROBE_TIMEOUT_MS) / 1000)}s`
				: `failed (exit ${result.exitCode ?? "?"})`;
			unknownSites.push({ site, error: `${command} ${reason}` });
			continue;
		}
		for (const line of String(result.stdout ?? "").split(/\r?\n/)) {
			const file = line.trim();
			if (file) added.add(file);
		}
	}

	if (unknownSites.length > 0) {
		return unknownCheckResult(
			unknownSites.map(({ site, error }) => `${site}: ${error}`).join("; "),
			{ site: "added-paths", sites: unknownSites },
		);
	}
	return passCheckResult({ site: "added-paths", paths: [...added].sort() });
}

/**
 * @param {string} file
 * @param {string[]} declaredPaths
 * @returns {boolean}
 */
function matchesDeclaredFileScope(file, declaredPaths) {
	return declaredPaths.some((pattern) =>
		pattern.endsWith("/") ? file.startsWith(pattern) : matchesContractPattern(file, pattern),
	);
}

/**
 * Build the File Scope enforcement check entry for `verifyContract`.
 * Returns `null` when enforcement is off (mode unset) — today's behavior.
 *
 * Modes:
 * - `warn`: added out-of-scope paths are recorded in an ok check (contract passes).
 * - `fail`: added out-of-scope paths produce a failing check (contract fails).
 * - Unknown change-list or unknown declared scope: failing check in both modes
 *   (fail-closed; SP-951 / #361).
 *
 * @param {string} worktreePath
 * @param {object} [params]
 * @param {{ enforceFileScope?: unknown }} [params.contract] The `contract` config section.
 * @param {string} [params.taskFolder] Task folder containing PROMPT.md (declared File Scope source).
 * @param {string} [params.baseBranch] Defaults to "main".
 * @param {string} [params.sinceCommit] Resume anchor; scopes committed additions to `sinceCommit..HEAD`.
 * @param {number} [params.maxBuffer] stdout/stderr capture limit override.
 * @returns {Promise<{ field: string, ok: boolean, message: string, status?: "unknown" } | null>}
 */
export async function buildFileScopeEnforcementCheck(worktreePath, params = {}) {
	const mode = resolveFileScopeEnforcementMode(params.contract);
	if (mode == null) {
		return null;
	}

	const declaredResult = readDeclaredFileScopePaths(params.taskFolder);
	const addedResult = await listAddedLanePaths(
		worktreePath,
		params.baseBranch ?? "main",
		params.sinceCommit,
		{ maxBuffer: params.maxBuffer },
	);

	const unknownReasons = [];
	if (declaredResult.status === "unknown") {
		unknownReasons.push(declaredResult.error ?? "declared File Scope unavailable");
	}
	if (addedResult.status === "unknown") {
		unknownReasons.push(addedResult.error ?? "added-path change list unavailable");
	}
	if (unknownReasons.length > 0) {
		return {
			field: "contract.enforceFileScope",
			ok: false,
			status: "unknown",
			message: `Contract enforceFileScope (${mode}): inspection is unknown (${unknownReasons.join("; ")}) — cannot verify added lane paths against declared File Scope, failing closed (#361/SP-951)`,
		};
	}

	const declaredPaths = /** @type {string[]} */ (declaredResult.detail?.paths) ?? [];
	const addedPaths = /** @type {string[]} */ (addedResult.detail?.paths) ?? [];
	const violations = addedPaths.filter((file) => !matchesDeclaredFileScope(file, declaredPaths));

	if (violations.length === 0) {
		return {
			field: "contract.enforceFileScope",
			ok: true,
			message: `enforceFileScope (${mode}): ${addedPaths.length} added lane path(s) within declared File Scope (${declaredPaths.length} declared)`,
		};
	}

	const ok = mode !== "fail";
	const violationLabel = violations.join(", ");
	return {
		field: "contract.enforceFileScope",
		ok,
		message: ok
			? `Contract enforceFileScope (warn): ${violations.length} added lane path(s) outside declared File Scope recorded without failing: ${violationLabel}`
			: `Contract enforceFileScope (fail): ${violations.length} added lane path(s) outside declared File Scope: ${violationLabel}`,
	};
}

/**
 * Wire the File Scope enforcement check into `verifyContract` (SP-953/#360).
 * Appends nothing when enforcement is unset — today's behavior — and appends
 * the `warn`/`fail` check otherwise; unknown change-list inspection fails
 * closed (SP-951/#361). Kept here so contract-exec.mjs stays under the
 * 500-LOC batch module cap.
 *
 * @param {Array<{ field: string, ok: boolean, message: string }>} checks Mutable check list owned by verifyContract.
 * @param {string} worktreePath
 * @param {{ contract?: { enforceFileScope?: unknown }, taskFolder?: string } | undefined} config
 * @param {string} baseBranch
 * @param {string | undefined} sinceCommit Resume anchor; scopes committed additions to `sinceCommit..HEAD`.
 * @param {number} [maxBuffer] stdout/stderr capture limit override.
 * @returns {Promise<void>}
 */
export async function appendFileScopeEnforcementCheck(
	checks,
	worktreePath,
	config,
	baseBranch,
	sinceCommit,
	maxBuffer,
) {
	const check = await buildFileScopeEnforcementCheck(worktreePath, {
		contract: config?.contract,
		taskFolder: config?.taskFolder,
		baseBranch,
		sinceCommit,
		maxBuffer,
	});
	if (check) checks.push(check);
}
