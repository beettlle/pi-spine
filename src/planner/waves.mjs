// @ts-nocheck
/**
 * Wave planning with file-scope overlap detection and lane serialization (SP-353 / issue #31).
 */

import { WAVE_MODES } from '../config/spine-config-schema.mjs';
import { PROMPT_PROFILE_NAME_RE } from '../tasks/packet/parse-prompt.mjs';
import { compareTaskPriority } from './graph.mjs';
import { fileScopesOverlap, findWaveFileScopeOverlaps } from './file-scope.mjs';
import { deriveMatrixRowId } from './matrix.mjs';
import { buildOverlapComponents } from './overlap-components.mjs';
import { compareTaskIds } from '../tasks/packet/discover.mjs';

/** Base ready-set packing weights (SP-919 / #406). Unknown sizes use the S weight. */
export const TASK_SIZE_WEIGHTS = Object.freeze({ S: 1, M: 2, L: 3, XL: 4 });

/**
 * Default heavy-verify command patterns as case-insensitive regex sources
 * (SP-979 / #471). The first five keep the original JavaScript-only behavior;
 * the rest recognize full-suite commands from other ecosystems so they also
 * earn the +1 packing weight. Targeted runs stay light by construction:
 * `xcodebuild … -only-testing:` is excluded with a lookahead, and `go test`
 * only matches the whole-module `./...` form, not single-package or subtree
 * paths. `buildHeavyVerifyMatcher` joins these with user-supplied
 * `waves.heavyVerifyPatterns` sources.
 */
export const DEFAULT_HEAVY_VERIFY_PATTERN_SOURCES = Object.freeze([
	'\\bcoverage:check\\b',
	'\\brelease:check\\b',
	'\\b(?:npm|pnpm|yarn)(?:\\s+run)?\\s+test\\b',
	'\\bplaywright\\b',
	'\\be2e\\b',
	'\\bxcodebuild\\s+(?:build-)?test\\b(?![\\s\\S]*-only-testing:)',
	'\\bswift\\s+test\\b',
	'\\bgr?adlew?\\s+test\\b',
	'\\bconnectedCheck\\b',
	'\\bgo\\s+test\\b[\\s\\S]*\\./\\.\\.\\.',
	'\\bcargo\\s+test\\b',
	'\\bpytest\\b',
	'\\bflutter\\s+test\\b',
	'\\bdotnet\\s+test\\b',
	'\\bmvn\\s+test\\b',
]);

/**
 * Build one case-insensitive heavy-verify matcher from the default pattern
 * sources plus any config-provided `waves.heavyVerifyPatterns` sources
 * (SP-979 / #471). Sources are joined as alternatives, so each entry keeps
 * its own anchors. The config schema (`validateWavesConfig`) guarantees every
 * user source is a non-empty string that compiles; `buildPlan` normalizes
 * non-string entries away before calling this.
 *
 * @param {readonly string[]} [extraPatternSources]
 * @returns {RegExp}
 */
export function buildHeavyVerifyMatcher(extraPatternSources = []) {
	return new RegExp(
		[...DEFAULT_HEAVY_VERIFY_PATTERN_SOURCES, ...extraPatternSources].join('|'),
		'i',
	);
}

const HEAVY_VERIFY_COMMAND_RE = buildHeavyVerifyMatcher();

/**
 * Resolve a task's deterministic packing weight from plan-time packet signals.
 * Review levels 2–3 and full-suite-style verification each add one point.
 * `heavyVerify` is the plan-wide precomputation (defaults plus config
 * patterns, SP-979 / #471): when it is a boolean it wins; otherwise the
 * default regex decides from `testCommand`, which keeps existing callers and
 * tests on plain task objects working with the default pattern only.
 *
 * @param {{ size?: string|null, reviewLevel?: number, testCommand?: string|null, heavyVerify?: boolean }} [task]
 * @returns {number}
 */
export function resolveTaskWeight(task = {}) {
	const baseWeight = TASK_SIZE_WEIGHTS[task.size] ?? TASK_SIZE_WEIGHTS.S;
	const reviewBump = task.reviewLevel >= 2 ? 1 : 0;
	const heavyVerify =
		typeof task.heavyVerify === 'boolean'
			? task.heavyVerify
			: HEAVY_VERIFY_COMMAND_RE.test(task.testCommand ?? '');
	return baseWeight + reviewBump + (heavyVerify ? 1 : 0);
}

/**
 * Reason a packed chunk closed before the ready-set was exhausted. `count` —
 * adding the next segment would breach `maxTasks`; `weight` — it would breach
 * `maxWeight`; `overlap` — every `maxParallel` lane slot is used or the next
 * segment belongs to a component already placed in the chunk (a cut component
 * serializes across consecutive chunks); `policy:*` — adding the next task
 * would breach an opt-in policy cap (`waves.maxReviewLevel2` reads as
 * `policy:reviewLevel2`, `waves.reviewLevel2MaxPartners` as
 * `policy:reviewLevel2Partners`, SP-980; `lanes.maxConcurrentByProfile`
 * reads as `policy:profile:<name>`, SP-993). The final chunk of a ready-set
 * and any unsplit wave close because nothing remains, so they record `null`.
 *
 * @typedef {'count' | 'weight' | 'overlap' | 'policy:reviewLevel2' | 'policy:reviewLevel2Partners' | `policy:profile:${string}` | null} ChunkReason
 */

/**
 * One opt-in policy cap (SP-980): a named predicate deciding whether `taskId`
 * may join `chunkTaskIds` without breaching the cap. `fits` sees the chunk as
 * it stands plus the candidate task, so a cap closes a chunk on the first
 * breach. SP-993 adds the per-profile cap (`lanes.maxConcurrentByProfile`) as
 * one more entry in the cap list built for each `partitionReadySets` call.
 *
 * @typedef {{ reason: ChunkReason, fits: (chunkTaskIds: string[], taskId: string, tasksById: Record<string, { reviewLevel?: number, profile?: string|null }>) => boolean }} PolicyCap
 */

/**
 * One policy-conformant run of a ready-set (SP-980): consecutive tasks that
 * can share one emitted wave under every configured policy cap. `closedBy`
 * names the cap whose breach ended the run; the final run — and any run when
 * no cap is configured — closes because nothing remains and records `null`.
 *
 * @typedef {{ taskIds: string[], closedBy: ChunkReason }} PolicyGroup
 */

/**
 * Count tasks with Review Level ≥ 2 (`resolveTaskWeight` gives the same
 * tasks their +1 packing bump, but policy caps read the review level
 * directly).
 *
 * @param {string[]} taskIds
 * @param {Record<string, { reviewLevel?: number }>} tasksById
 * @returns {number}
 */
function countReviewLevel2(taskIds, tasksById) {
	let count = 0;
	for (const taskId of taskIds) {
		if ((tasksById[taskId]?.reviewLevel ?? 0) >= 2) count += 1;
	}
	return count;
}

/**
 * Count tasks carrying exactly the given `**Profile:**` name (SP-993). Tasks
 * without a profile — or with a different one — never count, so a profile cap
 * only ever constrains tasks that opt into that profile.
 *
 * @param {string[]} taskIds
 * @param {Record<string, { profile?: string|null }>} tasksById
 * @param {string} profile
 * @returns {number}
 */
function countTasksWithProfile(taskIds, tasksById, profile) {
	let count = 0;
	for (const taskId of taskIds) {
		if (tasksById[taskId]?.profile === profile) count += 1;
	}
	return count;
}

/**
 * Build the Review-Level-2 policy caps (SP-980 / #453) from validated config
 * values. Null/omitted caps are omitted from the list, so unset config keeps
 * the list empty and every existing plan stays byte-identical. A cap set but
 * satisfied by the whole ready-set yields a single group, which packs through
 * the existing machinery unchanged.
 *
 * - `maxReviewLevel2` (positive integer): at most N tasks with Review Level ≥ 2
 *   per emitted wave.
 * - `reviewLevel2MaxPartners` (non-negative integer): a wave holding any L2
 *   task holds at most N other tasks.
 *
 * @param {{ maxReviewLevel2?: number | null, reviewLevel2MaxPartners?: number | null }} [caps]
 * @returns {PolicyCap[]}
 */
export function buildReviewLevel2PolicyCaps({ maxReviewLevel2 = null, reviewLevel2MaxPartners = null } = {}) {
	/** @type {PolicyCap[]} */
	const caps = [];
	if (maxReviewLevel2 != null) {
		caps.push({
			reason: 'policy:reviewLevel2',
			fits: (chunkTaskIds, taskId, tasksById) =>
				countReviewLevel2(chunkTaskIds, tasksById) +
					((tasksById[taskId]?.reviewLevel ?? 0) >= 2 ? 1 : 0) <=
				maxReviewLevel2,
		});
	}
	if (reviewLevel2MaxPartners != null) {
		caps.push({
			reason: 'policy:reviewLevel2Partners',
			fits: (chunkTaskIds, taskId, tasksById) => {
				const l2After =
					countReviewLevel2(chunkTaskIds, tasksById) +
					((tasksById[taskId]?.reviewLevel ?? 0) >= 2 ? 1 : 0);
				if (l2After === 0) return true;
				return chunkTaskIds.length + 1 - l2After <= reviewLevel2MaxPartners;
			},
		});
	}
	return caps;
}

/**
 * Build the per-profile concurrency policy caps (SP-993 / #453) from a
 * validated `lanes.maxConcurrentByProfile` map. Null/omitted maps — and empty
 * ones — yield an empty list, so default-off config keeps the cap list empty
 * and every existing plan stays byte-identical. Keys are walked in sorted
 * order so the reason recorded when several caps breach at once is
 * deterministic. A task without a matching `**Profile:**` never counts
 * against a cap, so unprofiled tasks are uncapped by construction; a cap
 * naming a profile no selected task carries is satisfied by every ready-set
 * and never splits.
 *
 * @param {Record<string, number> | null} [maxConcurrentByProfile]
 * @returns {PolicyCap[]}
 */
export function buildProfilePolicyCaps(maxConcurrentByProfile = null) {
	if (maxConcurrentByProfile == null) return [];
	return Object.keys(maxConcurrentByProfile)
		.sort()
		.map((profile) => ({
			reason: `policy:profile:${profile}`,
			fits: (chunkTaskIds, taskId, tasksById) =>
				countTasksWithProfile(chunkTaskIds, tasksById, profile) +
					(tasksById[taskId]?.profile === profile ? 1 : 0) <=
				maxConcurrentByProfile[profile],
		}));
}

/**
 * Greedy order-preserving split of an ordered ready-set into policy-conformant
 * runs (SP-980, SP-993). Tasks are walked in the caller's order — already critical-path
 * sorted when `priorityByTask` is given — and a task breaching any cap starts a
 * new run, so unblockers land in the earliest group and no task crosses source
 * waves. A singleton run never breaches any built-in cap (one L2 task reads
 * as 1 ≤ N, a wave with no L2 task has no partners, and every profile cap is
 * a positive integer so one matching task reads as 1 ≤ N), so the
 * split always terminates with every task placed.
 *
 * @param {string[]} orderedTaskIds
 * @param {Record<string, { reviewLevel?: number }>} tasksById
 * @param {PolicyCap[]} policyCaps
 * @returns {PolicyGroup[]}
 */
function splitIntoPolicyGroups(orderedTaskIds, tasksById, policyCaps) {
	if (orderedTaskIds.length === 0) return [{ taskIds: [], closedBy: null }];
	/** @type {PolicyGroup[]} */
	const groups = [];
	/** @type {string[]} */
	let current = [];
	for (const taskId of orderedTaskIds) {
		const failingCap = policyCaps.find((cap) => !cap.fits(current, taskId, tasksById));
		if (current.length > 0 && failingCap) {
			groups.push({ taskIds: current, closedBy: failingCap.reason });
			current = [];
		}
		current.push(taskId);
	}
	if (current.length > 0) {
		groups.push({ taskIds: current, closedBy: null });
	}
	return groups;
}

/**
 * Pack one ordered task slice through the existing mode machinery (SP-980).
 * The plain ready-set path and every policy group use this same helper, so a
 * policy split composes with count/weight/overlap packing instead of
 * bypassing it. `split: false` (`warn`/`fail` modes) keeps the slice whole,
 * exactly like the pre-policy paths.
 *
 * @param {{ orderedTaskIds: string[], tasksById: Record<string, { fileScope?: string[], size?: string|null, reviewLevel?: number, testCommand?: string|null }>, maxTasks: number, maxWeight: number | null, maxParallel: number | null, priorityByTask: Record<string, import('./graph.mjs').TaskPriority> | null, softRankByTask: import('./graph.mjs').SoftRankByTask | null, split: boolean }} args
 * @returns {{ chunks: string[][], chunkReasons: ChunkReason[] }}
 */
function packOrderedSlice({ orderedTaskIds, tasksById, maxTasks, maxWeight, maxParallel, priorityByTask, softRankByTask, split }) {
	const totalWeight =
		maxWeight === null
			? null
			: orderedTaskIds.reduce((sum, taskId) => sum + resolveTaskWeight(tasksById[taskId]), 0);
	const overweight = totalWeight !== null && totalWeight > maxWeight;
	const oversized = orderedTaskIds.length > maxTasks || overweight;

	/** @type {string[][]} */
	let chunks = [[...orderedTaskIds]];
	/** @type {ChunkReason[]} */
	let chunkReasons = [null];
	if (oversized && split) {
		if (maxParallel != null) {
			({ chunks, chunkReasons } = packOverlapAwareReadySet(
				orderedTaskIds,
				tasksById,
				maxTasks,
				maxWeight,
				maxParallel,
				priorityByTask,
				softRankByTask,
			));
		} else if (maxWeight === null) {
			const chunkCount = Math.ceil(orderedTaskIds.length / maxTasks);
			chunks = Array.from({ length: chunkCount }, (_, chunkIndex) => {
				const offset = chunkIndex * maxTasks;
				return orderedTaskIds.slice(offset, offset + maxTasks);
			});
			// Every slice but the last fills exactly to the maxTasks cap.
			chunkReasons = chunks.map((_, chunkIndex) => (chunkIndex === chunkCount - 1 ? null : 'count'));
		} else {
			({ chunks, chunkReasons } = packWeightedReadySet(
				orderedTaskIds,
				tasksById,
				maxTasks,
				maxWeight,
				priorityByTask,
			));
		}
	}
	return { chunks, chunkReasons };
}

/**
 * One packing segment: a contiguous slice of one overlap component. A segment
 * is the unit a lane carries — every task in a segment shares one component,
 * so a segment maps to exactly one serialized lane.
 *
 * @typedef {{ componentIndex: number, taskIds: string[], weight: number }} PackingSegment
 */

/**
 * Next-fit pack one ready-set under both count and weight caps. Without priority
 * the plain lexicographic sort makes the result independent of discovery order;
 * with `priorityByTask` the caller has already ordered `taskIds`, so that order
 * is preserved. An individually overweight task forms a singleton rather than
 * being dropped or causing an unbounded retry loop. Every closed chunk records
 * the cap that shut it (`count` when both caps trip at once, matching the
 * `countFull || weightFull` check order); the last chunk records `null`.
 *
 * @param {string[]} taskIds
 * @param {Record<string, { size?: string|null, reviewLevel?: number, testCommand?: string|null }>} tasksById
 * @param {number} maxTasks
 * @param {number} maxWeight
 * @param {Record<string, import('./graph.mjs').TaskPriority> | null} [priorityByTask]
 * @returns {{ chunks: string[][], chunkReasons: ChunkReason[] }}
 */
// SP-994 / #470: no softRankByTask parameter here — this packer preserves the
// caller's order, and partitionReadySets hands it already rank-sorted IDs.
function packWeightedReadySet(taskIds, tasksById, maxTasks, maxWeight, priorityByTask = null) {
	/** @type {string[][]} */
	const chunks = [];
	/** @type {ChunkReason[]} */
	const chunkReasons = [];
	/** @type {string[]} */
	let chunk = [];
	let chunkWeight = 0;

	const ordered = priorityByTask ? [...taskIds] : [...taskIds].sort();
	for (const taskId of ordered) {
		const taskWeight = resolveTaskWeight(tasksById[taskId]);
		const countFull = chunk.length >= maxTasks;
		const weightFull = chunkWeight + taskWeight > maxWeight;
		if (chunk.length > 0 && (countFull || weightFull)) {
			chunks.push(chunk);
			chunkReasons.push(countFull ? 'count' : 'weight');
			chunk = [];
			chunkWeight = 0;
		}
		chunk.push(taskId);
		chunkWeight += taskWeight;
	}
	if (chunk.length > 0) {
		chunks.push(chunk);
		chunkReasons.push(null);
	}
	return { chunks, chunkReasons };
}

/**
 * Cut one overlap component into consecutive segments of weight at most
 * `laneCap` (SP-973 / #436). Task order inside the component is kept; a single
 * task heavier than `laneCap` still forms its own overweight segment rather
 * than being dropped or causing an unbounded retry loop. Components at or
 * under `laneCap` stay whole so their tasks keep sharing one serialized lane.
 *
 * @param {import('./overlap-components.mjs').OverlapComponent} component
 * @param {Record<string, { size?: string|null, reviewLevel?: number, testCommand?: string|null }>} tasksById
 * @param {number} laneCap
 * @returns {PackingSegment[]}
 */
function cutComponentIntoSegments(component, tasksById, laneCap) {
	if (component.weight <= laneCap) {
		return [{ componentIndex: -1, taskIds: component.taskIds, weight: component.weight }];
	}
	/** @type {PackingSegment[]} */
	const segments = [];
	/** @type {string[]} */
	let current = [];
	let currentWeight = 0;
	for (const taskId of component.taskIds) {
		const taskWeight = resolveTaskWeight(tasksById[taskId]);
		if (current.length > 0 && currentWeight + taskWeight > laneCap) {
			segments.push({ componentIndex: -1, taskIds: current, weight: currentWeight });
			current = [];
			currentWeight = 0;
		}
		current.push(taskId);
		currentWeight += taskWeight;
	}
	if (current.length > 0) {
		segments.push({ componentIndex: -1, taskIds: current, weight: currentWeight });
	}
	return segments;
}

/**
 * Pack an oversized ready-set by file-scope overlap components instead of task
 * order (SP-973 / #436), so a wave never parks one long serial lane next to
 * idle lanes. Pipeline:
 *
 * 1. `buildOverlapComponents` groups the ready-set; tasks inside a component
 *    follow `compareTaskPriority` when `priorityByTask` is present.
 * 2. With `maxWeight` set, every component heavier than
 *    `laneCap = max(1, floor(maxWeight / maxParallel))` is cut into consecutive
 *    segments of weight ≤ `laneCap`. A cut component's segments never share a
 *    chunk, so its pieces run in consecutive waves one after another.
 * 3. Chunks fill one at a time, taking the remaining segments heaviest first.
 *    A segment joins while the chunk holds fewer than `maxParallel` segments
 *    and stays within `maxTasks` and `maxWeight`; a chunk closes when a full
 *    scan places nothing. The first segment always opens a fresh chunk even
 *    when it alone exceeds a cap (overweight-singleton rule).
 *
 * Deterministic regardless of input order: components sort canonically and
 * equal-weight segments tie-break on their first task ID (`compareTaskPriority`
 * under priority — with the SP-994 / #470 soft-edge rank as tie-breaker when
 * given — else `compareTaskIds`).
 *
 * @param {string[]} taskIds
 * @param {Record<string, { fileScope?: string[], size?: string|null, reviewLevel?: number, testCommand?: string|null }>} tasksById
 * @param {number} maxTasks
 * @param {number|null} maxWeight
 * @param {number} maxParallel
 * @param {Record<string, import('./graph.mjs').TaskPriority> | null} priorityByTask
 * @param {import('./graph.mjs').SoftRankByTask | null} [softRankByTask]
 * @returns {{ chunks: string[][], chunkReasons: ChunkReason[] }}
 */
function packOverlapAwareReadySet(taskIds, tasksById, maxTasks, maxWeight, maxParallel, priorityByTask, softRankByTask = null) {
	const laneCap = maxWeight === null ? null : Math.max(1, Math.floor(maxWeight / maxParallel));
	const compareIds = priorityByTask ? compareTaskPriority(priorityByTask, softRankByTask) : compareTaskIds;
	const components = buildOverlapComponents(
		taskIds,
		tasksById,
		priorityByTask ? { compareTasks: compareIds } : undefined,
	);

	/** @type {PackingSegment[]} */
	const segments = [];
	for (let componentIndex = 0; componentIndex < components.length; componentIndex++) {
		const componentSegments =
			laneCap === null
				? [{ componentIndex, taskIds: components[componentIndex].taskIds, weight: components[componentIndex].weight }]
				: cutComponentIntoSegments(components[componentIndex], tasksById, laneCap);
		for (const segment of componentSegments) {
			segments.push({ componentIndex, taskIds: segment.taskIds, weight: segment.weight });
		}
	}

	const ordered = [...segments].sort((a, b) => {
		if (a.weight !== b.weight) return b.weight - a.weight;
		return compareIds(a.taskIds[0], b.taskIds[0]);
	});

	/** @type {string[][]} */
	const chunks = [];
	/** @type {ChunkReason[]} */
	const chunkReasons = [];
	let remaining = ordered;
	while (remaining.length > 0) {
		/** @type {string[]} */
		const chunk = [];
		const chunkComponents = new Set();
		let chunkWeight = 0;
		let chunkTasks = 0;
		let segmentCount = 0;
		const placedIndexes = new Set();

		for (let scan = 0; scan < remaining.length; scan++) {
			if (segmentCount >= maxParallel) break;
			const segment = remaining[scan];
			// Segments of one component never share a wave: a cut component stays
			// serialized across consecutive chunks (SP-973 / #436).
			if (chunkComponents.has(segment.componentIndex)) continue;
			if (chunkTasks + segment.taskIds.length > maxTasks) continue;
			if (maxWeight !== null && chunkWeight + segment.weight > maxWeight) continue;
			chunk.push(...segment.taskIds);
			chunkComponents.add(segment.componentIndex);
			chunkWeight += segment.weight;
			chunkTasks += segment.taskIds.length;
			segmentCount += 1;
			placedIndexes.add(scan);
		}

		remaining = remaining.filter((_, index) => !placedIndexes.has(index));
		chunks.push(chunk);
		if (remaining.length > 0) {
			// The chunk closed with segments left over: name the cap that refused
			// the next one. Slot exhaustion and same-component serialization both
			// stem from the lane/overlap cap; every remaining segment is blocked
			// by at least one cap, otherwise the scan would have placed it.
			const next = remaining[0];
			chunkReasons.push(
				segmentCount >= maxParallel || chunkComponents.has(next.componentIndex)
					? 'overlap'
					: chunkTasks + next.taskIds.length > maxTasks
						? 'count'
						: 'weight',
			);
		} else {
			chunkReasons.push(null);
		}
	}
	return { chunks, chunkReasons };
}

/**
 * Partition independent tasks within each topological ready-set. Chunking never
 * moves tasks between source waves, so all dependencies remain in earlier waves.
 * A null/omitted maxWeight retains the original count-only slicing behavior.
 * When `priorityByTask` is given (SP-971 / #436), every ready-set is ordered by
 * critical-path priority before count slicing or weighted packing, so unblockers
 * land in the earliest chunk; when omitted, ordering is unchanged.
 *
 * When `maxParallel` is also given (SP-973 / #436), an oversized ready-set in
 * `split` mode packs by overlap components via {@link packOverlapAwareReadySet}
 * instead of task order, so lanes within a wave stay evenly loaded. Omitting
 * `maxParallel` keeps the legacy paths below byte-for-byte; only `chunkReason`
 * is new in `waveMetadata`. Every metadata entry records the cap that closed
 * its chunk — `count`, `weight`, or `overlap` — and the last chunk of a
 * ready-set, like any unsplit wave, records `null`.
 *
 * SP-994 / #470: `softRankByTask` (the `softEdgeRank` map) orders ready-sets
 * after `dependents` and `chain` tie. Null or empty keeps the ordering
 * byte-identical to the priority-only behavior.
 *
 * SP-980 / #453: `maxReviewLevel2` and `reviewLevel2MaxPartners` are opt-in,
 * default-off policy caps built into a `policyCaps` list
 * ({@link buildReviewLevel2PolicyCaps}). When the caps are set and a ready-set
 * violates one of them, the ready-set splits into policy-conformant runs
 * **regardless of `waves.mode`** — the caps are explicit policy, so `warn` and
 * `fail` still split violating sets too. Each run then packs through the
 * existing count/weight/overlap machinery with the configured mode, so policy
 * composes with (not replaces) the existing packers; runs never merge across
 * a policy boundary, tasks keep critical-path order, and no task crosses
 * source waves. The chunk closing a policy boundary records the breaching
 * cap's `policy:*` reason; with no caps configured — or when a ready-set
 * already satisfies them — every output stays byte-identical to the
 * pre-policy behavior.
 *
 * SP-993 / #453: `maxConcurrentByProfile` (`lanes.maxConcurrentByProfile`)
 * joins the same cap list via {@link buildProfilePolicyCaps} — one
 * `policy:profile:<name>` cap per configured profile, on top of the L2 caps
 * under the same run-splitting rules.
 *
 * @param {{ waves: string[][], tasksById?: Record<string, { size?: string|null, reviewLevel?: number, profile?: string|null, testCommand?: string|null }>, maxTasks: number, maxWeight?: number|null, mode: 'warn' | 'split' | 'fail', priorityByTask?: Record<string, import('./graph.mjs').TaskPriority> | null, maxParallel?: number|null, softRankByTask?: import('./graph.mjs').SoftRankByTask | null, maxReviewLevel2?: number|null, reviewLevel2MaxPartners?: number|null, maxConcurrentByProfile?: Record<string, number>|null }} args
 * @returns {{ waves: string[][], waveMetadata: Array<{ sourceWaveIndex: number, chunkIndex: number, chunkCount: number, chunkReason: ChunkReason }> }}
 */
export function partitionReadySets({ waves, tasksById = {}, maxTasks, maxWeight = null, mode, priorityByTask = null, maxParallel = null, softRankByTask = null, maxReviewLevel2 = null, reviewLevel2MaxPartners = null, maxConcurrentByProfile = null }) {
	if (typeof maxTasks !== 'number' || !Number.isInteger(maxTasks) || maxTasks < 1) {
		throw new Error('waves.maxTasks must be a positive integer');
	}
	if (maxWeight != null && (!Number.isInteger(maxWeight) || maxWeight < 1)) {
		throw new Error('waves.maxWeight must be a positive integer or null');
	}
	if (maxParallel != null && (!Number.isInteger(maxParallel) || maxParallel < 1)) {
		throw new Error('maxParallel must be a positive integer or null');
	}
	if (maxReviewLevel2 != null && (!Number.isInteger(maxReviewLevel2) || maxReviewLevel2 < 1)) {
		throw new Error('maxReviewLevel2 must be a positive integer or null');
	}
	if (
		reviewLevel2MaxPartners != null &&
		(!Number.isInteger(reviewLevel2MaxPartners) || reviewLevel2MaxPartners < 0)
	) {
		throw new Error('reviewLevel2MaxPartners must be a non-negative integer or null');
	}
	// SP-993 / #453: per-profile concurrency caps. The schema
	// (`validateLanesMaxConcurrentByProfileConfig`) rejects malformed maps at
	// config load; this re-check keeps direct callers fail-closed too.
	if (
		maxConcurrentByProfile != null &&
		(typeof maxConcurrentByProfile !== 'object' || Array.isArray(maxConcurrentByProfile))
	) {
		throw new Error(
			'maxConcurrentByProfile must be an object mapping profile names to positive integers or null',
		);
	}
	if (maxConcurrentByProfile != null) {
		for (const [profile, cap] of Object.entries(maxConcurrentByProfile)) {
			if (!PROMPT_PROFILE_NAME_RE.test(profile)) {
				throw new Error(
					`maxConcurrentByProfile key "${profile}" is not a valid profile name (allowed characters: A-Z a-z 0-9 . _ -)`,
				);
			}
			if (typeof cap !== 'number' || !Number.isInteger(cap) || cap < 1) {
				throw new Error(
					`maxConcurrentByProfile["${profile}"] must be a positive integer or null`,
				);
			}
		}
	}
	if (!WAVE_MODES.includes(mode)) {
		throw new Error(`waves.mode must be one of ${WAVE_MODES.join(', ')}`);
	}
	const policyCaps = [
		...buildReviewLevel2PolicyCaps({ maxReviewLevel2, reviewLevel2MaxPartners }),
		...buildProfilePolicyCaps(maxConcurrentByProfile),
	];

	const partitionedWaves = [];
	const waveMetadata = [];
	const violations = [];

	for (let sourceWaveIndex = 0; sourceWaveIndex < waves.length; sourceWaveIndex++) {
		const taskIds = waves[sourceWaveIndex];
		const orderedTaskIds = priorityByTask
			? [...taskIds].sort(compareTaskPriority(priorityByTask, softRankByTask))
			: taskIds;
		const totalWeight =
			maxWeight === null
				? null
				: taskIds.reduce((sum, taskId) => sum + resolveTaskWeight(tasksById[taskId]), 0);
		const overweight = totalWeight !== null && totalWeight > maxWeight;
		const oversized = taskIds.length > maxTasks || overweight;
		if (oversized && mode === 'fail') {
			violations.push({ sourceWaveIndex, taskCount: taskIds.length, totalWeight });
		}

		/** @type {string[][]} */
		let chunks;
		/** @type {ChunkReason[]} */
		let chunkReasons;
		const policyGroups =
			policyCaps.length > 0 ? splitIntoPolicyGroups(orderedTaskIds, tasksById, policyCaps) : null;
		if (policyGroups === null) {
			({ chunks, chunkReasons } = packOrderedSlice({
				orderedTaskIds,
				tasksById,
				maxTasks,
				maxWeight,
				maxParallel,
				priorityByTask,
				softRankByTask,
				split: mode === 'split',
			}));
		} else {
			// SP-980: policy runs pack through the same machinery, then the run's
			// final chunk inherits the run's closure reason — the `policy:*` cap
			// that ended the run (`null` for the last run, nothing remains).
			chunks = [];
			chunkReasons = [];
			for (const group of policyGroups) {
				const packed = packOrderedSlice({
					orderedTaskIds: group.taskIds,
					tasksById,
					maxTasks,
					maxWeight,
					maxParallel,
					priorityByTask,
					softRankByTask,
					split: mode === 'split',
				});
				packed.chunkReasons[packed.chunkReasons.length - 1] = group.closedBy;
				chunks.push(...packed.chunks);
				chunkReasons.push(...packed.chunkReasons);
			}
		}

		const chunkCount = chunks.length;
		for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex++) {
			partitionedWaves.push(chunks[chunkIndex]);
			waveMetadata.push({
				sourceWaveIndex,
				chunkIndex,
				chunkCount,
				chunkReason: chunkReasons[chunkIndex] ?? null,
			});
		}
	}

	if (mode === 'fail' && violations.length > 0) {
		const capDescription =
			maxWeight === null
				? `Wave size cap exceeded (waves.maxTasks: ${maxTasks} tasks per wave):`
				: `Wave size/weight cap exceeded (waves.maxTasks: ${maxTasks} tasks per wave; waves.maxWeight: ${maxWeight} weight per wave):`;
		const lines = [
			capDescription,
			...violations.map(({ sourceWaveIndex, taskCount, totalWeight }) => {
				const weightDetail = totalWeight === null ? '' : `; weight ${totalWeight}`;
				return `  Wave ${sourceWaveIndex}: ${taskCount} tasks${weightDetail}`;
			}),
			'Use waves.mode "split" or split the task scope into smaller ready-sets.',
		];
		throw new Error(lines.join('\n'));
	}

	return { waves: partitionedWaves, waveMetadata };
}

/**
 * @param {string[]} taskScope
 * @param {string[][]} laneTaskScopes
 * @returns {boolean}
 */
function taskOverlapsLane(taskScope, laneTaskScopes) {
	for (const laneScope of laneTaskScopes) {
		if (fileScopesOverlap(taskScope, laneScope)) return true;
	}
	return false;
}

/**
 * Greedy lane packing using glob-aware overlap checks from file-scope.mjs.
 *
 * SP-994 / #470: when `softRankByTask` is given (the `softEdgeRank` map for a
 * non-empty `prefer` section), every output lane is re-ordered by soft rank —
 * a preferred predecessor runs before the tasks that prefer to follow it, even
 * when critical-path priority placed the follower earlier in the wave. The
 * sort is stable and rank-less tasks read as 0, so plans without soft edges
 * keep the greedy placement order byte-identical.
 *
 * @param {{ waves: string[][], tasksById: Record<string, { fileScope?: string[] }>, maxParallel: number, queueExcess?: boolean, softRankByTask?: import('./graph.mjs').SoftRankByTask | null }} args
 * @returns {Array<{ index: number, taskIds: string[], virtualLaneCount: number, ticks: Array<{ index: number, lanes: string[][] }>, laneAssignments: Record<string, { virtualLane: number, tick: number, laneInTick: number }> }>}
 */
export function assignLanesToWaves({ waves, tasksById, maxParallel, queueExcess = true, softRankByTask = null }) {
	const planned = [];

	for (let waveIndex = 0; waveIndex < waves.length; waveIndex++) {
		const rawWaveTaskIds = waves[waveIndex];
		const waveTaskIds = [];

		for (const taskId of rawWaveTaskIds) {
			const task = tasksById[taskId];
			if (!task) {
				throw new Error(`Missing task packet for ${taskId} during lane assignment`);
			}

			if (task.matrix && Array.isArray(task.matrix) && task.matrix.length > 0) {
				for (const row of task.matrix) {
					const rowId = deriveMatrixRowId(row, task.matrixColumns || []);
					const subTaskId = `${taskId}[${rowId}]`;
					waveTaskIds.push(subTaskId);
					if (!tasksById[subTaskId]) {
						tasksById[subTaskId] = {
							...task,
							taskId: subTaskId,
							matrixRow: row,
							parentTaskId: taskId
						};
					}
				}
			} else {
				waveTaskIds.push(taskId);
			}
		}

		/** @type {{ taskScopes: string[][], taskIds: string[] }} */
		const virtualLanes = [];

		/** @type {Record<string, { virtualLane: number, tick: number, laneInTick: number }>} */
		const laneAssignments = {};

		const virtualLaneForTask = {};

		for (const taskId of waveTaskIds) {
			const task = tasksById[taskId];

			const taskScope = Array.isArray(task.fileScope) ? task.fileScope : [];

			// Collect every virtual lane the task overlaps — not just the first
			// (SP-970 / #436). Lanes holding matrix rows of the same parent never
			// count as overlapping (rows of one parent stay parallel by design).
			const overlappedLaneIndices = [];
			for (let i = 0; i < virtualLanes.length; i++) {
				const lane = virtualLanes[i];

				const hasSameParent = lane.taskIds.some(id => {
					const other = tasksById[id];
					return other && other.parentTaskId && other.parentTaskId === task.parentTaskId;
				});

				if (!hasSameParent && taskOverlapsLane(taskScope, lane.taskScopes)) {
					overlappedLaneIndices.push(i);
				}
			}

			if (overlappedLaneIndices.length === 0) {
				// Zero overlaps: fresh virtual lane.
				virtualLanes.push({ taskScopes: [taskScope], taskIds: [taskId] });
				virtualLaneForTask[taskId] = virtualLanes.length - 1;
			} else {
				// One or several overlaps: merge every overlapped lane into the
				// lowest-indexed one so no two surviving lanes can overlap and
				// share a tick. Absorbed lanes keep their task order; the new
				// task is appended last.
				const target = virtualLanes[overlappedLaneIndices[0]];
				for (let k = 1; k < overlappedLaneIndices.length; k++) {
					const absorbed = virtualLanes[overlappedLaneIndices[k]];
					target.taskScopes.push(...absorbed.taskScopes);
					target.taskIds.push(...absorbed.taskIds);
				}
				// Remove absorbed lanes from the highest index down so the
				// remaining indices stay valid during removal.
				for (let k = overlappedLaneIndices.length - 1; k >= 1; k--) {
					virtualLanes.splice(overlappedLaneIndices[k], 1);
				}
				target.taskScopes.push(taskScope);
				target.taskIds.push(taskId);
				// Renumber the assignment map from the surviving lanes so virtual
				// lane indices stay dense and ordered for tick packing.
				for (let i = 0; i < virtualLanes.length; i++) {
					for (const id of virtualLanes[i].taskIds) {
						virtualLaneForTask[id] = i;
					}
				}
			}
		}

		const virtualLaneCount = virtualLanes.length;
		const tickCount = queueExcess ? Math.ceil(virtualLaneCount / maxParallel) : 1;

		const ticks = Array.from({ length: tickCount }, (_, t) => {
			return {
				index: t,
				lanes: Array.from({ length: maxParallel }, () => []),
			};
		});

		for (const taskId of waveTaskIds) {
			const virtualLane = virtualLaneForTask[taskId];
			const tick = queueExcess ? Math.floor(virtualLane / maxParallel) : 0;
			const laneInTick = virtualLane % maxParallel;
			laneAssignments[taskId] = { virtualLane, tick, laneInTick };
			ticks[tick].lanes[laneInTick].push(taskId);
		}

		// SP-994 / #470: lane placement follows wave order, and critical-path
		// priority may legitimately place a soft-edge follower before its
		// preferred predecessor. Re-ordering each output lane by soft rank
		// (stable) makes the predecessor run first without moving tasks across
		// lanes, ticks, or waves.
		if (softRankByTask) {
			for (const tick of ticks) {
				for (const lane of tick.lanes) {
					if (lane.length > 1) {
						lane.sort((a, b) => (softRankByTask[a] ?? 0) - (softRankByTask[b] ?? 0));
					}
				}
			}
		}

		planned.push({
			index: waveIndex,
			taskIds: waveTaskIds,
			virtualLaneCount,
			ticks,
			laneAssignments,
		});
	}

	return planned;
}

/**
 * @typedef {import('./file-scope.mjs').FileScopeOverlapPair} FileScopeOverlapPair
 */

/**
 * Detect same-wave file-scope overlaps and assign lanes that serialize conflicts.
 *
 * @param {{ waves: string[][], tasksById: Record<string, { fileScope?: string[] }>, maxParallel: number, queueExcess?: boolean, softRankByTask?: import('./graph.mjs').SoftRankByTask | null }} args
 * @returns {{ waves: ReturnType<typeof assignLanesToWaves>, fileScopeOverlaps: FileScopeOverlapPair[] }}
 */
export function planWaves({ waves, tasksById, maxParallel, queueExcess = true, softRankByTask = null }) {
	const fileScopeOverlaps = findWaveFileScopeOverlaps(waves, tasksById);
	const wavesWithLanes = assignLanesToWaves({
		waves,
		tasksById,
		maxParallel,
		queueExcess,
		softRankByTask,
	});

	return { waves: wavesWithLanes, fileScopeOverlaps };
}

/**
 * Human-readable overlap report lines for plan output consumers.
 *
 * @param {FileScopeOverlapPair[]} overlaps
 * @returns {string[]}
 */
export function formatFileScopeOverlapWarnings(overlaps) {
	if (!Array.isArray(overlaps) || overlaps.length === 0) {
		return [];
	}

	const lines = ['File scope overlaps (tasks serialized to the same lane):'];
	for (const overlap of overlaps) {
		lines.push(`  Wave ${overlap.waveIndex}: ${overlap.taskA} ↔ ${overlap.taskB}`);
	}
	return lines;
}

/** Topological waves with more than this many tasks trigger a planner warning (FR-STA-12 / issue #143). */
export const WAVE_SIZE_WARN_THRESHOLD = 8;

/**
 * Collect warning lines when any wave exceeds the task limit.
 * Mega-waves stall pi workers (Phase 15 / SP-086–088).
 *
 * @param {string[][]} waves
 * @returns {string[]}
 */
export function collectWaveSizeWarnings(waves) {
	if (!Array.isArray(waves) || waves.length === 0) {
		return [];
	}

	/** @type {Array<{ waveIndex: number, taskCount: number }>} */
	const oversized = [];
	for (let waveIndex = 0; waveIndex < waves.length; waveIndex++) {
		const taskIds = waves[waveIndex];
		const taskCount = Array.isArray(taskIds) ? taskIds.length : 0;
		if (taskCount > WAVE_SIZE_WARN_THRESHOLD) {
			oversized.push({ waveIndex, taskCount });
		}
	}

	if (oversized.length === 0) {
		return [];
	}

	const lines = [
		`Wave size warning: ${oversized.length} wave(s) exceed ${WAVE_SIZE_WARN_THRESHOLD} tasks (mega-waves stall pi workers):`,
	];
	for (const { waveIndex, taskCount } of oversized) {
		lines.push(`  Wave ${waveIndex}: ${taskCount} tasks`);
	}
	lines.push(
		'  Split waves per create-spine-tasks guidance (prefer ≤4 M-sized tasks per wave; see skills/create-spine-tasks/SKILL.md).',
	);
	return lines;
}
