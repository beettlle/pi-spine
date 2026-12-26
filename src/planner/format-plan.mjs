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
 * @param {{ scope?: { mode?: string }, metadata?: { tasksSelected?: number, tasksExcluded?: number }, laneConfig?: { maxParallel?: number }, waves?: any[], tasks?: Record<string, { title?: string|null, weight?: number, reviewLevel?: number }>, softEdges?: { honored?: any[], unhonored?: Array<{ after: string, before: string, reason: string }> } }} plan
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
