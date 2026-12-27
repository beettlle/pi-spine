/**
 * Doctor check orchestration — library surface for preflight and CLI.
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

import { commandExists } from "../util/command-exists.mjs";
import { loadSpineConfig } from "../config/spine-config-load.mjs";
import { PACKAGE_ROOT, SPINE_GITIGNORE_ENTRIES } from "../config/spine-init-constants.mjs";
import {
	buildMaxParallelDoctorCheck,
	detectCpuCount,
} from "./suggest-max-parallel.mjs";
import { buildStalePathDoctorCheck } from "./stale-path.mjs";
import { buildCoexistenceDoctorCheck } from "./coexistence.mjs";
import { buildConcurrentDevDoctorCheck } from "../config/spine-preflight-lib.mjs";
import { buildTrackedGitignoredDoctorCheck } from "../config/preflight/tracked-gitignored.mjs";
import { buildTaskPacketSizeDoctorCheck } from "./task-packet-size.mjs";
import {
	buildPiWorkerTimeoutDoctorCheck,
	buildStallConfigDoctorCheck,
} from "./stall-config.mjs";
import { buildRulesManifestDoctorCheck } from "./rules-manifest.mjs";
import { buildAgentTemplateDriftDoctorCheck } from "./agent-template-drift.mjs";
import { buildCursorRulesDriftDoctorChecks } from "./cursor-rules-drift.mjs";
import { buildStetCapacityDoctorCheck, buildStetVersionDoctorCheck } from "./stet-capacity.mjs";
import { buildWorktreeHealthDoctorCheck } from "./worktree-health.mjs";
import { buildGitignoredPubspecAssetsDoctorCheck } from "../config/worktree-setup-hook.mjs";
import { buildStaleWorktreesDoctorCheck } from "./stale-worktrees.mjs";
import { buildWorkerBackendDoctorCheck } from "../config/worker-backend.mjs";
import { buildAgentModelInheritDoctorCheck, buildReviewerPerTypePinsDoctorCheck } from "./agent-model-inherit.mjs";
import { buildInheritProviderAuthDoctorCheck } from "./agents-model-inherit.mjs";
import { buildAgentModelIdsDoctorCheck } from "./agent-models.mjs";
import { buildPiExtensionConflictDoctorCheck } from "./pi-extension-conflict.mjs";
import { buildContextHookExtensionDoctorCheck } from "./pi-extension-hooks.mjs";
import { buildSupervisorConfigDoctorCheck } from "./supervisor.mjs";
import { buildAttachedOrphanRiskDoctorCheck } from "./attached-orphan-risk.mjs";
import { buildQuotaRiskDoctorCheck } from "./quota-risk.mjs";
import { buildEvidenceConfigWarnDoctorChecks } from "./evidence-config-warn.mjs";
import { buildColocatedReleaseHygieneDoctorCheck } from "./colocated-release-hygiene.mjs";
import { metricsFilePath, readMetricsLines } from "../batch/metrics.mjs";
import {
	buildCheckoutVersionSkewDoctorCheck,
	buildDuplicateInstallDoctorCheck,
} from "./duplicate-install.mjs";
import { buildPiCliResolutionDoctorCheck } from "./pi-cli-resolution.mjs";
import { CURSOR_RULES_ROOT_REL } from "../config/cursor-rules/discover.mjs";
import { RULES_PROFILE_REL_PATH } from "../config/cursor-rules/profile.mjs";
import { discoverTasks } from "../tasks/packet/discover.mjs";
import { parseMatrixTable } from "../planner/matrix.mjs";
import {
	formatConfigSourceDetail,
	resolveTasksRootPath,
} from "../config/env-overrides.mjs";

const MIN_NODE_MAJOR = 22;
const nodeMajor = parseInt(process.versions.node.split(".")[0], 10);

const SPINE_CLI_ENTRY = path.join(PACKAGE_ROOT, "bin", "spine.mjs");

const REQUIRED_AGENT_FILES = ["worker.md", "reviewer.md", "supervisor.md"];

/**
 * @param {string} cmd
 * @param {string} [flag]
 * @returns {string | null}
 */
function getVersion(cmd, flag = "--version") {
	let result;
	try {
		result = spawnSync(cmd, [flag], {
			encoding: "utf-8",
			stdio: ["ignore", "pipe", "pipe"],
		});
	} catch {
		return null;
	}

	if (!result || result.error || result.status !== 0) return null;

	const stdout = (result.stdout ?? "").toString().trim();
	const stderr = (result.stderr ?? "").toString().trim();
	if (stdout) return stdout;
	if (stderr) return stderr;
	return null;
}

function getPackageVersion() {
	try {
		const pkg = JSON.parse(fs.readFileSync(path.join(PACKAGE_ROOT, "package.json"), "utf-8"));
		return pkg.version || "unknown";
	} catch {
		return "unknown";
	}
}

function getMinPiVersion() {
	try {
		const pkg = JSON.parse(fs.readFileSync(path.join(PACKAGE_ROOT, "package.json"), "utf-8"));
		return pkg.pi?.minPiVersion ?? null;
	} catch {
		return null;
	}
}

/**
 * @param {unknown} versionText
 * @returns {{ major: number, minor: number, patch: number } | null}
 */
function parseSemver(versionText) {
	const match = String(versionText ?? "")
		.trim()
		.match(/(\d+)\.(\d+)\.(\d+)/);
	if (!match) return null;
	return {
		major: Number(match[1]),
		minor: Number(match[2]),
		patch: Number(match[3]),
	};
}

/**
 * @param {{ major: number, minor: number, patch: number } | null} a
 * @param {{ major: number, minor: number, patch: number } | null} b
 * @returns {number | null}
 */
function compareSemver(a, b) {
	if (!a || !b) return null;
	if (a.major !== b.major) return a.major - b.major;
	if (a.minor !== b.minor) return a.minor - b.minor;
	return a.patch - b.patch;
}

/**
 * @param {string} dir
 * @returns {boolean}
 */
function isInsideGitRepo(dir) {
	try {
		execFileSync("git", ["rev-parse", "--is-inside-work-tree"], {
			cwd: dir,
			stdio: ["ignore", "pipe", "pipe"],
			timeout: 5000,
		});
		return true;
	} catch {
		return false;
	}
}

function gitSupportsWorktrees() {
	try {
		execFileSync("git", ["worktree", "--help"], {
			stdio: ["ignore", "pipe", "pipe"],
			timeout: 5000,
		});
		return true;
	} catch {
		return false;
	}
}

/**
 * @param {string} output
 * @returns {{ provider: string, id: string } | null}
 */
function parsePiListModelsOutput(output) {
	const lines = output.split(/\r?\n/).filter(Boolean);
	let providerCol = 0;
	let modelCol = 1;
	let headerSeen = false;

	for (const line of lines) {
		const trimmed = line.trim();
		if (!headerSeen && /^provider\b/i.test(trimmed)) {
			headerSeen = true;
			const lowerHeader = trimmed.toLowerCase().split(/\s+/);
			const providerIdx = lowerHeader.indexOf("provider");
			const modelIdx = lowerHeader.indexOf("model");
			if (providerIdx >= 0) providerCol = providerIdx;
			if (modelIdx >= 0) modelCol = modelIdx;
			continue;
		}

		const parts = trimmed.split(/\s+/);
		const provider = String(parts[providerCol] ?? parts[0] ?? "").trim();
		const id = String(parts[modelCol] ?? parts[1] ?? "").trim();
		if (!provider || !id) continue;
		if (!/^[a-z0-9][a-z0-9._-]*$/i.test(provider)) continue;
		if (!/^[a-z0-9][a-z0-9._-]*$/i.test(id)) continue;
		return { provider, id };
	}

	return null;
}

const LIST_MODELS_TIMEOUT_MS = 30_000;

/**
 * @param {any} err
 * @returns {boolean}
 */
function isListModelsTimeout(err) {
	return err?.code === "ETIMEDOUT";
}

function listModelsTimeoutCheck() {
	// Advisory (#256): a slow model catalog fetch is not an auth failure, so
	// preflight must not hard-fail or suggest `pi login` on timeout alone.
	return {
		ok: true,
		warning: true,
		detail: `pi --list-models timed out after ${LIST_MODELS_TIMEOUT_MS / 1000}s (slow model catalog fetch) — not an auth failure`,
		suggestedCommand: "retry spine doctor",
	};
}

/**
 * @param {object} [options]
 * @param {(cmd: string, args: string[], opts: object) => any} [options.spawn]
 * @param {(cmd: string) => boolean} [options.commandExistsFn]
 * @returns {{ ok: boolean, warning?: boolean, detail?: string, suggestedCommand?: string }}
 */
export function checkModelProvider({ spawn = spawnSync, commandExistsFn = commandExists } = {}) {
	if (!commandExistsFn("pi")) {
		return { ok: false, detail: "pi not installed", suggestedCommand: "https://pi.dev" };
	}

	let result;
	try {
		result = spawn("pi", ["--list-models"], {
			encoding: "utf-8",
			stdio: ["ignore", "pipe", "pipe"],
			timeout: LIST_MODELS_TIMEOUT_MS,
		});
	} catch (err) {
		if (isListModelsTimeout(err)) return listModelsTimeoutCheck();
		return {
			ok: false,
			detail: /** @type {Error} */ (err).message,
			suggestedCommand: "pi login",
		};
	}

	const spawnError = result?.error;
	if (isListModelsTimeout(spawnError)) return listModelsTimeoutCheck();
	if (spawnError) {
		return {
			ok: false,
			detail: spawnError.message,
			suggestedCommand: "pi login",
		};
	}

	const output = `${result?.stdout ?? ""}
${result?.stderr ?? ""}`.trim();
	const model = parsePiListModelsOutput(output);
	if (!model) {
		return {
			ok: false,
			detail: "no models available",
			suggestedCommand: "pi login",
		};
	}
	return {
		ok: true,
		detail: `${model.provider}/${model.id}`,
	};
}

/**
 * @param {string} projectRoot
 * @param {ReturnType<typeof loadSpineConfig>} configResult
 */
function resolveTasksRoot(projectRoot, configResult) {
	if (!configResult.config) {
		return null;
	}
	return resolveTasksRootPath(projectRoot, configResult.config);
}

/**
 * True when a PROMPT.md declares a `## Matrix` section holding a real table
 * (matching the parser in parse-prompt: a heading plus at least one data row).
 *
 * @param {string} markdown Task packet PROMPT.md content.
 * @returns {boolean}
 */
function hasMatrixTableSection(markdown) {
	const heading = /^##\s+Matrix\s*$/im.exec(markdown);
	if (!heading) return false;
	const rest = markdown.slice(heading.index + heading[0].length);
	const nextHeading = /^##\s/im.exec(rest);
	const section = nextHeading ? rest.slice(0, nextHeading.index) : rest;
	return parseMatrixTable(section).rows.length > 0;
}

/**
 * True when any task packet under tasksRoot declares a `## Matrix` table —
 * matrix rows inject `SPINE_MATRIX_*` extraEnv (#229) that the agentSession
 * backend drops (#317), so doctor must fail closed for that backend
 * (SP-1008). Scans every packet, not only pending ones: resume can re-run
 * rows from previously started tasks. Unreadable packets are skipped —
 * packet-level doctor checks surface their own errors.
 *
 * @param {string | null} tasksRoot Absolute or relative tasks root path.
 * @returns {boolean}
 */
export function hasMatrixTaskPackets(tasksRoot) {
	if (!tasksRoot || !fs.existsSync(tasksRoot)) return false;
	for (const task of discoverTasks(tasksRoot)) {
		try {
			if (hasMatrixTableSection(fs.readFileSync(task.promptPath, "utf-8"))) return true;
		} catch {
			// Unreadable packet — skip; dedicated packet checks report their errors.
		}
	}
	return false;
}

/**
 * @param {unknown} command
 */
function isTestingCommandEmpty(command) {
	return !command || String(command).trim() === "";
}

/**
 * Warn when evidence gates expect commands that are missing (SP-112).
 *
 * @param {Record<string, any>} [config]
 * @returns {Array<{ label: string, ok: boolean, warning?: boolean, detail: string, suggestedCommand?: string }>}
 */
export function buildTestingEvidenceDoctorChecks(config = {}) {
	const gates = config.gates ?? {};
	const testing = config.testing ?? {};
	const checks = [];

	if (gates.collectBuildEvidence === true && isTestingCommandEmpty(testing.build)) {
		checks.push({
			label: "testing.build (evidence gate)",
			ok: true,
			warning: true,
			detail: "collectBuildEvidence enabled but testing.build is empty — integrate evidence will skip build proof",
			suggestedCommand: "spine settings set testing.build \"npm run typecheck\"",
		});
	}

	if (gates.collectTestEvidence !== false && isTestingCommandEmpty(testing.test)) {
		checks.push({
			label: "testing.test (evidence gate)",
			ok: true,
			warning: true,
			detail: "collectTestEvidence enabled but testing.test is empty — integrate evidence will skip test proof",
			suggestedCommand: "spine settings set testing.test \"npm test\"",
		});
	}

	return checks;
}

export function runDoctorChecks(projectRoot = process.cwd()) {
	const checks = [];
	let issueCount = 0;

	/**
	 * @param {string} label
	 * @param {boolean} ok
	 * @param {Record<string, any>} [extra]
	 */
	const record = (label, ok, extra = {}) => {
		checks.push({ label, ok, ...extra });
		if (!ok) issueCount++;
	};

	record("Node.js >= 22.0.0", nodeMajor >= MIN_NODE_MAJOR, {
		detail: `v${process.versions.node}`,
	});
	record("git installed", commandExists("git"), { detail: getVersion("git") });
	record("git worktree support", gitSupportsWorktrees(), { detail: getVersion("git") });
	record("pi installed", commandExists("pi"), { detail: getVersion("pi") });
	checks.push(buildPiCliResolutionDoctorCheck());
	checks.push(buildDuplicateInstallDoctorCheck());
	checks.push(
		buildCheckoutVersionSkewDoctorCheck({
			runningPackageRoot: PACKAGE_ROOT,
			projectRoot,
		}),
	);
	// Load config once here so the advisory SP-822 check (pushed right after
	// the extension-conflict check) and the config-driven checks below share it.
	const configResult = loadSpineConfig(projectRoot);
	checks.push(buildPiExtensionConflictDoctorCheck({ projectRoot }));
	// Advisory only (SP-822): warn when installed pi packages register
	// context-rewriting hooks (context, context_with_system,
	// before_provider_request) while reviewers load user extensions
	// (agents.reviewer.loadUserExtensions). Never hard-fails.
	checks.push(
		buildContextHookExtensionDoctorCheck({
			projectRoot,
			config: configResult.config,
		}),
	);
	checks.push(buildAttachedOrphanRiskDoctorCheck());

	const piVersionText = getVersion("pi");
	const minPiVersion = getMinPiVersion();
	if (piVersionText && minPiVersion) {
		const current = parseSemver(piVersionText);
		const minimum = parseSemver(minPiVersion);
		const cmp = compareSemver(current, minimum);
		if (cmp === null) {
			checks.push({
				label: "pi version supported",
				ok: true,
				warning: true,
				detail: `could not parse pi version (${piVersionText})`,
			});
		} else if (cmp < 0) {
			checks.push({
				label: "pi version supported",
				ok: true,
				warning: true,
				detail: `${piVersionText} is below supported minimum ${minPiVersion}`,
			});
		} else {
			checks.push({
				label: "pi version supported",
				ok: true,
				detail: `>= ${minPiVersion}`,
			});
		}
	}

	const pkgVersion = getPackageVersion();
	const isProjectLocal = PACKAGE_ROOT.includes(".pi");
	const installType = isProjectLocal ? "project-local" : "development";
	checks.push({
		label: "pi-spine package",
		ok: true,
		detail: `v${pkgVersion}, ${installType}`,
	});

	checks.push(
		buildStalePathDoctorCheck({
			packageRoot: PACKAGE_ROOT,
			runningSpinePath: SPINE_CLI_ENTRY,
		}),
	);

	const coexistenceCheck = buildCoexistenceDoctorCheck({ projectRoot });
	checks.push(coexistenceCheck);
	if (!coexistenceCheck.ok) issueCount++;

	record("git repository detected", isInsideGitRepo(projectRoot));

	const modelCheck = checkModelProvider();
	record("model provider configured", modelCheck.ok, {
		detail: modelCheck.detail,
		suggestedCommand: modelCheck.suggestedCommand,
		warning: modelCheck.warning,
	});

	if (configResult.error) {
		record(".spine/spine-config.json valid", false, {
			detail: configResult.error.message,
			code: configResult.error.code,
			suggestedCommand: configResult.error.suggestedCommand,
		});
	} else {
		const tasksRootDetail = formatConfigSourceDetail(
			configResult.sources,
			configResult.envVars,
			"paths.tasksRoot",
			configResult.config.paths?.tasksRoot,
		);
		const maxParallelDetail = formatConfigSourceDetail(
			configResult.sources,
			configResult.envVars,
			"lanes.maxParallel",
			configResult.config.lanes?.maxParallel,
		);
		record(".spine/spine-config.json valid", true, {
			detail: `project: ${configResult.config.project.name}`,
		});
		checks.push({
			label: "paths.tasksRoot (effective)",
			ok: true,
			detail: tasksRootDetail,
		});
		checks.push({
			label: "lanes.maxParallel (effective)",
			ok: true,
			detail: maxParallelDetail,
		});

		const configuredMaxParallel = configResult.config.lanes?.maxParallel ?? 3;
		checks.push(
			buildMaxParallelDoctorCheck({
				configured: configuredMaxParallel,
				cpuCount: detectCpuCount(),
			}),
		);
		checks.push(buildStallConfigDoctorCheck({ config: configResult.config }));
		checks.push(buildPiWorkerTimeoutDoctorCheck({ config: configResult.config }));
		const reviewerPinsCheck = buildReviewerPerTypePinsDoctorCheck({ config: configResult.config });
		checks.push(reviewerPinsCheck);
		// SP-832 / #355: same-family worker/reviewer pairing blocks doctor and (via doctor) preflight.
		if (!reviewerPinsCheck.ok) issueCount++;
		checks.push(buildAgentModelInheritDoctorCheck({
			config: configResult.config,
			projectRoot,
		}));
		const inheritAuthCheck = buildInheritProviderAuthDoctorCheck({
			config: configResult.config,
			projectRoot,
		});
		checks.push(inheritAuthCheck);
		if (!inheritAuthCheck.ok) issueCount++;
		const modelIdsCheck = buildAgentModelIdsDoctorCheck({ config: configResult.config });
		checks.push(modelIdsCheck);
		if (!modelIdsCheck.ok) issueCount++;
		const supervisorConfigCheck = buildSupervisorConfigDoctorCheck({
			config: configResult.config,
			projectRoot,
		});
		checks.push(supervisorConfigCheck);
		if (!supervisorConfigCheck.ok) issueCount++;
		const worktreeHealthCheck = buildWorktreeHealthDoctorCheck({
			projectRoot,
			config: configResult.config,
		});
		checks.push(worktreeHealthCheck);
		if (!worktreeHealthCheck.ok) issueCount++;
		const pubspecAssetsCheck = buildGitignoredPubspecAssetsDoctorCheck({
			projectRoot,
			config: configResult.config,
		});
		checks.push(pubspecAssetsCheck);
		if (!pubspecAssetsCheck.ok) issueCount++;
		const workerBackendCheck = buildWorkerBackendDoctorCheck(configResult.config, {
			matrixExtraEnvRequired: hasMatrixTaskPackets(resolveTasksRoot(projectRoot, configResult)),
		});
		checks.push(workerBackendCheck);
		if (!workerBackendCheck.ok) issueCount++;
		for (const testingCheck of buildTestingEvidenceDoctorChecks(configResult.config)) {
			checks.push(testingCheck);
		}
		// Advisory only (SP-710): warn when configured testing.* commands would be
		// rejected by the no-shell evidence executor at gate time; never hard-fail.
		for (const evidenceWarnCheck of buildEvidenceConfigWarnDoctorChecks(configResult.config)) {
			checks.push(evidenceWarnCheck);
		}
		let quotaMetricsLines;
		try {
			quotaMetricsLines = readMetricsLines(
				metricsFilePath(projectRoot, configResult.config),
				{ skipInvalid: true },
			);
		} catch {
			// Unreadable metrics degrade to pin-only evaluation; the check still warns on absent headroom.
			quotaMetricsLines = undefined;
		}
		checks.push(
			buildQuotaRiskDoctorCheck({
				config: configResult.config,
				metricsLines: quotaMetricsLines,
			}),
		);
		const concurrentDevCheck = buildConcurrentDevDoctorCheck({
			projectRoot,
			config: configResult.config,
		});
		checks.push(concurrentDevCheck);
		if (!concurrentDevCheck.ok) issueCount++;
	}

	for (const agentFile of REQUIRED_AGENT_FILES) {
		const relPath = `.spine/agents/${agentFile}`;
		record(`${relPath} exists`, fs.existsSync(path.join(projectRoot, relPath)), {
			suggestedCommand: "spine init",
		});
	}
	checks.push(buildAgentTemplateDriftDoctorCheck({ projectRoot }));
	checks.push(...buildCursorRulesDriftDoctorChecks({ projectRoot }));
	checks.push(buildStetVersionDoctorCheck());
	checks.push(buildStetCapacityDoctorCheck());

	const tasksRootPath = resolveTasksRoot(projectRoot, configResult);
	const metricsPath = path.join(
		projectRoot,
		configResult.config?.metrics?.path ?? ".spine/run-metrics.jsonl",
	);
	if (fs.existsSync(metricsPath)) {
		try {
			const lines = fs
				.readFileSync(metricsPath, "utf-8")
				.trim()
				.split("\n")
				.filter(Boolean);
			checks.push({
				label: "run metrics available",
				ok: true,
				detail: `${lines.length} record(s) in ${path.relative(projectRoot, metricsPath)}`,
				suggestedCommand: "spine metrics show",
			});
		} catch {
			checks.push({
				label: "run metrics available",
				ok: true,
				warning: true,
				detail: `present but unreadable: ${path.relative(projectRoot, metricsPath)}`,
				suggestedCommand: "spine metrics show",
			});
		}
	}

	if (tasksRootPath) {
		record("tasks root exists", fs.existsSync(tasksRootPath), {
			detail: path.relative(projectRoot, tasksRootPath),
			suggestedCommand: `mkdir -p ${path.relative(projectRoot, tasksRootPath)}`,
		});

		const contextPath = path.join(tasksRootPath, "CONTEXT.md");
		checks.push({
			label: "CONTEXT.md exists",
			ok: true,
			warning: !fs.existsSync(contextPath),
			optional: true,
			detail: fs.existsSync(contextPath) ? "present" : "missing (optional)",
		});
		checks.push(buildTaskPacketSizeDoctorCheck({ tasksRoot: tasksRootPath }));
	}

	if (isInsideGitRepo(projectRoot)) {
		checks.push(buildStaleWorktreesDoctorCheck({ projectRoot }));

		const gitignorePath = path.join(projectRoot, ".gitignore");
		if (!fs.existsSync(gitignorePath)) {
			checks.push({
				label: ".gitignore has spine runtime entries",
				ok: true,
				warning: true,
				detail: ".gitignore missing",
				suggestedCommand: "spine init",
			});
		} else {
			const content = fs.readFileSync(gitignorePath, "utf-8");
			const existingLines = new Set(content.split(/\r?\n/).map((line) => line.trim()));
			const missing = SPINE_GITIGNORE_ENTRIES.filter((entry) => !existingLines.has(entry));
			checks.push({
				label: ".gitignore has spine runtime entries",
				ok: true,
				warning: missing.length > 0,
				detail:
					missing.length === 0
						? "complete"
						: `missing ${missing.length} entr${missing.length === 1 ? "y" : "ies"}`,
				suggestedCommand: missing.length > 0 ? "spine init" : undefined,
			});
		}

		const metricsRelPath = configResult.config?.metrics?.path ?? ".spine/run-metrics.jsonl";
		try {
			const tracked = execFileSync("git", ["ls-files", "--", metricsRelPath], {
				cwd: projectRoot,
				encoding: "utf-8",
				stdio: ["ignore", "pipe", "pipe"],
				timeout: 5000,
			}).trim();
			if (tracked) {
				checks.push({
					label: "run-metrics.jsonl not git-tracked",
					ok: true,
					warning: true,
					detail: `${metricsRelPath} is tracked by git — runtime appends break preflight until untracked`,
					suggestedCommand: `git rm --cached -- ${metricsRelPath}`,
				});
			}
		} catch {
			// Git ls-files unavailable; skip tracked-metrics advisory.
		}

		// Advisory only (#289): tracked files that also match .gitignore mutate in
		// lane worktrees and fail DirtyWorktree after PASS; warn with remediation.
		checks.push(buildTrackedGitignoredDoctorCheck({ projectRoot }));

		// Advisory only (#389): committed colocated control-plane directories need
		// root-anchored export-ignore rules to stay out of source archives.
		const releaseHygieneCheck = buildColocatedReleaseHygieneDoctorCheck({
			projectRoot,
			config: configResult.config ?? {},
		});
		if (releaseHygieneCheck) checks.push(releaseHygieneCheck);
	}

	const rulesRootPath = path.join(projectRoot, CURSOR_RULES_ROOT_REL);
	const rulesProfilePath = path.join(projectRoot, RULES_PROFILE_REL_PATH);
	if (fs.existsSync(rulesRootPath) || fs.existsSync(rulesProfilePath)) {
		checks.push(buildRulesManifestDoctorCheck(projectRoot));
	}

	return {
		ok: issueCount === 0,
		issueCount,
		checks,
	};
}
