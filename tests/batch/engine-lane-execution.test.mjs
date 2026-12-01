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

test("startBatch journals slot conflict-wait when a free slot cannot take a ready VL", async () => {
	const projectRoot = await initGitRepo("spine-engine-slot-conflict-");
	const prevStub = process.env.SPINE_WORKER_STUB;
	process.env.SPINE_WORKER_STUB = "1";
	const oldIsWorker = process.env.SPINE_IS_WORKER;
	delete process.env.SPINE_IS_WORKER;
	try {
		// TP-921 (src/a) and TP-923 (src/a+src/b) pack onto VL-0 (first-fit
		// overlap), TP-922 (src/b) lands on VL-1 — but VL-1 transitively
		// overlaps VL-0 via TP-923, so slot-pool dispatch must conflict-wait
		// instead of running TP-922 while VL-0 holds a slot.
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
		const conflict = events.find((event) => event.type === "lane.slot_conflict_wait");
		assert.ok(conflict, "expected lane.slot_conflict_wait journal event");
		assert.equal(conflict.payload?.reason, "scope_conflict");
		assert.ok(
			conflict.payload?.slot >= 1 && conflict.payload?.slot <= 4,
			"conflict-wait payload names the idle physical slot",
		);
		assert.ok(
			conflict.payload?.blockedByOverlap?.some((entry) => entry.vlId === "vl-1"),
			`conflict-wait payload names the blocked VL: ${JSON.stringify(conflict.payload)}`,
		);

		// The blocked VL must start only after both VL-0 tasks ended.
		const tp922Start = events.find(
			(event) => event.type === "task.started" && event.taskId === "TP-922",
		);
		const vl0Ends = events.filter(
			(event) =>
				(event.type === "task.completed" || event.type === "task.skipped_done_on_disk") &&
				(event.taskId === "TP-921" || event.taskId === "TP-923"),
		);
		assert.equal(vl0Ends.length, 2, "both VL-0 tasks ended");
		for (const ended of vl0Ends) {
			assert.ok(
				tp922Start && tp922Start.timestamp >= ended.timestamp,
				`TP-922 started (${tp922Start?.timestamp}) after VL-0 task end (${ended.timestamp})`,
			);
			assert.ok(
				conflict.timestamp <= tp922Start.timestamp,
				"conflict-wait journaled before the blocked VL started",
			);
		}
	} finally {
		if (prevStub === undefined) delete process.env.SPINE_WORKER_STUB;
		else process.env.SPINE_WORKER_STUB = prevStub;
		if (oldIsWorker) process.env.SPINE_IS_WORKER = oldIsWorker;
		await destroyGitRepo(projectRoot);
	}
});
