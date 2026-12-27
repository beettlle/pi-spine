// @ts-nocheck
/**
 * Human-readable plan output for `spine plan` and `/spine-plan`.
 */

import { appendBatchSizeGuidanceToPlanOutput } from "../doctor/batch-size-guidance.mjs";

/**
 * @param {string} taskId
 * @param {Record<string, { title?: string|null, weight?: number }>|undefined} tasks
 */
function formatTaskLine(taskId, tasks) {
	const task = tasks?.[taskId];
	// SP-974 / #436: packing weight next to the task id.
	const weight = Number.isFinite(task?.weight) ? ` (w${task.weight})` : "";
	const title = task?.title?.trim();
	if (title) {
		return `${taskId}${weight} — ${title}`;
	}
	return `${taskId}${weight}`;
}

/**
 * @param {Array<{ tickIndex: number, lanes: Array<{ laneNumber: number, taskIds: string[] }> }>} rounds
 */
function summarizeWave(wave, rounds) {
	const totalTasks = wave.taskIds?.length ?? 0;
	if (totalTasks === 0) return "empty";

	const maxLanesInRound = Math.max(...rounds.map((r) => r.lanes.length), 0);
	const hasSerialLane = rounds.some((r) => r.lanes.some((l) => l.taskIds.length > 1));
	const multiRound = rounds.length > 1;

	if (multiRound) {
		return `${totalTasks} tasks · ${rounds.length} rounds (queued by maxParallel)`;
	}
	if (maxLanesInRound > 1 && !hasSerialLane) {
		return `${totalTasks} tasks · ${maxLanesInRound} lanes in parallel`;
	}
	if (hasSerialLane) {
		return `serial · ${totalTasks} tasks (overlapping file scope)`;
	}
	if (totalTasks === 1) {
		return "1 task";
	}
	return `${totalTasks} tasks`;
}

/**
 * @param {Record<string, number>|undefined} profileCounts
 * @returns {string|null} `a=2,b=1` (keys sorted) or null when empty
 */
function formatProfileCounts(profileCounts) {
	const entries = Object.entries(profileCounts ?? {});
	if (entries.length === 0) return null;
	return entries
		.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
		.map(([name, count]) => `${name}=${count}`)
		.join(",");
}

/**
 * SP-974 / #436: one-line wave summary under the wave header — packing weight,
 * review-level-2 count, profile mix, and the reason a ready-set split. Plans
 * without weight info (legacy fixtures) omit the line entirely.
 *
 * @param {{ weight?: number, reviewLevel2Count?: number, profileCounts?: Record<string, number>, chunkReason?: string|null, taskIds?: string[] }} wave
 * @param {Record<string, { weight?: number, reviewLevel?: number }>|undefined} tasks
 * @returns {string|null}
 */
function formatWaveSummaryLine(wave, tasks) {
	const taskIds = wave.taskIds ?? [];
	let weight = wave.weight;
	if (!Number.isFinite(weight)) {
		const hasTaskWeights = taskIds.some((taskId) => Number.isFinite(tasks?.[taskId]?.weight));
		if (!hasTaskWeights) return null;
		weight = taskIds.reduce((sum, taskId) => sum + (tasks?.[taskId]?.weight ?? 0), 0);
	}
	const l2Count =
		wave.reviewLevel2Count ??
		taskIds.filter((taskId) => (tasks?.[taskId]?.reviewLevel ?? 0) >= 2).length;
	const parts = [`weight ${weight}`, `L2 ${l2Count}`];
	const profiles = formatProfileCounts(wave.profileCounts);
	if (profiles) parts.push(`profiles ${profiles}`);
	if (wave.chunkReason != null) parts.push(`split: ${wave.chunkReason}`);
	return `  ${parts.join(" · ")}`;
}

/**
 * @param {{ index: number, taskIds: string[], sourceWaveIndex?: number, chunkIndex?: number, chunkCount?: number, chunkReason?: string|null, weight?: number, reviewLevel2Count?: number, profileCounts?: Record<string, number>, ticks?: Array<{ index: number, lanes: string[][] }> }} wave
 * @param {Record<string, { title?: string|null, weight?: number, reviewLevel?: number }>|undefined} tasks
 */
function formatWaveLines(wave, tasks) {
	const lines = [];

	const rounds = [];
	for (const tick of wave.ticks ?? []) {
		const lanes = (tick.lanes ?? [])
			.map((taskIds, laneIndex) => ({
				laneNumber: laneIndex + 1,
				taskIds: taskIds.filter(Boolean),
			}))
			.filter((lane) => lane.taskIds.length > 0);
		if (lanes.length > 0) {
			rounds.push({ tickIndex: tick.index, lanes });
		}
	}

	lines.push(`Wave ${wave.index} · ${summarizeWave(wave, rounds)}`);
	const summaryLine = formatWaveSummaryLine(wave, tasks);
	if (summaryLine) lines.push(summaryLine);
	if (wave.chunkCount > 1) {
		lines.push(
			`  Chunked from ready-set ${wave.sourceWaveIndex} · chunk ${wave.chunkIndex + 1} of ${wave.chunkCount}`,
		);
	}

	const multiRound = rounds.length > 1;
	for (const round of rounds) {
		if (multiRound) {
			const parallelCount = round.lanes.length;
			const roundLabel =
				parallelCount > 1
					? `Round ${round.tickIndex + 1} (${parallelCount} parallel)`
					: `Round ${round.tickIndex + 1}`;
			lines.push(`  ${roundLabel}:`);
		}

		for (const lane of round.lanes) {
			if (lane.taskIds.length === 1) {
				const prefix = multiRound ? "    " : "  ";
				lines.push(`${prefix}Lane ${lane.laneNumber}: ${formatTaskLine(lane.taskIds[0], tasks)}`);
				continue;
			}

			const prefix = multiRound ? "    " : "  ";
			lines.push(`${prefix}Lane ${lane.laneNumber} (serial):`);
			for (const taskId of lane.taskIds) {
				lines.push(`    · ${formatTaskLine(taskId, tasks)}`);
			}
		}
	}

	return lines;
}

/**
 * SP-987 / #469: render one held-task blocker for the "Held (external gate)"
 * section. Issue refs render as `#N` (default provider) or `provider:N`; open
 * gates say `open`, undecidable ones say `unknown` plus the resolver error so
 * the reader always knows why the task is held. Manual holds show the
 * operator reason (or the holds-file read error — fail closed is visible).
 *
 * @param {{ kind: 'issue'|'hold'|'dependency', ref?: { provider?: string|null, number?: number }, state?: 'open'|'closed'|'unknown', error?: string, reason?: string, taskId?: string }} blocker
 * @returns {string}
 */
function formatHeldBlocker(blocker) {
	if (blocker.kind === "dependency") return String(blocker.taskId ?? "unknown-dependency");
	if (blocker.kind === "hold") {
		if (typeof blocker.reason === "string") return blocker.reason;
		if (typeof blocker.error === "string") return `holds file unreadable (${blocker.error})`;
		return "manual hold";
	}
	const number = blocker.ref?.number;
	const provider = blocker.ref?.provider != null ? String(blocker.ref.provider) : null;
	const refLabel = `${provider ? `${provider}:` : "#"}${number ?? "?"}`;
	if (blocker.state === "open") return `${refLabel} open`;
	const error = typeof blocker.error === "string" ? ` (${blocker.error})` : "";
	return `${refLabel} unknown${error}`;
}

/**
 * SP-996 / #469: per-task held lines — one line per held task with its
 * resolved code and every blocker, e.g.
 * `  SP-356  external_gate_open  #453 open` or
 * `  SP-349  manual_hold  device run`. Shared by `formatPlanHuman` and the
 * `batch start` held output (engine-scope.mjs) so both render identically.
 *
 * @param {Array<{ taskId: string, code: string, blockers?: Array<{ kind: 'issue'|'hold'|'dependency', ref?: { provider?: string|null, number?: number }, state?: 'open'|'closed'|'unknown', error?: string, reason?: string, taskId?: string }> }>} held
 * @returns {string[]}
 */
export function formatHeldLines(held) {
	return held.map(({ taskId, code, blockers }) => {
		const detail = (Array.isArray(blockers) ? blockers : []).map(formatHeldBlocker).join("; ");
		return `  ${taskId}  ${code}  ${detail}`;
	});
}

/**
 * SP-987 / #469: "Held (external gate)" section lines.
 *
 * @param {Array<{ taskId: string, code: string, blockers?: any[] }>} held
 * @returns {string[]}
 */
function formatHeldSection(held) {
	return ["Held (external gate):", ...formatHeldLines(held)];
}

/**
 * @param {{ scope?: { mode?: string }, metadata?: { tasksSelected?: number, tasksExcluded?: number }, laneConfig?: { maxParallel?: number }, waves?: any[], tasks?: Record<string, { title?: string|null, weight?: number, reviewLevel?: number }>, held?: Array<{ taskId: string, code: string, blockers?: any[] }>, softEdges?: { honored?: any[], unhonored?: Array<{ after: string, before: string, reason: string }> } }} plan
 */
export function formatPlanHuman(plan) {
	const lines = [];
	const mode = plan.scope?.mode ?? "custom";
	const taskCount =
		plan.metadata?.tasksSelected ?? (plan.tasks ? Object.keys(plan.tasks).length : "unknown");
	const waveCount = plan.waves?.length ?? 0;
	const maxParallel = plan.laneConfig?.maxParallel ?? 1;

	lines.push(`Spine plan — ${mode}`);
	lines.push(`${taskCount} task(s) · ${waveCount} wave(s) · maxParallel ${maxParallel}`);
	if (plan.scope?.mode === "pending" && plan.metadata?.tasksExcluded != null) {
		lines.push(`${plan.metadata.tasksExcluded} excluded (.DONE on disk)`);
	}
	lines.push("");

	for (const wave of plan.waves ?? []) {
		lines.push(...formatWaveLines(wave, plan.tasks));
		lines.push("");
	}

	// SP-987 / #469: tasks held by external gates — manual holds (SP-985),
	// open tracker issues (SP-984), or held dependencies (SP-986). Held tasks
	// are excluded from the waves above; the section is omitted entirely when
	// nothing is held (including legacy plans without a `held` key).
	const heldTasks = Array.isArray(plan.held) ? plan.held : [];
	if (heldTasks.length > 0) {
		lines.push(...formatHeldSection(heldTasks));
		lines.push("");
	}

	// SP-994 / #470: soft-edge preferences the executed layout could not honor
	// (dropped at normalization, wrong lane order, or an earlier wave). The
	// section is omitted entirely when there is nothing to report.
	const unhonoredSoftEdges = Array.isArray(plan.softEdges?.unhonored) ? plan.softEdges.unhonored : [];
	if (unhonoredSoftEdges.length > 0) {
		lines.push("Unhonored soft edges:");
		for (const { after, before, reason } of unhonoredSoftEdges) {
			lines.push(`  ${after} prefers to land after ${before} (${reason})`);
		}
		lines.push("");
	}

	const waves = plan.waves ?? [];
	const firstWave = waves[0];
	const multiWave = waves.length > 1;

	if (multiWave && firstWave != null) {
		lines.push(`Start: spine batch start ${mode} --wave ${firstWave.index}`);
		lines.push("Then (after each wave lands):");
		for (const wave of waves.slice(1)) {
			lines.push(`  Wave ${wave.index}: spine batch start ${mode} --wave ${wave.index}`);
		}
	} else if (firstWave?.taskIds?.length) {
		lines.push(`Start: spine batch start ${firstWave.taskIds.join(" ")}`);
	}

	let output = `${lines.join("\n").trimEnd()}\n`;
	if (Array.isArray(plan.waveSizeWarnings) && plan.waveSizeWarnings.length > 0) {
		output = `${output.trimEnd()}\n\n${plan.waveSizeWarnings.join("\n")}\n`;
	}
	return appendBatchSizeGuidanceToPlanOutput(output, plan);
}
