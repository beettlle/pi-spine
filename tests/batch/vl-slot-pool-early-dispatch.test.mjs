import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { readJournalEvents } from "../../src/batch/journal.mjs";
import { startBatch } from "../../src/batch/engine.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

/**
 * SP-900 — stub-worker regressions for VL slot-pool early dispatch (#358).
 *
 * Case A proves early dispatch: with `maxParallel: 2` and three
 * disjoint-scope same-wave VLs, the third VL starts on the freed slot
 * *before* the long peer's serial queue settles (no tick-barrier wait).
 * Case B proves overlap serialization: overlapping-scope tasks stay on one
 * VL/slot and two scope-overlapping VLs never run concurrently.
 *
 * Pre-#358 mental check (why these assertions discriminate): the old tick
 * barrier ran each tick's lanes to a `Promise.all` stop, so a VL in a later
 * tick could only start after *every* tick-0 lane — including the long
 * peer's whole serial queue — had settled. Assertions of the form
 * "third VL started before the long peer completed" fail under tick-barrier
 * semantics; overlap assertions "blocked VL started only after the
 * overlapping VL fully settled" also fail because the old loop dispatched
 * per-lane without a dispatch-time overlap check (it relied on planner
 * packing alone).
 */

const STUB_DELAY_MS = "700";

function writeSmokeTaskScopePaths(projectRoot, taskId, fileScopePaths) {
	const folder = path.join(projectRoot, "spine-tasks", `${taskId}-smoke`);
	fs.mkdirSync(folder, { recursive: true });
	const scopeBullets = fileScopePaths.map((scopePath) => `- \`${scopePath}\``).join("\n");
	fs.writeFileSync(
		path.join(folder, "PROMPT.md"),
		`# Task: ${taskId} — Smoke

## Mission
Smoke task for VL slot-pool dispatch tests.

## Dependencies
- **None**

## File Scope
${scopeBullets}

## Steps
### Step 0: Done
- [ ] one

### Step 1: Testing & Verification
- [ ] run tests

## Completion Criteria
- [ ] done

## Do NOT
- touch unrelated files
`,
		"utf-8",
	);
}

function writeDependencies(projectRoot, tasks) {
	fs.writeFileSync(
		path.join(projectRoot, "spine-tasks", "dependencies.json"),
		JSON.stringify({ version: 1, tasks }, null, 2),
		"utf-8",
	);
}

function setMaxParallel(projectRoot, maxParallel) {
	const configPath = path.join(projectRoot, ".spine", "spine-config.json");
	const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
	config.lanes = { ...config.lanes, maxParallel, queueExcess: true };
	fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf-8");
}

function execCommit(projectRoot, message) {
	execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
	execFileSync("git", ["commit", "-m", message], { cwd: projectRoot, stdio: "ignore" });
}

/** @param {string} laneNumber */
function laneIdForNumber(laneNumber) {
	return `lane-${laneNumber}`;
}

/**
 * First (start) and last (end) journal timestamps per task id, restricted to
 * the given ids. Uses journal append order for ties (appends are ordered by
 * actual completion sequence).
 *
 * @param {Array<Record<string, any>>} events Journal events.
 * @param {string[]} taskIds Task ids to collect intervals for.
 * @returns {Map<string, { start: string | null, end: string | null }>}
 */
function collectTaskIntervals(events, taskIds) {
	const intervals = new Map(taskIds.map((taskId) => [taskId, { start: null, end: null }]));
	for (const event of events) {
		const interval = intervals.get(event.taskId);
		if (!interval) continue;
		if (event.type === "task.started" && interval.start === null) {
			interval.start = event.timestamp;
		}
		if (
			(event.type === "task.completed" || event.type === "task.skipped_done_on_disk") &&
			interval.end === null
		) {
			interval.end = event.timestamp;
		}
	}
	return intervals;
}

/**
 * Maximum number of simultaneously "running" tasks across the given
 * intervals (sweep line over ISO timestamps, which compare lexicographically).
 * Two intervals touch at a shared boundary without overlapping: a task that
 * starts exactly when another ends does not count as concurrent.
 *
 * @param {Array<{ start: string | null, end: string | null }>} intervals
 * @returns {number}
 */
function maxConcurrentTasks(intervals) {
	const points = [];
	for (const { start, end } of intervals) {
		if (start === null || end === null) continue;
		points.push([start, 1], [end, -1]);
	}
	// At identical timestamps, process ends (-1) before starts (+1) so
	// back-to-back intervals on one slot never count as concurrent.
	points.sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] < b[0] ? -1 : 1));
	let current = 0;
	let max = 0;
	for (const [, delta] of points) {
		current += delta;
		if (current > max) max = current;
	}
	return max;
}

function intervalsOverlap(a, b) {
	if (!a.start || !a.end || !b.start || !b.end) return false;
	return a.start < b.end && b.start < a.end;
}

/**
 * Standard env save/restore around a `startBatch` stub run.
 *
 * @param {object} params
 * @param {string} params.projectRoot
 * @param {string} params.scope Space-separated task ids.
 * @returns {Promise<{ ok: boolean, batchId?: string, output?: string, error?: string }>}
 */
async function runStubBatch({ projectRoot, scope }) {
	const prevStub = process.env.SPINE_WORKER_STUB;
	const prevDelay = process.env.SPINE_WORKER_STUB_DELAY_MS;
	const oldIsWorker = process.env.SPINE_IS_WORKER;
	process.env.SPINE_WORKER_STUB = "1";
	process.env.SPINE_WORKER_STUB_DELAY_MS = STUB_DELAY_MS;
	delete process.env.SPINE_IS_WORKER;
	try {
		return await startBatch({ projectRoot, scope, skipPreflight: true });
	} finally {
		if (prevStub === undefined) delete process.env.SPINE_WORKER_STUB;
		else process.env.SPINE_WORKER_STUB = prevStub;
		if (prevDelay === undefined) delete process.env.SPINE_WORKER_STUB_DELAY_MS;
		else process.env.SPINE_WORKER_STUB_DELAY_MS = prevDelay;
		if (oldIsWorker) process.env.SPINE_IS_WORKER = oldIsWorker;
	}
}

test("maxParallel 2 with three disjoint VLs: third VL starts on the freed slot before the long peer completes", async () => {
	const projectRoot = await initGitRepo("spine-vl-early-dispatch-");
	try {
		// Packing (assignLanesToWaves first-fit: a task joins a VL only when its
		// scopes overlap that VL): TP-941 → vl-0, TP-942 + TP-943 (same scope) →
		// vl-1 (two-task serial queue = the long peer), TP-944 → vl-2.
		writeSmokeTaskScopePaths(projectRoot, "TP-941", ["src/pool-a/**"]);
		writeSmokeTaskScopePaths(projectRoot, "TP-942", ["src/pool-b/**"]);
		writeSmokeTaskScopePaths(projectRoot, "TP-943", ["src/pool-b/**"]);
		writeSmokeTaskScopePaths(projectRoot, "TP-944", ["src/pool-c/**"]);
		writeDependencies(projectRoot, { "TP-941": [], "TP-942": [], "TP-943": [], "TP-944": [] });
		setMaxParallel(projectRoot, 2);
		execCommit(projectRoot, "vl early dispatch tasks");

		const result = await runStubBatch({ projectRoot, scope: "TP-941 TP-942 TP-943 TP-944" });
		assert.equal(result.ok, true, result.output ?? result.error);

		const events = readJournalEvents(projectRoot, result.batchId);
		const intervals = collectTaskIntervals(events, ["TP-941", "TP-942", "TP-943", "TP-944"]);
		for (const [taskId, interval] of intervals) {
			assert.ok(interval.start, `${taskId} started`);
			assert.ok(interval.end, `${taskId} completed`);
		}

		// The long peer is vl-1's serial queue: TP-942 then TP-943.
		assert.ok(
			intervals.get("TP-943").start >= intervals.get("TP-942").end,
			"vl-1 runs its serial queue in order (TP-942 before TP-943)",
		);

		// Early dispatch proof (fails under pre-#358 tick-barrier semantics,
		// where TP-944 could only start after tick 0's Promise.all stop —
		// i.e. after TP-943 completed): TP-944 must start while the long
		// peer's queue is still unfinished.
		assert.ok(
			intervals.get("TP-944").start < intervals.get("TP-943").end,
			`TP-944 started (${intervals.get("TP-944").start}) before the long peer finished (${intervals.get("TP-943").end})`,
		);

		// TP-944 took a genuinely freed slot: it starts only after the first
		// of the two initial tasks (TP-941 / TP-942) has ended.
		const firstEnd = [intervals.get("TP-941").end, intervals.get("TP-942").end].sort()[0];
		assert.ok(
			intervals.get("TP-944").start >= firstEnd,
			`TP-944 started (${intervals.get("TP-944").start}) after the first slot freed (${firstEnd})`,
		);

		// maxParallel slot-pool cap: never more than 2 tasks in flight.
		const concurrent = maxConcurrentTasks([...intervals.values()]);
		assert.ok(
			concurrent <= 2,
			`expected at most 2 concurrent tasks with maxParallel 2, saw ${concurrent}`,
		);

		// TP-944 ran on one of the two provisioned physical slots.
		const tp944Start = events.find(
			(event) => event.type === "task.started" && event.taskId === "TP-944",
		);
		assert.ok(
			tp944Start && [laneIdForNumber(1), laneIdForNumber(2)].includes(tp944Start.laneId),
			`TP-944 bound to a maxParallel slot, got ${tp944Start?.laneId}`,
		);

		// Disjoint scopes: a freed slot always had dispatchable work — no
		// idle-slot conflict-wait may appear in this run (#358 idle-slot waste).
		const conflictWaits = events.filter((event) => event.type === "lane.slot_conflict_wait");
		assert.equal(
			conflictWaits.length,
			0,
			`disjoint VLs must never conflict-wait, saw ${JSON.stringify(conflictWaits)}`,
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("overlapping-scope pair serializes on one VL slot despite free slots and never runs concurrently", async () => {
	const projectRoot = await initGitRepo("spine-vl-overlap-serial-");
	try {
		// Identical scopes pack both tasks onto vl-0. maxParallel 4 leaves
		// three slots free, proving serialization comes from the overlap,
		// not slot scarcity.
		writeSmokeTaskScopePaths(projectRoot, "TP-951", ["src/pool-serial/**"]);
		writeSmokeTaskScopePaths(projectRoot, "TP-952", ["src/pool-serial/**"]);
		writeDependencies(projectRoot, { "TP-951": [], "TP-952": [] });
		setMaxParallel(projectRoot, 4);
		execCommit(projectRoot, "vl overlap serial tasks");

		const result = await runStubBatch({ projectRoot, scope: "TP-951 TP-952" });
		assert.equal(result.ok, true, result.output ?? result.error);

		const events = readJournalEvents(projectRoot, result.batchId);

		// SP-898 bind: the two-task VL journals lane.tasks_serialized with the
		// physical slot it was bound to.
		const serialized = events.find((event) => event.type === "lane.tasks_serialized");
		assert.ok(serialized, "expected lane.tasks_serialized journal event");
		assert.deepEqual(serialized.payload?.taskIds, ["TP-951", "TP-952"]);
		assert.equal(serialized.payload?.laneNumber, 1, "packed VL bound to slot 1");

		const intervals = collectTaskIntervals(events, ["TP-951", "TP-952"]);
		for (const [taskId, interval] of intervals) {
			assert.ok(interval.start, `${taskId} started`);
			assert.ok(interval.end, `${taskId} completed`);
		}

		assert.ok(
			intervals.get("TP-952").start >= intervals.get("TP-951").end,
			"TP-952 started only after TP-951 ended on the shared slot",
		);
		assert.equal(
			intervalsOverlap(intervals.get("TP-951"), intervals.get("TP-952")),
			false,
			"overlapping-scope tasks must never run concurrently",
		);

		// Exactly one physical slot (worktree) was used despite free slots.
		const laneIds = new Set(
			events
				.filter((event) => event.type === "task.started")
				.map((event) => event.laneId),
		);
		assert.deepEqual(
			[...laneIds],
			[laneIdForNumber(1)],
			`both tasks must serialize on lane-1, saw ${[...laneIds].join(", ")}`,
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("never two overlapping VLs concurrent: transitive overlap conflict-waits until the running VL fully settles", async () => {
	const projectRoot = await initGitRepo("spine-vl-overlap-block-");
	try {
		// Packing: TP-961 → vl-0 (a), TP-962 → vl-1 (b, disjoint at pack
		// time), TP-963 (a+b) joins vl-0 — so vl-0's accumulated scopes (a,
		// a+b) transitively overlap vl-1 (b). Dispatch-time overlap checks
		// (SP-897/SP-903) must hold vl-1 until vl-0 fully settles, even with
		// free slots (maxParallel 4).
		writeSmokeTaskScopePaths(projectRoot, "TP-961", ["src/pool-mix-a/**"]);
		writeSmokeTaskScopePaths(projectRoot, "TP-962", ["src/pool-mix-b/**"]);
		writeSmokeTaskScopePaths(projectRoot, "TP-963", ["src/pool-mix-a/**", "src/pool-mix-b/**"]);
		writeDependencies(projectRoot, { "TP-961": [], "TP-962": [], "TP-963": [] });
		setMaxParallel(projectRoot, 4);
		execCommit(projectRoot, "vl overlap block tasks");

		const result = await runStubBatch({ projectRoot, scope: "TP-961 TP-962 TP-963" });
		assert.equal(result.ok, true, result.output ?? result.error);

		const events = readJournalEvents(projectRoot, result.batchId);
		const intervals = collectTaskIntervals(events, ["TP-961", "TP-962", "TP-963"]);
		for (const [taskId, interval] of intervals) {
			assert.ok(interval.start, `${taskId} started`);
			assert.ok(interval.end, `${taskId} completed`);
		}

		// vl-0 held its slot for its whole serial queue (TP-961 then TP-963).
		assert.ok(
			intervals.get("TP-963").start >= intervals.get("TP-961").end,
			"vl-0 runs TP-961 before TP-963 on its slot",
		);

		// The blocked vl-1 (TP-962) starts only after every overlapping vl-0
		// task ended (fails under pre-#358 semantics, which dispatched vl-1
		// alongside vl-0 without a dispatch-time overlap check).
		assert.ok(
			intervals.get("TP-962").start >= intervals.get("TP-961").end &&
				intervals.get("TP-962").start >= intervals.get("TP-963").end,
			`TP-962 started (${intervals.get("TP-962").start}) only after vl-0 fully settled (TP-961 end ${intervals.get("TP-961").end}, TP-963 end ${intervals.get("TP-963").end})`,
		);

		// Never two overlapping VLs concurrent: TP-962's interval intersects
		// neither vl-0 task's interval.
		assert.equal(
			intervalsOverlap(intervals.get("TP-962"), intervals.get("TP-961")),
			false,
			"TP-962 must not overlap TP-961",
		);
		assert.equal(
			intervalsOverlap(intervals.get("TP-962"), intervals.get("TP-963")),
			false,
			"TP-962 must not overlap TP-963",
		);

		// The hold was journaled as a conflict-wait naming the blocked VL
		// while slots were free (SP-897 payload, SP-903 emission).
		const conflict = events.find((event) => event.type === "lane.slot_conflict_wait");
		assert.ok(conflict, "expected lane.slot_conflict_wait journal event");
		assert.equal(conflict.payload?.reason, "scope_conflict");
		assert.ok(
			conflict.payload?.slot >= 1 && conflict.payload?.slot <= 4,
			"conflict-wait names the idle physical slot",
		);
		assert.ok(
			conflict.payload?.blockedByOverlap?.some((entry) => entry.vlId === "vl-1"),
			`conflict-wait names blocked vl-1: ${JSON.stringify(conflict.payload)}`,
		);
		const tp962Start = events.find(
			(event) => event.type === "task.started" && event.taskId === "TP-962",
		);
		assert.ok(
			conflict.timestamp <= tp962Start.timestamp,
			"conflict-wait journaled before the blocked VL started",
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
