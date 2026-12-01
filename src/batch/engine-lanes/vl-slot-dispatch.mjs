/**
 * VL slot-pool dispatch helper (SP-897 / #358 partial).
 *
 * Selects the next ready virtual lane (VL) for a free physical slot in
 * `1..lanes.maxParallel` so the engine can replace tick barriers with
 * slot-pool dispatch (wire step is SP-903 — this module does not touch the
 * engine tick loop).
 *
 * Invariants locked here:
 *
 * 1. `lanes.maxParallel` caps in-flight VLs (physical slot pool).
 * 2. A ready VL whose scopes overlap any currently running VL's scopes is
 *    never dispatched while that work runs — never two overlapping VLs
 *    concurrent.
 * 3. Same-VL serial queue semantics: a VL holds at most one slot at a time;
 *    its remaining tasks wait behind the running task on that VL. Mid-run
 *    steal across the same-VL serial queue is out of scope (#358).
 * 4. Slot free but no dispatchable VL is distinguishable from true idle via
 *    a journalable conflict-wait payload (event `lane.slot_conflict_wait`).
 *
 * Slot mechanics mirror the matrix sub-lane pool
 * (`acquireLaneSlot` / `releaseLaneSlot` in `matrix.mjs`): lowest free slot,
 * FIFO wake on release, `maxParallel` clamped to at least 1. This module owns
 * its pool instance (created by the caller) instead of a state-keyed WeakMap
 * so matrix row scheduling stays untouched.
 *
 * Scope overlap delegates to the planner's glob-aware
 * `fileScopesOverlap` (`src/planner/file-scope.mjs`) — the exact predicate the
 * planner used to pack VLs — so dispatch can never run two VLs concurrently
 * that packing would have serialized onto one lane.
 */

import { fileScopesOverlap } from "../../planner/file-scope.mjs";

/**
 * Journal event name for "slot free but every remaining ready VL conflicts".
 * Emitted by the wire step (SP-903) via
 * `appendJournalEvent(projectRoot, batchId, VL_SLOT_CONFLICT_WAIT_EVENT, buildConflictWaitPayload(...))`.
 *
 * @type {"lane.slot_conflict_wait"}
 */
export const VL_SLOT_CONFLICT_WAIT_EVENT = "lane.slot_conflict_wait";

/**
 * A dispatch-ready virtual lane entry.
 *
 * @typedef {Object} VlDispatchEntry
 * @property {string | number | null} [vlId] Stable VL identity.
 * @property {string[]} [scopes] Accumulated file scopes for the VL.
 * @property {string[]} [taskIds] Ordered task queue for the VL (serial).
 */

/**
 * Selection result for `selectReadyVl`.
 *
 * @typedef {Object} VlSelection
 * @property {"dispatch" | "conflict-wait" | "idle"} status
 *   - `dispatch`: `vl` is the ready VL to bind to a free slot.
 *   - `conflict-wait`: slot would be free but nothing dispatchable — every
 *     remaining ready VL either overlaps running scopes (`blocked`) or is
 *     already running its own serial queue (`waitingOn`).
 *   - `idle`: no ready VLs at all.
 * @property {VlDispatchEntry | null} vl Selected VL when `status` is `dispatch`.
 * @property {Array<{ vlId: string | number | null, overlapsWith: string | number | null }>} blocked
 *   Ready VLs skipped because their scopes overlap running work (in ready order).
 * @property {Array<string | number | null>} waitingOn
 *   Ready VL ids already running — their remaining tasks stay serial-queued.
 */

/**
 * Whether two scope lists overlap, using the planner's glob-aware overlap
 * predicate (directory prefixes, `*`/`**` globs, brace expansion). Empty or
 * missing scope lists never overlap anything.
 *
 * @param {unknown} scopesA First scope list.
 * @param {unknown} scopesB Second scope list.
 * @returns {boolean}
 */
export function scopesOverlap(scopesA, scopesB) {
	const left = Array.isArray(scopesA) ? scopesA : [];
	const right = Array.isArray(scopesB) ? scopesB : [];
	if (left.length === 0 || right.length === 0) return false;
	return fileScopesOverlap(left, right);
}

/**
 * Select the next ready VL to bind to a free physical slot.
 *
 * Scans `readyVls` in queue order and returns the first VL that (a) is not
 * already running (same-VL serial queue) and (b) does not overlap any
 * currently running VL's scopes. VLs skipped along the way are reported in
 * `blocked` / `waitingOn` so callers can journal exactly why a free slot
 * could not take work.
 *
 * @param {VlDispatchEntry[]} readyVls Ready VLs in dispatch-priority order.
 * @param {VlDispatchEntry[]} [runningVls] VLs currently holding slots.
 * @returns {VlSelection}
 */
export function selectReadyVl(readyVls, runningVls = []) {
	const ready = Array.isArray(readyVls) ? readyVls.filter(Boolean) : [];
	const running = Array.isArray(runningVls) ? runningVls.filter(Boolean) : [];
	if (ready.length === 0) {
		return { status: "idle", vl: null, blocked: [], waitingOn: [] };
	}

	const runningIds = new Set(running.map((vl) => vl?.vlId));
	/** @type {Array<{ vlId: string | number | null, overlapsWith: string | number | null }>} */
	const blocked = [];
	/** @type {Array<string | number | null>} */
	const waitingOn = [];

	for (const vl of ready) {
		const vlId = vl?.vlId ?? null;
		if (runningIds.has(vlId)) {
			waitingOn.push(vlId);
			continue;
		}
		const conflicting = running.find((runVl) => scopesOverlap(vl?.scopes, runVl?.scopes));
		if (conflicting) {
			blocked.push({ vlId, overlapsWith: conflicting.vlId ?? null });
			continue;
		}
		return { status: "dispatch", vl, blocked, waitingOn };
	}

	return { status: "conflict-wait", vl: null, blocked, waitingOn };
}

/**
 * Physical slot pool sized `1..maxParallel` (matrix pool semantics, owned
 * instance). `acquire` waits FIFO when the pool is full; `release` hands the
 * freed slot to the oldest waiter.
 *
 * @typedef {Object} VlSlotPool
 * @property {number} max Configured pool size (clamped to ≥ 1).
 * @property {() => number | null} tryAcquire Take the lowest free slot now, or null.
 * @property {() => Promise<number>} acquire Take the lowest free slot, waiting FIFO until one frees.
 * @property {(slot: number) => void} release Return a slot; wakes the oldest waiter (FIFO).
 * @property {() => number} runningCount Slots currently in use.
 * @property {() => number} freeSlotCount Slots currently free.
 */

/**
 * Create a VL slot pool. Missing/zero/negative `maxParallel` clamps to a
 * single slot (mirrors the matrix pool).
 *
 * @param {number} maxParallel Configured `lanes.maxParallel`.
 * @returns {VlSlotPool}
 */
export function createVlSlotPool(maxParallel) {
	const max = Math.max(1, Math.floor(Number(maxParallel) || 1));
	/** @type {Set<number>} */
	const inUse = new Set();
	/** @type {Array<(slot: number) => void>} */
	const waiters = [];

	return {
		get max() {
			return max;
		},
		tryAcquire() {
			for (let slot = 1; slot <= max; slot++) {
				if (!inUse.has(slot)) {
					inUse.add(slot);
					return slot;
				}
			}
			return null;
		},
		acquire() {
			const slot = this.tryAcquire();
			if (slot !== null) return Promise.resolve(slot);
			return new Promise((resolve) => {
				waiters.push(resolve);
			});
		},
		release(slot) {
			const slotNumber = Number(slot);
			if (!Number.isInteger(slotNumber) || slotNumber < 1 || !inUse.has(slotNumber)) return;
			inUse.delete(slotNumber);
			const next = waiters.shift();
			if (next) {
				inUse.add(slotNumber);
				next(slotNumber);
			}
		},
		runningCount() {
			return inUse.size;
		},
		freeSlotCount() {
			return max - inUse.size;
		},
	};
}

/**
 * Journalable payload for a conflict-wait: a physical slot is free but no
 * ready VL can take it. Data only — pass alongside
 * `VL_SLOT_CONFLICT_WAIT_EVENT` to `appendJournalEvent`.
 *
 * @param {object} [params]
 * @param {number | null} [params.slot] Free slot number, when known.
 * @param {Array<{ vlId: string | number | null, overlapsWith: string | number | null }>} [params.blocked]
 *   Ready VLs skipped for scope overlap (from `selectReadyVl`).
 * @param {Array<string | number | null>} [params.waitingOn]
 *   Ready VL ids serial-queued behind their own running task.
 * @param {Array<string | number | null>} [params.runningVlIds] VL ids holding slots.
 * @param {number} [params.readyCount] Ready VLs remaining (dispatchable + blocked).
 * @returns {{ event: typeof VL_SLOT_CONFLICT_WAIT_EVENT, slot: number | null, reason: "scope_conflict", blockedByOverlap: Array<{ vlId: string | number | null, overlapsWith: string | number | null }>, queuedBehindRunning: Array<string | number | null>, runningVlIds: Array<string | number | null>, readyCount: number }}
 */
export function buildConflictWaitPayload({
	slot = null,
	blocked = [],
	waitingOn = [],
	runningVlIds = [],
	readyCount = 0,
} = {}) {
	return {
		event: VL_SLOT_CONFLICT_WAIT_EVENT,
		slot,
		reason: "scope_conflict",
		blockedByOverlap: Array.isArray(blocked) ? blocked : [],
		queuedBehindRunning: Array.isArray(waitingOn) ? waitingOn : [],
		runningVlIds: Array.isArray(runningVlIds) ? runningVlIds : [],
		readyCount: Math.max(0, Math.floor(Number(readyCount) || 0)),
	};
}
