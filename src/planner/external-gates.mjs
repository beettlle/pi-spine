/**
 * External-gate held-task resolver (SP-986 / partial #469).
 *
 * Decides which tasks are held before dispatch: by a manual operator hold
 * (SP-985), by a tracker issue still open under `blockedUntilClosed` (SP-984,
 * looked up through the SP-995 resolver), or because a transitive hard
 * dependency is held. Everything is computed purely from the inputs — no
 * `gh` calls and no file reads: the issue-state lookup is injected as
 * `resolveIssueState` (SP-995 owns it) and the holds come pre-read as the
 * `readTaskHolds` shape (SP-985 owns I/O).
 *
 * Fail closed: an unreadable holds file (`holdsError`), a missing issue-state
 * resolver, an `unknown` issue state, or a throwing resolver all keep tasks
 * held — nothing here can silently release a task. A ref only releases its
 * task when the resolver explicitly reports `closed`.
 *
 * Pure module: no I/O, no planner wiring. SP-987 / SP-996 own the
 * integration into `buildPlan` and batch start.
 */

/**
 * One `**Blocked Until Closed:**` issue ref as parsed by SP-984. `raw` may
 * be present on packet-sourced refs and is ignored here.
 *
 * @typedef {Object} IssueRef
 * @property {string|null} provider Tracker provider, or null for the configured default.
 * @property {number} number Positive issue number.
 * @property {string} [raw]
 */

/**
 * One operator hold, the `readTaskHolds` shape (SP-985). `heldAt` may be
 * present and is ignored here.
 *
 * @typedef {Object} TaskHold
 * @property {string} taskId
 * @property {string} reason
 * @property {string} [heldAt]
 */

/**
 * One reason a task is held.
 *
 * @typedef {Object} HeldBlocker
 * @property {"issue"|"hold"|"dependency"} kind
 * @property {IssueRef} [ref] Issue ref (`kind: "issue"`).
 * @property {"open"|"closed"|"unknown"} [state] Issue state (`kind: "issue"`).
 * @property {string} [error] Failure detail (`no_resolver`, resolver error, or holds-file error).
 * @property {string} [reason] Operator reason (`kind: "hold"`).
 * @property {string} [taskId] Held dependency ID (`kind: "dependency"`).
 */

/**
 * A held task with its resolved code (first applicable of `manual_hold`,
 * `external_gate_open`, `held_by_dependency`) and every blocker found.
 *
 * @typedef {Object} HeldTask
 * @property {"manual_hold"|"external_gate_open"|"held_by_dependency"} code
 * @property {HeldBlocker[]} blockers
 */

/** Code precedence: manual hold beats an open gate; an open gate beats dependency propagation. */
const CODE_MANUAL_HOLD = "manual_hold";
const CODE_EXTERNAL_GATE_OPEN = "external_gate_open";
const CODE_HELD_BY_DEPENDENCY = "held_by_dependency";

/**
 * Derive a held task's code from its blockers under the precedence order.
 *
 * @param {HeldBlocker[]} blockers
 * @returns {typeof CODE_MANUAL_HOLD | typeof CODE_EXTERNAL_GATE_OPEN | typeof CODE_HELD_BY_DEPENDENCY}
 */
function deriveHeldCode(blockers) {
	if (blockers.some((blocker) => blocker.kind === "hold")) return CODE_MANUAL_HOLD;
	if (blockers.some((blocker) => blocker.kind === "issue")) return CODE_EXTERNAL_GATE_OPEN;
	return CODE_HELD_BY_DEPENDENCY;
}

/**
 * Normalize one issue-state lookup result, failing closed: anything but an
 * explicit `open` / `closed` is treated as `unknown`.
 *
 * @param {unknown} result Raw `resolveIssueState` result.
 * @returns {{ state: "open"|"closed"|"unknown", error?: string }}
 */
function normalizeIssueState(result) {
	const record = /** @type {{ state?: unknown, error?: unknown } | null | undefined} */ (result);
	const state = record?.state === "open" || record?.state === "closed" ? record.state : "unknown";
	/** @type {{ state: "open"|"closed"|"unknown", error?: string }} */
	const normalized = { state };
	if (typeof record?.error === "string") normalized.error = record.error;
	return normalized;
}

/**
 * Resolve which tasks are held by external gates.
 *
 * Task-level sources, in code-precedence order:
 *
 * 1. **`manual_hold`** — a `holds` entry names the task, or `holdsError` is
 *    set (holds file unreadable), which holds *every* task with a blocker
 *    naming the error. Other reasons are still evaluated so the held entry
 *    keeps every blocker.
 * 2. **`external_gate_open`** — any `blockedUntilClosed` ref resolves to
 *    `open` or `unknown`. A ref that resolves to `closed` releases and adds
 *    no blocker. With `resolveIssueState` undefined, every declared ref
 *    counts as `unknown` with `error: "no_resolver"`; a throwing resolver is
 *    downgraded to `unknown` with the error text.
 * 3. **`held_by_dependency`** — a transitive hard dependency is held
 *    (`depsByTask[taskId]` lists hard dependency IDs). Propagation is a
 *    fixpoint, so a task held only through its own gate or hold still holds
 *    its dependents.
 *
 * Deterministic: blocker order follows the input array orders (holds, refs,
 * then direct dependencies); tasks iterate in `Object.keys` order.
 *
 * @param {Object} params
 * @param {Record<string, { blockedUntilClosed?: IssueRef[] } & Record<string, unknown>>} params.tasksById
 * @param {Record<string, string[]>} [params.depsByTask] Hard dependency IDs per task.
 * @param {TaskHold[]} [params.holds] Operator holds (`readTaskHolds` shape).
 * @param {string} [params.holdsError] Set when the holds file was unreadable (fail closed).
 * @param {((ref: IssueRef) => { state: "open"|"closed"|"unknown", error?: string }) | undefined} [params.resolveIssueState]
 * @returns {{ held: Record<string, HeldTask> }}
 */
export function resolveHeldTasks({ tasksById, depsByTask, holds, holdsError, resolveIssueState }) {
	/** @type {Record<string, HeldTask>} */
	const held = {};
	const taskIds = Object.keys(tasksById ?? {});
	if (taskIds.length === 0) return { held };

	const hasHoldsError = holdsError !== undefined && holdsError !== null;
	/** @type {Map<string, HeldBlocker[]>} */
	const directBlockers = new Map();

	for (const taskId of taskIds) {
		/** @type {HeldBlocker[]} */
		const blockers = [];

		if (hasHoldsError) {
			blockers.push({ kind: "hold", error: String(holdsError) });
		}
		for (const hold of Array.isArray(holds) ? holds : []) {
			if (hold?.taskId !== taskId) continue;
			/** @type {HeldBlocker} */
			const blocker = { kind: "hold" };
			if (typeof hold.reason === "string") blocker.reason = hold.reason;
			blockers.push(blocker);
		}

		const refs = Array.isArray(tasksById[taskId]?.blockedUntilClosed)
			? /** @type {IssueRef[]} */ (tasksById[taskId].blockedUntilClosed)
			: [];
		for (const ref of refs) {
			/** @type {IssueRef} */
			const cleanRef = { provider: ref?.provider ?? null, number: ref?.number };
			if (typeof resolveIssueState !== "function") {
				blockers.push({ kind: "issue", ref: cleanRef, state: "unknown", error: "no_resolver" });
				continue;
			}
			let result;
			try {
				result = resolveIssueState(cleanRef);
			} catch (error) {
				result = { state: "unknown", error: error instanceof Error ? error.message : String(error) };
			}
			const { state, error } = normalizeIssueState(result);
			if (state === "closed") continue; // Closed issue: the gate released; no blocker.
			/** @type {HeldBlocker} */
			const blocker = { kind: "issue", ref: cleanRef, state };
			if (error !== undefined) blocker.error = error;
			blockers.push(blocker);
		}

		if (blockers.length > 0) directBlockers.set(taskId, blockers);
	}

	// Seed the held set with directly held tasks, then propagate `held_by_dependency`
	// transitively. Each pass either marks at least one new task or terminates,
	// so the loop is bounded by the task count.
	/** @type {Set<string>} */
	const heldIds = new Set(directBlockers.keys());
	let changed = true;
	while (changed) {
		changed = false;
		for (const taskId of taskIds) {
			if (heldIds.has(taskId)) continue;
			const deps = Array.isArray(depsByTask?.[taskId]) ? /** @type {string[]} */ (depsByTask[taskId]) : [];
			if (deps.some((dep) => heldIds.has(dep))) {
				heldIds.add(taskId);
				changed = true;
			}
		}
	}

	for (const taskId of taskIds) {
		if (!heldIds.has(taskId)) continue;
		const blockers = [...(directBlockers.get(taskId) ?? [])];
		const deps = Array.isArray(depsByTask?.[taskId]) ? /** @type {string[]} */ (depsByTask[taskId]) : [];
		const seenDeps = new Set();
		for (const dep of deps) {
			if (seenDeps.has(dep) || !heldIds.has(dep)) continue;
			seenDeps.add(dep);
			blockers.push({ kind: "dependency", taskId: dep });
		}
		held[taskId] = { code: deriveHeldCode(blockers), blockers };
	}

	return { held };
}
