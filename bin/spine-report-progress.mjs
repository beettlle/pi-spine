#!/usr/bin/env node
/**
 * Report worker step progress to the batch journal (FR-WORK-09, PRD §14.5).
 * Usage: spine report progress --step N [--checkboxes-complete N] [--checkboxes-total N]
 */

import fs from "node:fs";
import path from "node:path";
import { resolveBatchJournalContext } from "../src/batch/review.mjs";
import { laneContextValue } from "../src/batch/agent-session-lane-context.mjs";
import { isCliEntrypoint } from "./spine-cli/shared.mjs";
import { reportTaskProgress } from "../src/worker-tools/report-progress.mjs";

/**
 * @param {string[]} argv
 */
export function parseReportProgressArgs(argv) {
	const args = {
		step: null,
		checkboxesComplete: undefined,
		checkboxesTotal: undefined,
		json: true,
	};
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === "--step") args.step = Number(argv[++i]);
		else if (arg === "--checkboxes-complete") args.checkboxesComplete = Number(argv[++i]);
		else if (arg === "--checkboxes-total") args.checkboxesTotal = Number(argv[++i]);
		else if (arg === "--no-json") args.json = false;
	}
	return args;
}

/**
 * @param {string} startPath
 */
function findProjectRoot(startPath) {
	let current = startPath;
	while (current !== path.dirname(current)) {
		if (fs.existsSync(path.join(current, ".spine", "spine-config.json"))) {
			return current;
		}
		current = path.dirname(current);
	}
	return null;
}

/**
 * @param {number | undefined} value
 */
function parseLaneNumber(value) {
	if (value == null || value === "") return undefined;
	const parsed = Number(value);
	return Number.isNaN(parsed) ? undefined : parsed;
}

/**
 * @param {object} [options]
 */
export function runSpineReportProgress(options = {}) {
	const args = parseReportProgressArgs(options.args ?? process.argv.slice(2));
	if (args.step == null || Number.isNaN(args.step)) {
		return {
			exitCode: 1,
			output:
				"Usage: spine report progress --step N [--checkboxes-complete N] [--checkboxes-total N]\n",
			result: null,
		};
	}

	// SP-1020 (#317): in-process agentSession lanes resolve identity from the
	// per-lane AsyncLocalStorage context first; process.env stays as the
	// subprocess fallback where no lane context exists. Explicit options win.
	const worktreePath =
		options.worktreePath ?? laneContextValue("SPINE_WORKTREE") ?? process.env.SPINE_WORKTREE ?? process.cwd();
	const attachCtx = options.journal ? null : resolveBatchJournalContext();
	const projectRoot =
		options.projectRoot ??
		laneContextValue("SPINE_PROJECT_ROOT") ??
		attachCtx?.projectRoot ??
		findProjectRoot(worktreePath);
	const batchId =
		options.batchId ?? laneContextValue("SPINE_BATCH_ID") ?? attachCtx?.batchId ?? "";
	const taskId =
		options.taskId ??
		laneContextValue("SPINE_TASK_ID") ??
		attachCtx?.taskId ??
		process.env.SPINE_TASK_ID ??
		"";
	const laneId = options.laneId ?? laneContextValue("SPINE_LANE_ID") ?? process.env.SPINE_LANE_ID;
	const laneNumber =
		options.laneNumber ??
		laneContextValue("SPINE_LANE_NUMBER") ??
		attachCtx?.laneNumber ??
		parseLaneNumber(process.env.SPINE_LANE_NUMBER ?? process.env.SPINE_LANE_ID);
	const correlationId =
		options.correlationId ??
		laneContextValue("SPINE_LANE_CORRELATION_ID") ??
		attachCtx?.correlationId ??
		process.env.SPINE_LANE_CORRELATION_ID ??
		undefined;

	const result = reportTaskProgress({
		projectRoot: projectRoot ?? "",
		batchId,
		taskId,
		laneNumber,
		laneId: laneId || undefined,
		step: args.step,
		checkboxesComplete: args.checkboxesComplete,
		checkboxesTotal: args.checkboxesTotal,
		correlationId,
		journal: options.journal,
	});

	const payload = {
		ok: result.ok,
		eventId: result.eventId,
		error: result.error,
	};

	let output = "";
	if (args.json) {
		output = `${JSON.stringify(payload, null, 2)}\n`;
	} else if (!result.ok) {
		output = `ERROR: ${result.error}\n`;
	} else {
		output = `OK eventId=${result.eventId}\n`;
	}

	return {
		exitCode: result.ok ? 0 : 1,
		output,
		result: payload,
	};
}

if (isCliEntrypoint(import.meta.url)) {
	const { exitCode, output } = runSpineReportProgress({});
	process.stdout.write(output ?? "");
	process.exit(exitCode);
}
