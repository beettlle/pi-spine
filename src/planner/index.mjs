/**
 * src/planner/index.mjs
 *
 * FR-SCHED-01..04..06: build dependency DAG, topological waves, and lane assignment.
 */

import {
	collectPromptValidationFailure,
	discoverTasks,
	formatPromptValidationFailures,
	loadTaskPacket,
	loadDependenciesJson,
	mergeTaskDeps,
} from '../tasks/packet/index.mjs';

import { buildGraph, computeTaskPriority, topoWaves } from './graph.mjs';
import { findCyclePath } from './cycles.mjs';
import { resolveHeldTasks } from './external-gates.mjs';
import { compareTaskIds } from '../tasks/packet/discover.mjs';
import {
	DEFAULT_WAVE_HONOR_SOFT_EDGES,
	HONOR_SOFT_EDGES_MODES,
} from '../config/spine-config-schema.mjs';
import {
	deferSoftEdgeTasks,
	normalizeSoftEdges,
	reportSoftEdges,
	softEdgeRank,
} from './soft-edges.mjs';
import { parseScope } from './scope.mjs';
import {
	buildHeavyVerifyMatcher,
	collectWaveSizeWarnings,
	formatFileScopeOverlapWarnings,
	partitionReadySets,
	planWaves,
	resolveTaskWeight,
} from './waves.mjs';
import { assertLocCapstoneReadinessForPlan } from '../config/preflight/loc-capstone.mjs';
import { WAVE_DEFAULTS } from '../config/defaults.mjs';
import path from 'node:path';

/**
 * @param {{ scope?: any, config: { lanes?: { maxParallel?: number, queueExcess?: boolean, maxConcurrentByProfile?: Record<string, number> | null }, waves?: { maxTasks?: number, maxWeight?: number | null, mode?: 'warn' | 'split' | 'fail', heavyVerifyPatterns?: string[], maxReviewLevel2?: number | null, reviewLevel2MaxPartners?: number | null, honorSoftEdges?: import('./soft-edges.mjs').HonorSoftEdgesMode } }, tasksRoot: string, projectRoot?: string, externalGates?: { holds?: Array<{ taskId: string, reason: string, heldAt?: string }>, holdsError?: string, resolveIssueState?: (ref: { provider: string | null, number: number }) => { state: 'open' | 'closed' | 'unknown', error?: string } } }} args
 */
export function buildPlan({ scope, config, tasksRoot, projectRoot, externalGates }) {
	if (!tasksRoot) throw new Error('buildPlan requires tasksRoot');
	if (!config) throw new Error('buildPlan requires config');

	const discovered = discoverTasks(tasksRoot);
	const scopeResult = parseScope(scope, { tasksRoot, discoveredTasks: discovered });
	const selectedIdsSorted = scopeResult.taskIds;
	const selectedTaskIds = new Set(selectedIdsSorted);

	const depsJson = loadDependenciesJson(tasksRoot);

	// SP-979 / #471: one heavy-verify matcher for the whole plan. Config
	// `waves.heavyVerifyPatterns` sources are appended to the planner defaults;
	// the config schema (`validateWavesConfig`) validates them at load, so a
	// malformed regex fails at config load instead of mid-plan. Non-string
	// entries are normalized away here the same way
	// `resolveLaneCommitKeepPaths` treats its list entries.
	const heavyVerifyMatcher = buildHeavyVerifyMatcher(
		Array.isArray(config.waves?.heavyVerifyPatterns)
			? config.waves.heavyVerifyPatterns.filter(
					/** @param {unknown} pattern */
					(pattern) => typeof pattern === 'string' && pattern.trim() !== '',
				)
			: [],
	);

	/** @type {Record<string, { taskId: string, title: string|null, fileScope: string[], dependencies: string[], missionText?: string, folderName?: string, size?: string|null, reviewLevel?: number, profile?: string|null, blockedUntilClosed?: Array<{ provider: string|null, number: number, raw: string }>, testCommand?: string|null, heavyVerify?: boolean }> } */
	const tasksById = {};
	/** @type {Array<{ taskId: string, promptPath?: string, errors: string[] }>} */
	const promptValidationFailures = [];

	for (const discoveredTask of discovered) {
		const taskId = discoveredTask.taskId;
		if (!selectedTaskIds.has(taskId)) continue;

		const packet = loadTaskPacket(discoveredTask.folderPath);
		const validationFailure = collectPromptValidationFailure(packet, taskId);
		if (validationFailure) {
			promptValidationFailures.push(validationFailure);
			continue;
		}

		const prompt = packet.prompt;
		const mergedDeps = mergeTaskDeps({ taskId, prompt }, depsJson);

		const testCommand = packet.validation.contract?.testCommand ?? null;

		tasksById[taskId] = {
			taskId,
			title: prompt.title ?? null,
			fileScope: Array.isArray(prompt.fileScope) ? prompt.fileScope : [],
			dependencies: mergedDeps,
			missionText: prompt.sections?.Mission ?? '',
			folderName: path.basename(discoveredTask.folderPath),
			size: prompt.size ?? null,
			reviewLevel: prompt.reviewLevel ?? 0,
			profile: prompt.profile ?? null,
			// SP-984 / #469: external tracker issues that must close before dispatch.
			blockedUntilClosed: Array.isArray(prompt.blockedUntilClosed) ? prompt.blockedUntilClosed : [],
			testCommand,
			// SP-979 / #471: plan-time heavy-verify signal (defaults plus config
			// patterns). `resolveTaskWeight` prefers this boolean over its
			// default-regex fallback on `testCommand`.
			heavyVerify: heavyVerifyMatcher.test(testCommand ?? ''),
		};
	}

	if (promptValidationFailures.length > 0) {
		throw new Error(formatPromptValidationFailures(promptValidationFailures));
	}

	const resolvedProjectRoot =
		projectRoot ?? path.resolve(tasksRoot, '..');
	assertLocCapstoneReadinessForPlan({
		projectRoot: resolvedProjectRoot,
		tasks: selectedIdsSorted.map((taskId) => tasksById[taskId]).filter(Boolean),
	});

	/** @type {Record<string, string[]>} */
	const depsByTask = {};
	for (const taskId of selectedIdsSorted) {
		const deps = tasksById[taskId]?.dependencies ?? [];
		depsByTask[taskId] = deps.filter((depId) => Boolean(tasksById[depId]));
	}

	// SP-987 / #469: external gates. When any selected task declares
	// `**Blocked Until Closed:**` refs (SP-984), or the caller supplies operator
	// holds (SP-985) or a holds-file read error, `resolveHeldTasks` (SP-986)
	// decides which tasks are held before dispatch; held tasks leave the planned
	// waves but stay in `scope.taskIds` and `plan.tasks`. Fail closed: without
	// `externalGates`, declared refs resolve as `no_resolver` and keep their
	// tasks held — an unconfigured environment can never silently dispatch a
	// gated task. Plans with no refs and no holds skip the whole block and stay
	// byte-identical to pre-SP-987 output.
	const holds = externalGates?.holds;
	const holdsError = externalGates?.holdsError;
	const selectedDeclaresRefs = selectedIdsSorted.some(
		(taskId) => (tasksById[taskId]?.blockedUntilClosed?.length ?? 0) > 0,
	);
	const hasHoldsInput =
		(Array.isArray(holds) && holds.length > 0) ||
		(holdsError !== undefined && holdsError !== null);
	/** @type {Set<string>} */
	const heldTaskIds = new Set();
	/** @type {Array<{ taskId: string, code: 'manual_hold' | 'external_gate_open' | 'held_by_dependency', blockers: import('./external-gates.mjs').HeldBlocker[] }> | null} */
	let heldEntries = null;

	if (selectedDeclaresRefs || hasHoldsInput) {
		const { held } = resolveHeldTasks({
			tasksById,
			depsByTask,
			holds,
			holdsError,
			resolveIssueState: externalGates?.resolveIssueState,
		});
		for (const taskId of Object.keys(held)) heldTaskIds.add(taskId);
		heldEntries = Object.keys(held)
			.sort(compareTaskIds)
			.map((taskId) => ({ taskId, code: held[taskId].code, blockers: held[taskId].blockers }));
	}

	// Held tasks are removed from the planned waves: graph, topo sort, and lane
	// packing see only the non-held set. Dependents of held tasks are themselves
	// held (SP-986 fixpoint propagation), so no remaining task references a held
	// dependency.
	/** @type {Record<string, string[]>} */
	const plannedDepsByTask = {};
	for (const [taskId, deps] of Object.entries(depsByTask)) {
		if (heldTaskIds.has(taskId)) continue;
		plannedDepsByTask[taskId] =
			heldTaskIds.size === 0 ? deps : deps.filter((depId) => !heldTaskIds.has(depId));
	}

	const graph = buildGraph(plannedDepsByTask);

	const cycle = findCyclePath(graph);
	if (cycle) {
		throw new Error('Dependency cycle detected: ' + cycle.join(' -> '));
	}

	// SP-994 / #470: soft edges from the `prefer` section act only as ordering
	// tie-breakers. They never join the hard graph — no `depsByTask`,
	// `findCyclePath`, or `topoWaves` input — so a cyclic `prefer` is reported
	// as unhonored instead of blocking the plan.
	const prefer = depsJson.prefer ?? {};
	const hasSoftEdges = Object.keys(prefer).length > 0;
	// SP-983 / #470: `waves.honorSoftEdges` controls how much they matter.
	// `"tiebreak"` (default) keeps SP-994 ordering and adds free wave deferral;
	// `"strict"` always defers same-wave pairs (may add waves); `"off"` ignores
	// the `prefer` section entirely — no rank tie-breaks, no deferral, no
	// report — leaving the plan identical to a no-`prefer` plan.
	const honorSoftEdgesMode =
		config.waves?.honorSoftEdges ?? DEFAULT_WAVE_HONOR_SOFT_EDGES;
	if (!HONOR_SOFT_EDGES_MODES.includes(honorSoftEdgesMode)) {
		throw new Error(
			`waves.honorSoftEdges must be one of ${HONOR_SOFT_EDGES_MODES.map((mode) => JSON.stringify(mode)).join(' | ')} when set: ${JSON.stringify(honorSoftEdgesMode)}`,
		);
	}
	const softEdgesEnabled = hasSoftEdges && honorSoftEdgesMode !== 'off';
	const normalizedSoftEdges = softEdgesEnabled
		? normalizeSoftEdges({ prefer, selectedTaskIds, depsByTask })
		: { edges: [], dropped: [] };
	const softRankByTask = softEdgesEnabled ? softEdgeRank(normalizedSoftEdges.edges) : null;

	const { waves: baseWaves, remainingWithDeps } = topoWaves(graph);
	if (remainingWithDeps.length > 0) {
		throw new Error(
			'Unexpected remaining nodes after topo sort (cycle likely): ' + remainingWithDeps.join(', '),
		);
	}

	// SP-983 / #470: defer same-wave soft edges before ready-set packing, so
	// packing, lane order, and the soft-edge report all observe the deferred
	// layout. `deferSoftEdgeTasks` is pure and preserves hard dependency order
	// (every hard dependency stays in a strictly earlier wave than its
	// dependent) in both modes; `deferred`/`blocked` only feed the report.
	const deferral = softEdgesEnabled
		? deferSoftEdgeTasks({
				waves: baseWaves,
				depsByTask: plannedDepsByTask,
				edges: normalizedSoftEdges.edges,
				mode: honorSoftEdgesMode,
			})
		: { waves: baseWaves, deferred: [], blocked: [] };

	const maxParallel = config.lanes?.maxParallel ?? 1;
	const queueExcess = config.lanes?.queueExcess ?? true;
	const maxTasks = config.waves?.maxTasks ?? WAVE_DEFAULTS.maxTasks;
	const maxWeight = config.waves?.maxWeight ?? WAVE_DEFAULTS.maxWeight;
	const waveMode = config.waves?.mode ?? WAVE_DEFAULTS.mode;
	// SP-980 / #453: opt-in Review-Level-2 policy caps, default-off. `spine plan`
	// and `batch start --wave` both route through buildPlan, so the caps are
	// enforced identically in both entry points.
	const { waves: readySetWaves, waveMetadata } = partitionReadySets({
		waves: deferral.waves,
		tasksById,
		maxTasks,
		maxWeight,
		mode: waveMode,
		priorityByTask: computeTaskPriority(graph),
		// SP-973 / #436: pass the configured value, not the defaulted 1, so plans
		// without lanes.maxParallel keep the legacy packing paths untouched.
		maxParallel: config.lanes?.maxParallel ?? null,
		// SP-994 / #470: soft-edge rank breaks dependents/chain ties inside
		// ready-sets; null when there is no `prefer` section.
		softRankByTask,
		maxReviewLevel2: config.waves?.maxReviewLevel2 ?? null,
		reviewLevel2MaxPartners: config.waves?.reviewLevel2MaxPartners ?? null,
		// SP-993 / #453: per-profile concurrency cap (`lanes.maxConcurrentByProfile`),
		// default-off. Null/omitted keeps every plan byte-identical.
		maxConcurrentByProfile: config.lanes?.maxConcurrentByProfile ?? null,
	});

	const { waves: wavesWithLanes, fileScopeOverlaps } = planWaves({
		waves: readySetWaves,
		tasksById,
		maxParallel,
		queueExcess,
		// SP-994 / #470: preferred predecessors run first within their lane.
		softRankByTask,
	});
	// SP-974 / #436: expose packing signals per wave so external tools can read
	// why waves look the way they do without re-parsing PROMPT.md files.
	const emittedWaves = wavesWithLanes.map((wave, index) => {
		/** @type {Record<string, number>} */
		const profileCounts = {};
		let waveWeight = 0;
		let reviewLevel2Count = 0;
		for (const taskId of wave.taskIds) {
			const task = tasksById[taskId];
			waveWeight += resolveTaskWeight(task);
			if ((task?.reviewLevel ?? 0) >= 2) reviewLevel2Count += 1;
			const profile = task?.profile ?? null;
			if (profile != null) profileCounts[profile] = (profileCounts[profile] ?? 0) + 1;
		}
		return {
			...wave,
			...waveMetadata[index],
			weight: waveWeight,
			reviewLevel2Count,
			profileCounts,
		};
	});

	const overlapWarnings = formatFileScopeOverlapWarnings(fileScopeOverlaps);
	// SP-983 / #470: size warnings observe the deferred layout (identical to
	// the topo output unless a deferral moved a task).
	const waveSizeWarnings = waveMode === 'warn' ? collectWaveSizeWarnings(deferral.waves) : [];

	return {
		generatedAt: new Date().toISOString(),
		scope: {
			mode: scopeResult.mode,
			taskIds: selectedIdsSorted,
		},
		laneConfig: { maxParallel, queueExcess },
		waves: emittedWaves,
		// SP-987 / #469: tasks held by external gates (manual holds, open
		// tracker issues, held dependencies), sorted by `compareTaskIds`.
		// Present iff gates were evaluated (any declared ref, hold, or holds
		// error); an empty array means evaluation held nothing.
		...(heldEntries !== null ? { held: heldEntries } : {}),
		tasks: Object.fromEntries(
			selectedIdsSorted.map((taskId) => [
				taskId,
				{
					taskId,
					title: tasksById[taskId]?.title ?? null,
					fileScope: tasksById[taskId]?.fileScope ?? [],
					dependencies: tasksById[taskId]?.dependencies ?? [],
					// SP-974 / #436: plan-time signals for external plan consumers.
					size: tasksById[taskId]?.size ?? null,
					reviewLevel: tasksById[taskId]?.reviewLevel ?? 0,
					profile: tasksById[taskId]?.profile ?? null,
					// SP-984 / #469: plan-time signal for external plan consumers.
					blockedUntilClosed: tasksById[taskId]?.blockedUntilClosed ?? [],
					weight: resolveTaskWeight(tasksById[taskId]),
				},
			]),
		),
		metadata: {
			tasksRoot,
			tasksDiscovered: discovered.length,
			tasksSelected: selectedIdsSorted.length,
			...(scopeResult.mode === 'pending'
				? { tasksExcluded: scopeResult.excludedCount ?? 0 }
				: {}),
		...(fileScopeOverlaps.length > 0 ? { fileScopeOverlaps } : {}),
		},
		// SP-994 / #470: soft-edge report over the final wave layout. Key is
		// present iff the `prefer` section is non-empty AND `waves.honorSoftEdges`
		// is not `"off"` (SP-983) — an empty/absent `prefer` or an `off` mode
		// keeps the plan shape identical to pre-SP-994.
		...(softEdgesEnabled
			? {
					softEdges: reportSoftEdges({
						edges: normalizedSoftEdges.edges,
						dropped: normalizedSoftEdges.dropped,
						waves: emittedWaves,
						// SP-983 / #470: refused tiebreak deferrals report `would_add_wave`.
						blocked: deferral.blocked,
					}),
				}
			: {}),
		...(overlapWarnings.length > 0 ? { overlapWarnings } : {}),
		...(waveSizeWarnings.length > 0 ? { waveSizeWarnings } : {}),
	};
}
