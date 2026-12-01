// @ts-nocheck
/**
 * SP-897 — VL slot-pool dispatch helper (#358 partial).
 *
 * Unit tests lock the dispatch invariants before the engine wire step
 * (SP-903): ready-VL selection, running-scope overlap exclusion, same-VL
 * serial queue semantics, `maxParallel` slot-pool cap, and the conflict-wait
 * journal payload (slot free but no non-conflicting VL) vs true idle.
 */

import assert from "node:assert/strict";
import test from "node:test";

import {
	VL_SLOT_CONFLICT_WAIT_EVENT,
	buildConflictWaitPayload,
	createVlSlotPool,
	scopesOverlap,
	selectReadyVl,
} from "../../src/batch/engine-lanes/vl-slot-dispatch.mjs";

import { fileScopesOverlap } from "../../src/planner/file-scope.mjs";

/* ------------------------------------------------------------------ */
/* Scope normalization + overlap                                       */
/* ------------------------------------------------------------------ */

test("scopesOverlap matches the planner's glob-aware overlap predicate", () => {
	assert.equal(fileScopesOverlap(["src/batch/engine.mjs"], ["src/batch/engine.mjs"]), true);
	assert.equal(scopesOverlap(["src/batch/engine.mjs"], ["src/batch/engine.mjs"]), true);
	assert.equal(scopesOverlap(["src\\batch\\engine.mjs"], ["src/batch/engine.mjs"]), true);
	assert.equal(scopesOverlap(["src/batch/", "tests/"], ["tests/"]), true);
	assert.equal(scopesOverlap(["src/**"], ["src/batch/engine.mjs"]), true);
	assert.equal(scopesOverlap(["src/batch/engine.mjs"], ["src/planner/waves.mjs"]), false);
});

test("scopesOverlap detects shared entries and rejects disjoint sets", () => {
	assert.equal(scopesOverlap(["src/batch/engine.mjs"], ["src/batch/engine.mjs"]), true);
	assert.equal(scopesOverlap(["src\\batch\\engine.mjs"], ["src/batch/engine.mjs"]), true);
	assert.equal(scopesOverlap(["src/batch/", "tests/"], ["tests/"]), true);
	assert.equal(scopesOverlap(["src/batch/engine.mjs"], ["src/planner/waves.mjs"]), false);
});

test("scopesOverlap: empty or missing scope sets never overlap", () => {
	assert.equal(scopesOverlap([], ["src/"]), false);
	assert.equal(scopesOverlap(["src/"], []), false);
	assert.equal(scopesOverlap(undefined, ["src/"]), false);
	assert.equal(scopesOverlap(["src/"], null), false);
});

/* ------------------------------------------------------------------ */
/* selectReadyVl: dispatch / overlap skip / serial queue / idle        */
/* ------------------------------------------------------------------ */

test("selectReadyVl picks the first ready VL disjoint from running scopes", () => {
	const running = [{ vlId: "vl-a", scopes: ["src/batch/engine.mjs"] }];
	const ready = [
		{ vlId: "vl-b", scopes: ["src/batch/engine.mjs"] },
		{ vlId: "vl-c", scopes: ["docs/PRD.md"] },
	];

	const selection = selectReadyVl(ready, running);

	assert.equal(selection.status, "dispatch");
	assert.equal(selection.vl.vlId, "vl-c");
	assert.deepEqual(selection.blocked, [{ vlId: "vl-b", overlapsWith: "vl-a" }]);
	assert.deepEqual(selection.waitingOn, []);
});

test("selectReadyVl skips overlapping VLs and returns the next disjoint VL", () => {
	const running = [
		{ vlId: "vl-a", scopes: ["src/batch/", "tests/batch/"] },
		{ vlId: "vl-b", scopes: ["src/planner/"] },
	];
	const ready = [
		{ vlId: "vl-x", scopes: ["src/batch/engine.mjs"] },
		{ vlId: "vl-y", scopes: ["src/planner/waves.mjs"] },
		{ vlId: "vl-z", scopes: ["dashboard/"] },
	];

	const selection = selectReadyVl(ready, running);

	assert.equal(selection.status, "dispatch");
	assert.equal(selection.vl.vlId, "vl-z");
	assert.deepEqual(selection.blocked, [
		{ vlId: "vl-x", overlapsWith: "vl-a" },
		{ vlId: "vl-y", overlapsWith: "vl-b" },
	]);
});

test("selectReadyVl never re-dispatches a running VL (same-VL serial queue)", () => {
	const running = [{ vlId: "vl-a", scopes: ["src/batch/"] }];
	const ready = [
		{ vlId: "vl-a", scopes: ["src/batch/", "tests/"] },
		{ vlId: "vl-b", scopes: ["src/planner/"] },
	];

	const selection = selectReadyVl(ready, running);

	assert.equal(selection.status, "dispatch");
	assert.equal(selection.vl.vlId, "vl-b");
	assert.deepEqual(selection.blocked, []);
	assert.deepEqual(selection.waitingOn, ["vl-a"]);
});

test("selectReadyVl returns conflict-wait when every remaining VL is blocked", () => {
	const running = [{ vlId: "vl-a", scopes: ["src/batch/"] }];
	const ready = [{ vlId: "vl-b", scopes: ["src/batch/engine.mjs"] }];

	const selection = selectReadyVl(ready, running);

	assert.equal(selection.status, "conflict-wait");
	assert.equal(selection.vl, null);
	assert.deepEqual(selection.blocked, [{ vlId: "vl-b", overlapsWith: "vl-a" }]);
	assert.deepEqual(selection.waitingOn, []);
});

test("selectReadyVl returns conflict-wait when the only ready VL is serial-queued", () => {
	const running = [{ vlId: "vl-a", scopes: ["src/batch/"] }];
	const ready = [{ vlId: "vl-a", scopes: ["src/batch/", "docs/"] }];

	const selection = selectReadyVl(ready, running);

	assert.equal(selection.status, "conflict-wait");
	assert.deepEqual(selection.blocked, []);
	assert.deepEqual(selection.waitingOn, ["vl-a"]);
});

test("selectReadyVl returns idle when no VLs are ready (vs conflict-wait)", () => {
	assert.equal(selectReadyVl([], []).status, "idle");
	assert.equal(selectReadyVl([], [{ vlId: "vl-a", scopes: ["src/"] }]).status, "idle");
});

test("selectReadyVl with no running work dispatches the first ready VL", () => {
	const ready = [
		{ vlId: "vl-a", scopes: ["src/"] },
		{ vlId: "vl-b", scopes: ["src/"] },
	];

	const selection = selectReadyVl(ready, []);

	assert.equal(selection.status, "dispatch");
	assert.equal(selection.vl.vlId, "vl-a");
});

/* ------------------------------------------------------------------ */
/* Slot pool: maxParallel cap, FIFO wake, clamping, release tolerance  */
/* ------------------------------------------------------------------ */

test("createVlSlotPool hands out distinct slots up to maxParallel", () => {
	const pool = createVlSlotPool(2);

	assert.equal(pool.max, 2);
	assert.equal(pool.tryAcquire(), 1);
	assert.equal(pool.tryAcquire(), 2);
	assert.equal(pool.tryAcquire(), null);
	assert.equal(pool.runningCount(), 2);
	assert.equal(pool.freeSlotCount(), 0);
});

test("createVlSlotPool acquire waits past maxParallel until release, FIFO", async () => {
	const pool = createVlSlotPool(1);
	const order = [];

	const held = await pool.acquire();
	const w1 = pool.acquire().then((slot) => order.push(["w1", slot]));
	const w2 = pool.acquire().then((slot) => order.push(["w2", slot]));
	await new Promise((resolve) => setImmediate(resolve));
	assert.deepEqual(order, []);
	assert.equal(pool.runningCount(), 1);

	pool.release(held);
	await w1;
	assert.deepEqual(order, [["w1", 1]]);
	assert.equal(pool.runningCount(), 1);

	pool.release(1);
	await w2;
	assert.deepEqual(order, [["w1", 1], ["w2", 1]]);
	assert.equal(pool.runningCount(), 1);
	pool.release(1);
	assert.equal(pool.runningCount(), 0);
});

test("createVlSlotPool clamps missing/zero/negative maxParallel to a single slot", () => {
	for (const maxParallel of [0, undefined, -3, NaN]) {
		const pool = createVlSlotPool(maxParallel);
		assert.equal(pool.max, 1);
		assert.equal(pool.tryAcquire(), 1);
		assert.equal(pool.tryAcquire(), null);
		pool.release(1);
		assert.equal(pool.freeSlotCount(), 1);
	}
});

test("createVlSlotPool release ignores unknown, fractional, and double releases", () => {
	const pool = createVlSlotPool(2);
	const slot = pool.tryAcquire();

	assert.doesNotThrow(() => pool.release(99));
	assert.doesNotThrow(() => pool.release(Number.NaN));
	assert.doesNotThrow(() => pool.release(1.5));
	pool.release(slot);
	assert.doesNotThrow(() => pool.release(slot));
	assert.equal(pool.runningCount(), 0);
});

test("createVlSlotPool released slot is reacquirable at the same number", async () => {
	const pool = createVlSlotPool(3);
	const first = await pool.acquire();
	pool.release(first);
	const second = await pool.acquire();
	assert.equal(second, first);
});

/* ------------------------------------------------------------------ */
/* Conflict-wait journal payload                                       */
/* ------------------------------------------------------------------ */

test("buildConflictWaitPayload produces a journalable conflict-wait shape", () => {
	const selection = selectReadyVl(
		[{ vlId: "vl-b", scopes: ["src/batch/"] }, { vlId: "vl-a", scopes: ["src/batch/", "docs/"] }],
		[{ vlId: "vl-a", scopes: ["src/batch/"] }],
	);
	assert.equal(selection.status, "conflict-wait");

	const payload = buildConflictWaitPayload({
		slot: 2,
		blocked: selection.blocked,
		waitingOn: selection.waitingOn,
		runningVlIds: ["vl-a"],
		readyCount: 2,
	});

	assert.equal(payload.event, VL_SLOT_CONFLICT_WAIT_EVENT);
	assert.equal(payload.event, "lane.slot_conflict_wait");
	assert.equal(payload.slot, 2);
	assert.equal(payload.reason, "scope_conflict");
	assert.deepEqual(payload.blockedByOverlap, [{ vlId: "vl-b", overlapsWith: "vl-a" }]);
	assert.deepEqual(payload.queuedBehindRunning, ["vl-a"]);
	assert.deepEqual(payload.runningVlIds, ["vl-a"]);
	assert.equal(payload.readyCount, 2);
});

test("buildConflictWaitPayload tolerates missing params and negative readyCount", () => {
	const payload = buildConflictWaitPayload();
	assert.equal(payload.event, "lane.slot_conflict_wait");
	assert.equal(payload.slot, null);
	assert.deepEqual(payload.blockedByOverlap, []);
	assert.deepEqual(payload.queuedBehindRunning, []);
	assert.deepEqual(payload.runningVlIds, []);
	assert.equal(payload.readyCount, 0);

	assert.equal(buildConflictWaitPayload({ readyCount: -5 }).readyCount, 0);
});
