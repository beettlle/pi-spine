import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { readJournalEvents } from "../../src/batch/journal.mjs";
import { startBatch } from "../../src/batch/engine.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

function writeSmokeTask(projectRoot, taskId, fileScopePath) {
	writeSmokeTaskScopePaths(projectRoot, taskId, [fileScopePath]);
}

function writeSmokeTaskScopePaths(projectRoot, taskId, fileScopePaths) {
	const folder = path.join(projectRoot, "spine-tasks", `${taskId}-smoke`);
	fs.mkdirSync(folder, { recursive: true });
	const scopeBullets = fileScopePaths.map((scopePath) => `- \`${scopePath}\``).join("\n");
	fs.writeFileSync(
		path.join(folder, "PROMPT.md"),
		`# Task: ${taskId} — Smoke

## Mission
Smoke task for lane execution tests.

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

function laneIdForNumber(laneNumber) {
	return `lane-${laneNumber}`;
}

function laneTaskStartOrder(events, laneNumber) {
	const laneId = laneIdForNumber(laneNumber);
	const ordered = [];
	for (const event of events) {
		if (event.laneId !== laneId) continue;
		if (event.type === "task.started") {
			ordered.push({ phase: "started", taskId: event.taskId, at: event.timestamp });
		}
		if (event.type === "task.completed" || event.type === "task.skipped_done_on_disk") {
			ordered.push({ phase: "ended", taskId: event.taskId, at: event.timestamp });
		}
	}
	return ordered;
}

test("startBatch serializes multiple tasks on one physical lane", async () => {
	const projectRoot = await initGitRepo("spine-engine-lane-serial-");
	const prevStub = process.env.SPINE_WORKER_STUB;
	process.env.SPINE_WORKER_STUB = "1";
	const oldIsWorker = process.env.SPINE_IS_WORKER;
	delete process.env.SPINE_IS_WORKER;
	try {
		writeSmokeTask(projectRoot, "TP-901", "src/shared/**");
		writeSmokeTask(projectRoot, "TP-902", "src/shared/utils/**");
		writeDependencies(projectRoot, { "TP-901": [], "TP-902": [] });
		setMaxParallel(projectRoot, 4);
		execCommit(projectRoot, "lane serial tasks");

		const result = await startBatch({
			projectRoot,
			scope: "TP-901 TP-902",
			skipPreflight: true,
		});
		assert.equal(result.ok, true, result.output ?? result.error);

		const events = readJournalEvents(projectRoot, result.batchId);
		const serialized = events.find((event) => event.type === "lane.tasks_serialized");
		assert.ok(serialized, "expected lane.tasks_serialized journal event");
		assert.equal(serialized.laneId, laneIdForNumber(1));
		assert.deepEqual(serialized.payload?.taskIds, ["TP-901", "TP-902"]);

		const order = laneTaskStartOrder(events, 1);
		const firstEnd = order.find((entry) => entry.taskId === "TP-901" && entry.phase === "ended");
		const secondStart = order.find((entry) => entry.taskId === "TP-902" && entry.phase === "started");
		assert.ok(firstEnd && secondStart);
		assert.ok(secondStart.at >= firstEnd.at, "second task must start after first task ends on same lane");
	} finally {
		if (prevStub === undefined) delete process.env.SPINE_WORKER_STUB;
		else process.env.SPINE_WORKER_STUB = prevStub;
		if (oldIsWorker) process.env.SPINE_IS_WORKER = oldIsWorker;
		await destroyGitRepo(projectRoot);
	}
});

test("startBatch runs disjoint-scope tasks on separate lanes in parallel", async () => {
	const projectRoot = await initGitRepo("spine-engine-lane-parallel-");
	const prevStub = process.env.SPINE_WORKER_STUB;
	process.env.SPINE_WORKER_STUB = "1";
	const oldIsWorker = process.env.SPINE_IS_WORKER;
	delete process.env.SPINE_IS_WORKER;
	try {
		writeSmokeTask(projectRoot, "TP-911", "src/lane-a/**");
		writeSmokeTask(projectRoot, "TP-912", "src/lane-b/**");
		writeDependencies(projectRoot, { "TP-911": [], "TP-912": [] });
		setMaxParallel(projectRoot, 4);
		execCommit(projectRoot, "lane parallel tasks");

		const result = await startBatch({
			projectRoot,
			scope: "TP-911 TP-912",
			skipPreflight: true,
		});
		assert.equal(result.ok, true, result.output ?? result.error);

		const events = readJournalEvents(projectRoot, result.batchId);
		assert.equal(
			events.filter((event) => event.type === "lane.tasks_serialized").length,
			0,
			"disjoint lanes should not serialize",
		);

		const lane1Start = events.find(
			(event) =>
				event.type === "task.started" && event.laneId === laneIdForNumber(1) && event.taskId === "TP-911",
		);
		const lane2Start = events.find(
			(event) =>
				event.type === "task.started" && event.laneId === laneIdForNumber(2) && event.taskId === "TP-912",
		);
		assert.ok(lane1Start && lane2Start);
	} finally {
		if (prevStub === undefined) delete process.env.SPINE_WORKER_STUB;
		else process.env.SPINE_WORKER_STUB = prevStub;
		if (oldIsWorker) process.env.SPINE_IS_WORKER = oldIsWorker;
		await destroyGitRepo(projectRoot);
	}
});

test("startBatch merges multi-overlap tasks onto one lane without dispatch conflict-wait", async () => {
	const projectRoot = await initGitRepo("spine-engine-slot-conflict-");
	const prevStub = process.env.SPINE_WORKER_STUB;
	process.env.SPINE_WORKER_STUB = "1";
	const oldIsWorker = process.env.SPINE_IS_WORKER;
	delete process.env.SPINE_IS_WORKER;
	try {
		// SP-970 / #436: TP-921 (src/a) and TP-922 (src/b) start disjoint
		// lanes, but TP-923 (src/a+src/b) overlaps both. The planner must
		// merge every overlapped lane into VL-0 instead of leaving a
		// transitive overlap, so dispatch never faces a ready VL whose
		// scopes conflict with running work (no conflict-wait needed).
		writeSmokeTaskScopePaths(projectRoot, "TP-921", ["src/a/**"]);
		writeSmokeTaskScopePaths(projectRoot, "TP-922", ["src/b/**"]);
		writeSmokeTaskScopePaths(projectRoot, "TP-923", ["src/a/**", "src/b/**"]);
		writeDependencies(projectRoot, { "TP-921": [], "TP-922": [], "TP-923": [] });
		setMaxParallel(projectRoot, 4);
		execCommit(projectRoot, "slot conflict tasks");

		const result = await startBatch({
			projectRoot,
			scope: "TP-921 TP-922 TP-923",
			skipPreflight: true,
		});
		assert.equal(result.ok, true, result.output ?? result.error);

		const events = readJournalEvents(projectRoot, result.batchId);

		// All three tasks pack onto the merged VL-0 (physical lane-1).
		const startedLaneIds = new Set(
			events
				.filter((event) => event.type === "task.started")
				.map((event) => event.laneId),
		);
		assert.deepEqual(
			[...startedLaneIds],
			[laneIdForNumber(1)],
			`all tasks must run on the merged lane-1, saw ${[...startedLaneIds].join(", ")}`,
		);

		// The merge is journaled as one multi-task serialization on lane-1,
		// in pack order (TP-921 joined first, TP-922 absorbed, TP-923 appended).
		const serialized = events.find((event) => event.type === "lane.tasks_serialized");
		assert.ok(serialized, "expected lane.tasks_serialized journal event");
		assert.equal(serialized.laneId, laneIdForNumber(1));
		assert.deepEqual(serialized.payload?.taskIds, ["TP-921", "TP-922", "TP-923"]);

		// Pack-time merging removed the overlap, so the dispatch-time
		// conflict-wait never fires despite free slots (maxParallel 4).
		assert.equal(
			events.filter((event) => event.type === "lane.slot_conflict_wait").length,
			0,
			"merged lanes must not conflict-wait at dispatch time",
		);

		// Strict serial order on the lane: each task starts only after the
		// previous one ended (overlapping scopes never run concurrently).
		const order = laneTaskStartOrder(events, 1);
		const ids = ["TP-921", "TP-922", "TP-923"];
		for (let i = 0; i < ids.length - 1; i++) {
			const prevEnd = order.find(
				(entry) => entry.taskId === ids[i] && entry.phase === "ended",
			);
			const nextStart = order.find(
				(entry) => entry.taskId === ids[i + 1] && entry.phase === "started",
			);
			assert.ok(prevEnd && nextStart, `${ids[i]} ended and ${ids[i + 1]} started`);
			assert.ok(
				nextStart.at >= prevEnd.at,
				`${ids[i + 1]} started (${nextStart?.at}) after ${ids[i]} ended (${prevEnd?.at})`,
			);
		}
	} finally {
		if (prevStub === undefined) delete process.env.SPINE_WORKER_STUB;
		else process.env.SPINE_WORKER_STUB = prevStub;
		if (oldIsWorker) process.env.SPINE_IS_WORKER = oldIsWorker;
		await destroyGitRepo(projectRoot);
	}
});
