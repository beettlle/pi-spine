/**
 * Contract testCommand execution, npm guard, and verifyContract (SP-603 / SP-541).
 */

import fs from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseAggregateLineCoverage } from "../../scripts/coverage-parse.mjs";
import {
	isBaseFileScopeSatisfied,
	isPrelandedFileScopeSatisfied,
	isResumeBaselineFileScopeSatisfied,
} from "./contract-prelanded.mjs";
import {
	listChangedFiles,
	matchesContractPattern,
} from "./contract-parse.mjs";
import { pass as passCheckResult, unknown as unknownCheckResult } from "./check-result.mjs";
import { unmatchedFileScopeMessage } from "../tasks/packet/file-scope-path-hints.mjs";
import { appendJournalEvent } from "./journal.mjs";
import {
	sanitizeFlutterBuildBeforeAnalyze,
	shouldCleanFlutterBuildBeforeAnalyze,
} from "./lane-dirty-check.mjs";
import {
	NPM_TEST_DASH_DASH_RE,
	TEST_COMMAND_NPM_TEST_DASH_DASH_FIX_HINT,
	findArtifactMatch,
} from "../tasks/validate-contract-warn.mjs";
import { formatRefusedContractMetacharMessage, isRefusedContractMetacharCommand } from "../tasks/packet/parse-prompt.mjs";
import { buildContractTestEnv, runShellCommandAsync } from "./contract-spawn.mjs";
import { runContractReviewStep } from "./contract-review.mjs";

// Worker env stripping + re-export moved to contract-spawn.mjs (SP-845 keeps
// contract-review.mjs cycle-free); the public surface is unchanged.
export { CONTRACT_TEST_WORKER_ENV_KEYS, buildContractTestEnv } from "./contract-spawn.mjs";

// Shared pre-spawn refusal envelope for the npm-scope (#187) and metachar (#268) guards.
function refusedBeforeSpawnResult(/** @type {string} */ summary) {
	return { ok: false, exitCode: 1, output: summary, summary, refusedBeforeSpawn: true };
}

/** Default stdout/stderr capture limit for contract testCommand (issue #86). */
export const CONTRACT_TEST_COMMAND_MAX_BUFFER = 10 * 1024 * 1024;

/** Default number of retries for failed testCommand (SP-485, issue #136). */
export const CONTRACT_TEST_DEFAULT_RETRIES = 1;

/** Default delay in ms between testCommand retry attempts. */
export const CONTRACT_TEST_RETRY_DELAY_MS = 5000;

/**
 * @param {number} byteCount
 */
function formatMaxBufferLabel(byteCount) {
	const mib = byteCount / (1024 * 1024);
	if (mib >= 1 && Number.isInteger(mib)) {
		return `${mib}MB`;
	}
	if (byteCount >= 1024) {
		return `${Math.round(byteCount / 1024)}KB`;
	}
	return `${byteCount}B`;
}

/**
 * Write a failure log for a contract testCommand attempt to the task's .reviews/ directory.
 * Returns the written path, or null if taskFolder is not provided.
 *
 * @param {string | undefined} taskFolder
 * @param {string} command
 * @param {{ exitCode: number, output: string, bufferOverflow?: boolean }} result
 * @param {number} attempt
 * @param {number} totalAttempts
 * @returns {string | null}
 */
export function writeContractFailureLog(taskFolder, command, result, attempt, totalAttempts) {
	if (!taskFolder) return null;
	const reviewsDir = path.join(taskFolder, ".reviews");
	fs.mkdirSync(reviewsDir, { recursive: true });
	const ts = new Date().toISOString().replace(/[:.]/g, "-");
	const logPath = path.join(reviewsDir, `contract-fail-${ts}.log`);
	const header = [
		"Contract testCommand failure log",
		`Command: ${command}`,
		`Exit code: ${result.exitCode}`,
		`Attempt: ${attempt} of ${totalAttempts}`,
		`Timestamp: ${new Date().toISOString()}`,
		`Buffer overflow: ${result.bufferOverflow ? "yes" : "no"}`,
		"---",
		"",
	].join("\n");
	fs.writeFileSync(logPath, header + (result.output ?? ""), "utf-8");
	return logPath;
}

/**
 * Defense in depth: block `npm test -- <path>` before subprocess spawn (issue #187, SP-541).
 *
 * @param {string} command
 * @returns {boolean}
 */
export function isRefusedNpmTestDashDashCommand(command) {
	const trimmed = String(command ?? "").trim();
	if (!trimmed || trimmed === "true") {
		return false;
	}
	return NPM_TEST_DASH_DASH_RE.test(trimmed);
}

/**
 * @param {string} command
 * @returns {string}
 */
function formatRefusedNpmTestDashDashMessage(command) {
	return `Contract testCommand refused before spawn: npm test -- <path> is blocked at runtime (command: ${command}). ${TEST_COMMAND_NPM_TEST_DASH_DASH_FIX_HINT}`;
}

/**
 * @param {string} worktreePath
 * @param {string} command
 * @param {{ maxBuffer?: number, timeoutMs?: number }} [options]
 * @returns {Promise<{ ok: boolean, exitCode: number, output: string, bufferOverflow?: boolean, summary?: string, refusedBeforeSpawn?: boolean, timedOut?: boolean }>}
 */
export async function runContractTestCommand(worktreePath, command, options = {}) {
	const trimmed = String(command ?? "").trim();
	if (!trimmed || trimmed === "true") {
		return { ok: true, exitCode: 0, output: "" };
	}

	if (isRefusedNpmTestDashDashCommand(trimmed)) {
		return refusedBeforeSpawnResult(formatRefusedNpmTestDashDashMessage(trimmed));
	}
	if (isRefusedContractMetacharCommand(trimmed)) {
		return refusedBeforeSpawnResult(formatRefusedContractMetacharMessage(trimmed));
	}

	const maxBuffer = options.maxBuffer ?? CONTRACT_TEST_COMMAND_MAX_BUFFER;
	const timeoutMs = options.timeoutMs ?? 10 * 60 * 1000;
	// Async primitive (SP-799): concurrent lanes keep running while this command executes.
	const result = await runShellCommandAsync(worktreePath, trimmed, {
		env: buildContractTestEnv(),
		timeoutMs,
		maxBuffer,
	});

	const stdout = String(result.stdout ?? "");
	const stderr = String(result.stderr ?? "");
	const output = `${stdout}\n${stderr}`;

	if (result.timedOut) {
		// Report the timeout explicitly — a bare "exit 1" hides the real cause (#305).
		const timeoutLabel = `${(timeoutMs / 60000).toFixed(2).replace(/\.?0+$/, "")} min`;
		return {
			ok: false,
			exitCode: Number(result.exitCode ?? 1),
			output,
			timedOut: true,
			summary: `testCommand timed out after ${timeoutLabel} and was terminated`,
		};
	}

	if (result.truncated) {
		const limitLabel = formatMaxBufferLabel(maxBuffer);
		return {
			ok: false,
			exitCode: Number(result.exitCode ?? 255),
			output,
			bufferOverflow: true,
			summary: `testCommand output exceeded maxBuffer (${limitLabel}); use a scoped testCommand instead of full-suite commands. Command: ${trimmed}`,
		};
	}

	const exitCode = Number(result.exitCode ?? 1);
	if (exitCode === 0) {
		return { ok: true, exitCode: 0, output };
	}

	const summary = [stdout.trim(), stderr.trim()].filter(Boolean).join("\n").slice(0, 500);
	return { ok: false, exitCode, output, summary };
}

/**
 * @param {{ testing?: { test?: string, testWithCoverage?: string } }} [config]
 */
function resolveCoverageCommand(config) {
	return (
		config?.testing?.testWithCoverage ??
		config?.testing?.test ??
		"npm run coverage:check"
	);
}

/**
 * @param {string} worktreePath
 * @param {ReturnType<import("../tasks/packet/parse-prompt.mjs").parseContract>} parsedContract
 * @param {{ contractTestMaxBuffer?: number, testing?: { test?: string, testWithCoverage?: string } }} config
 * @param {string} [testCommandOutput]
 */
async function resolveLineCoverage(worktreePath, parsedContract, config, testCommandOutput = "") {
	let output = testCommandOutput;
	if (parsedContract.minLineCoverage != null) {
		const parsedFromTest = parseAggregateLineCoverage(output);
		if (parsedFromTest != null) {
			return parsedFromTest;
		}
		const coverageCommand = resolveCoverageCommand(config);
		const coverageResult = await runContractTestCommand(worktreePath, coverageCommand, { maxBuffer: config?.contractTestMaxBuffer });
		output = coverageResult.output;
	}
	return parseAggregateLineCoverage(output);
}

/**
 * Prepare lane worktree before contract testCommand (Flutter analyzer hygiene #78).
 *
 * @param {string} worktreePath
 * @param {ReturnType<import("../tasks/packet/parse-prompt.mjs").parseContract>} parsedContract
 * @param {object} [config]
 * @returns {{ hygieneApplied: boolean, cleaned?: boolean, buildDir?: string, reason?: string }}
 */
export function prepareContractVerifyEnvironment(worktreePath, parsedContract, config = {}) {
	const testCommand = parsedContract?.testCommand;
	if (!testCommand || !shouldCleanFlutterBuildBeforeAnalyze(testCommand, config)) {
		return { hygieneApplied: false };
	}

	const result = sanitizeFlutterBuildBeforeAnalyze(worktreePath);
	return { hygieneApplied: true, ...result };
}

/**
 * @param {string} worktreePath
 * @param {ReturnType<import("../tasks/packet/parse-prompt.mjs").parseContract>} parsedContract
 * @param {object} [config]
 * @param {string} [config.baseBranch]
 * @param {string} [config.sinceCommit] When set, scope file-scope checks to `sinceCommit..HEAD` (serialized lanes).
 * @param {string} [config.taskStartCommit] Alias for `sinceCommit` (SP-415 journal resolution; anchor stable across retry/resume per SP-478).
 * @param {string} [config.projectRoot] Repo root for journal events (optional).
 * @param {string} [config.batchId] Batch ID for journal events (optional).
 * @param {string} [config.taskId] Task ID for journal events (optional).
 * @param {string} [config.taskFolder] Task folder path for writing failure logs to .reviews/ (optional).
 * @param {{ reviewPolicy?: "blocking" | "advisory", reviewTimeoutMs?: number, testRetries?: number, testRetryDelayMs?: number, testTimeoutMs?: number }} [config.contract] Retry/timeout tuning (#369) and review step policy (SP-845).
 * @param {number} [config.contractTestMaxBuffer] stdout/stderr capture limit override.
 * @param {{ test?: string, testWithCoverage?: string }} [config.testing] Coverage command selection.
 * @returns {Promise<{ ok: boolean, checks: Array<{ field: string, ok: boolean, message: string }>, retries?: number }>}
 */
export async function verifyContract(worktreePath, parsedContract, config = {}) {
	/** @type {Array<{ field: string, ok: boolean, message: string }>} */
	/** @type {Array<{ field: string, ok: boolean, message: string, status?: "unknown" }>} Check entries; `status` marks checks failed on unknown inspection (#361 / SP-951). */
	const checks = [];
	const baseBranch = config?.baseBranch ?? "main";
	const sinceCommit = config?.sinceCommit ?? config?.taskStartCommit ?? undefined;
	const committedFiles = listChangedFiles(worktreePath, baseBranch, sinceCommit);

	// Async + time-capped (30s) + buffer-capped git diff — a wedged git must never block lanes (#305).
	const diffResult = await runShellCommandAsync(worktreePath, "git diff --name-only HEAD", {
		timeoutMs: 30 * 1000,
		maxBuffer: CONTRACT_TEST_COMMAND_MAX_BUFFER,
	});
	const indexAndWorktreeFiles = diffResult.exitCode === 0 ? diffResult.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean) : [];
	// Fail-closed (#309): a failed/timed-out `git diff` must not pass must-not-change
	// on an empty file list. Only enforced when the contract declares patterns —
	// without patterns there is no scope to verify either way.
	const mustNotChangePatterns = parsedContract.fileScopeMustNotChange ?? [];
	const diffFailed = diffResult.exitCode !== 0;

	// Fail-closed (#309): `listChangedFiles` (contract-parse.mjs) swallows git
	// errors into an empty or partial committed-file list, so a failed committed
	// lookup could let must-not-change pass on incomplete evidence. Re-run the
	// same committed range with a visible exit code — gated on declared
	// must-not-change patterns (same scoping as the diffFailed gate).
	const scopedSince = String(sinceCommit ?? "").trim();
	const committedRange = scopedSince ? `${scopedSince}..HEAD` : `${baseBranch}...HEAD`;
	const committedProbeCommand = `git diff --name-only ${committedRange}`;
	const committedProbe = mustNotChangePatterns.length > 0 &&
		!isRefusedContractMetacharCommand(committedProbeCommand)
		? await runShellCommandAsync(worktreePath, committedProbeCommand, {
			timeoutMs: 30 * 1000,
			maxBuffer: CONTRACT_TEST_COMMAND_MAX_BUFFER,
		})
		: null;
	const committedLookupFailed = mustNotChangePatterns.length > 0 &&
		(committedProbe == null || committedProbe.exitCode !== 0);

	// Type the change-list probes as CheckResults (#361 / SP-951): a failed or
	// timed-out probe is `unknown`, never a silent empty list. Only an explicit
	// pass counts — File Scope checks below must fail closed on unknown.
	/** @type {import("./check-result.mjs").CheckResult} */
	const uncommittedListResult = diffResult.exitCode === 0
		? passCheckResult({ site: "uncommitted" })
		: unknownCheckResult(
			diffResult.timedOut
				? "git diff --name-only HEAD timed out after 30s"
				: `git diff --name-only HEAD failed (exit ${diffResult.exitCode})`,
			{ site: "uncommitted" },
		);
	/** @type {import("./check-result.mjs").CheckResult | null} Null when the committed range was not probed (no declared must-not-change patterns). */
	const committedListResult = mustNotChangePatterns.length === 0
		? null
		: committedProbe != null && committedProbe.exitCode === 0
			? passCheckResult({ site: "committed" })
			: unknownCheckResult(
				committedProbe == null
					? `git diff --name-only ${committedRange} refused (unsafe range)`
					: committedProbe.timedOut
						? `git diff --name-only ${committedRange} timed out after 30s`
						: `git diff --name-only ${committedRange} failed (exit ${committedProbe.exitCode})`,
				{ site: "committed" },
			);

	/** @type {Array<{ site: string, error: string }>} Probe sites whose outcome is unknown — the change list cannot be trusted for File Scope checks. */
	const unknownProbeSites = [];
	if (uncommittedListResult.status === "unknown") {
		unknownProbeSites.push({ site: "uncommitted", error: uncommittedListResult.error ?? "uncommitted change-list probe failed" });
	}
	if (committedListResult?.status === "unknown") {
		unknownProbeSites.push({ site: "committed", error: committedListResult.error ?? "committed change-list probe failed" });
	}

	// #361: journal the unknown inspection so operators can distinguish "no
	// changes" from "could not inspect" in the batch timeline.
	if (unknownProbeSites.length > 0 && config?.projectRoot && config?.batchId) {
		for (const { site, error } of unknownProbeSites) {
			appendJournalEvent(config.projectRoot, config.batchId, "check.unknown", {
				taskId: config?.taskId,
				check: "contract.change_list",
				site,
				error,
			});
		}
	}

	const changedFiles = [...new Set([...committedFiles, ...indexAndWorktreeFiles])];

	prepareContractVerifyEnvironment(worktreePath, parsedContract, config);

	let testCommandOutput = "";
	let testCommandOk = true;
	let retriedCount = 0;
	if (parsedContract.testCommand) {
		const maxRetries = config?.contract?.testRetries ?? CONTRACT_TEST_DEFAULT_RETRIES;
		const retryDelayMs = config?.contract?.testRetryDelayMs ?? CONTRACT_TEST_RETRY_DELAY_MS;
		const totalAttempts = maxRetries + 1;
		let lastResult = /** @type {{ ok: boolean, exitCode: number, output: string, bufferOverflow?: boolean, summary?: string, refusedBeforeSpawn?: boolean, timedOut?: boolean } | null} */ (null), successAttempt = 0;

		for (let attempt = 1; attempt <= totalAttempts; attempt++) {
			lastResult = await runContractTestCommand(worktreePath, parsedContract.testCommand, {
				maxBuffer: config?.contractTestMaxBuffer,
				timeoutMs: config?.contract?.testTimeoutMs,
			});

			if (lastResult.ok) {
				successAttempt = attempt;
				break;
			}

			writeContractFailureLog(
				config?.taskFolder,
				parsedContract.testCommand,
				lastResult,
				attempt,
				totalAttempts,
			);

			if (attempt < totalAttempts) {
				retriedCount++;
				if (config?.projectRoot && config?.batchId) {
					appendJournalEvent(config.projectRoot, config.batchId, "contract.test_retry", {
						taskId: config?.taskId,
						attempt,
						exitCode: lastResult.exitCode,
						totalAttempts,
					});
				}
				await sleep(retryDelayMs);
			}
		}

		const finalResult = /** @type {{ ok: boolean, exitCode: number, output: string, bufferOverflow?: boolean, summary?: string, refusedBeforeSpawn?: boolean, timedOut?: boolean }} */ (lastResult);
		testCommandOutput = finalResult.output;
		testCommandOk = finalResult.ok;
		const attemptLabel = successAttempt > 1
			? ` (passed on attempt ${successAttempt} of ${totalAttempts})`
			: "";
		checks.push({
			field: "testCommand",
			ok: finalResult.ok,
			message: finalResult.ok
				? `testCommand passed${attemptLabel}`
				: finalResult.bufferOverflow
					? `Contract ${finalResult.summary}`
					: finalResult.timedOut
						? `Contract testCommand failed after ${totalAttempts} attempt(s): ${finalResult.summary}`
						: `Contract testCommand failed after ${totalAttempts} attempt(s) (exit ${finalResult.exitCode}): ${finalResult.summary || "(no output)"}`,
		});
	}

	// SP-845: reviewCommand runs once, only when the test step passed (or is absent).
	// Failures never retry — reviewers resume their own session.
	if (parsedContract.reviewCommand && (!parsedContract.testCommand || testCommandOk)) {
		const reviewCheck = await runContractReviewStep(worktreePath, parsedContract, config);
		if (reviewCheck) checks.push(reviewCheck);
	}

	for (const pattern of parsedContract.fileScopeMustChange ?? []) {
		// Fail closed (#361 / SP-951): on an unknown change list the required
		// change cannot be verified — "could not inspect" must not pass as
		// "pattern unmatched but evidence suffices".
		if (unknownProbeSites.length > 0) {
			const reasonLabel = unknownProbeSites
				.map(({ site, error }) => `${site}: ${error}`)
				.join("; ");
			checks.push({
				field: "fileScopeMustChange",
				ok: false,
				status: "unknown",
				message: `Contract fileScopeMustChange: change-list collection is unknown (${reasonLabel}) — cannot verify required change on an uninspectable worktree, failing closed (#361)`,
			});
			continue;
		}
		const matched = changedFiles.some((file) =>
			pattern.endsWith("/") ? file.startsWith(pattern) : matchesContractPattern(file, pattern),
		);
		const prelanded = !matched &&
			isPrelandedFileScopeSatisfied(
				worktreePath,
				pattern,
				changedFiles,
				parsedContract,
				config,
				baseBranch,
				{ testCommandOk },
				(worktree, artifactPath) => findArtifactMatch(worktree, artifactPath).ok,
			);
		const resumeBaseline = !matched && !prelanded && sinceCommit &&
			isResumeBaselineFileScopeSatisfied(
				worktreePath,
				pattern,
				changedFiles,
				sinceCommit,
				baseBranch,
				parsedContract,
				{ testCommandOk },
				(worktree, artifactPath) => findArtifactMatch(worktree, artifactPath).ok,
			);
		const baseSatisfied = !matched && !prelanded && !resumeBaseline &&
			isBaseFileScopeSatisfied(
				worktreePath,
				pattern,
				changedFiles,
				parsedContract,
				baseBranch,
				{ testCommandOk },
				(worktree, artifactPath) => findArtifactMatch(worktree, artifactPath).ok,
				config,
			);
		const ok = matched || prelanded || resumeBaseline || baseSatisfied;
		checks.push({
			field: "fileScopeMustChange",
			ok,
			message: matched
				? `fileScopeMustChange matched: ${pattern}`
				: prelanded
					? `fileScopeMustChange pre-landed on ${baseBranch}: ${pattern}`
					: resumeBaseline
						? `fileScopeMustChange pre-landed at resume baseline: ${pattern}`
						: baseSatisfied
							? `fileScopeMustChange satisfied on ${baseBranch}: ${pattern}`
							: unmatchedFileScopeMessage(worktreePath, pattern, baseBranch),
		});
	}

	if (mustNotChangePatterns.length > 0 && (diffFailed || committedLookupFailed)) {
		const failureReasons = [];
		if (diffFailed) {
			failureReasons.push(
				`git diff --name-only HEAD failed (${
					diffResult.timedOut ? "timed out" : `exit ${diffResult.exitCode}`
				})`,
			);
		}
		if (committedLookupFailed) {
			failureReasons.push(
				committedProbe == null
					? `git diff --name-only ${committedRange} refused (unsafe range)`
					: `git diff --name-only ${committedRange} failed (${
						committedProbe.timedOut ? "timed out" : `exit ${committedProbe.exitCode}`
					})`,
			);
		}
		checks.push({
			field: "fileScopeMustNotChange",
			ok: false,
			status: "unknown",
			message: `Contract fileScopeMustNotChange: ${failureReasons.join("; ")} — cannot verify must-not-change scope, failing closed (#309)`,
		});
	} else {
		for (const pattern of mustNotChangePatterns) {
			const forbidden = changedFiles.filter((file) => matchesContractPattern(file, pattern));
			if (forbidden.length === 0) {
				checks.push({
					field: "fileScopeMustNotChange",
					ok: true,
					message: `fileScopeMustNotChange respected: ${pattern}`,
				});
			} else {
				for (const file of forbidden) {
					checks.push({
						field: "fileScopeMustNotChange",
						ok: false,
						message: `Contract fileScopeMustNotChange: forbidden change ${file}`,
					});
				}
			}
		}
	}

	if (parsedContract.minLineCoverage != null) {
		const actual = await resolveLineCoverage(worktreePath, parsedContract, config, testCommandOutput);
		const required = parsedContract.minLineCoverage;
		if (actual == null) {
			checks.push({
				field: "minLineCoverage",
				ok: false,
				message: `Contract minLineCoverage: could not parse coverage output (required ${required}%)`,
			});
		} else {
			const ok = actual >= required;
			checks.push({
				field: "minLineCoverage",
				ok,
				message: ok
					? `minLineCoverage met: ${actual.toFixed(2)}% >= ${required}%`
					: `Contract minLineCoverage: ${actual.toFixed(2)}% < ${required}%`,
			});
		}
	}

	for (const artifactPath of parsedContract.artifactsMustExist ?? []) {
		const match = findArtifactMatch(worktreePath, artifactPath);
		checks.push({
			field: "artifactsMustExist",
			ok: match.ok,
			message: match.ok
				? `artifact exists: ${match.matchedPath ?? artifactPath}`
				: match.unsafe
					? `Contract artifactsMustExist: rejected unsafe pattern ${artifactPath} — parent-directory traversal outside the lane worktree is not allowed (#309)`
					: `Contract artifactsMustExist: missing ${artifactPath}`,
		});
	}

	return {
		ok: checks.length === 0 || checks.every((check) => check.ok),
		checks,
		...(retriedCount > 0 ? { retries: retriedCount } : {}),
	};
}
