import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { startBatch } from "../../src/batch/engine.mjs";
import { readJournalEvents } from "../../src/batch/journal.mjs";
import { collectWaveTaskOutcomes } from "../../src/batch/sequence-waves.mjs";
import { loadSpineBatchState } from "../../src/batch/state.mjs";
import {
	DEFAULT_QUORUM_THRESHOLD,
	DEFAULT_WAVE_STRATEGY,
	evaluateWaveStrategy,
	resolveWaveStrategy,
} from "../../src/batch/wave-strategies.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";
import { minimalValidPromptMarkdown } from "../helpers/smoke-task-prompt.mjs";

test("resolver defaults to all-or-nothing and accepts each named strategy", () => {
	assert.deepEqual(resolveWaveStrategy({}), {
		name: DEFAULT_WAVE_STRATEGY,
		threshold: null,
	});
	for (const name of ["all-or-nothing", "best-effort", "first-success", "quorum"]) {
		const resolved = resolveWaveStrategy({ waveStrategy: name });
		assert.equal(resolved.name, name);
		assert.equal(
			resolved.threshold,
			name === "quorum" ? DEFAULT_QUORUM_THRESHOLD : null,
		);
	}
});

test("resolver supports global objects and per-wave overrides", () => {
	const config = {
		waveStrategy: {
			default: "all-or-nothing",
			waves: {
				0: "best-effort",
				1: { name: "quorum", threshold: 0.75 },
				2: { strategy: "first-success" },
			},
		},
	};
	assert.equal(resolveWaveStrategy(config, 0).name, "best-effort");
	assert.deepEqual(resolveWaveStrategy(config, 1), { name: "quorum", threshold: 0.75 });
	assert.equal(resolveWaveStrategy(config, 2).name, "first-success");
	assert.equal(resolveWaveStrategy(config, 3).name, "all-or-nothing");

	const inherited = resolveWaveStrategy(
		{ waveStrategy: { default: "quorum", threshold: 0.8, waves: { 0: "quorum" } } },
		0,
	);
	assert.equal(inherited.threshold, 0.8);
});

test("resolver fails closed for invalid names, shapes, indices, and thresholds", () => {
	for (const config of [
		{ waveStrategy: "best_effort" },
		{ waveStrategy: null },
		{ waveStrategy: 1 },
		{ waveStrategy: { name: "unknown" } },
		{ waveStrategy: { default: "quorum", name: "best-effort" } },
		{ waveStrategy: { name: "quorum", strategy: "best-effort" } },
		{ waveStrategy: { waves: "0" } },
	]) {
		assert.throws(() => resolveWaveStrategy(config, 0), /waveStrategy/);
	}
	for (const threshold of [null, 0, -0.1, 1.01, 50, Number.NaN, Number.POSITIVE_INFINITY, "0.5"]) {
		assert.throws(
			() => resolveWaveStrategy({ waveStrategy: { name: "quorum", threshold } }),
			/threshold must be a number in \(0, 1\]/,
		);
	}
	assert.throws(() => resolveWaveStrategy({}, -1), /waveIndex/);
	assert.throws(() => resolveWaveStrategy({}, 0.5), /waveIndex/);
});

test("all-or-nothing preserves mixed-outcome failure semantics", () => {
	assert.equal(evaluateWaveStrategy({ succeeded: ["A", "B"] }).ok, true);
	assert.equal(evaluateWaveStrategy({ succeeded: ["A"], skipped: ["B"] }).ok, true);
	const mixed = evaluateWaveStrategy({ succeeded: ["A"], failed: ["B"] });
	assert.equal(mixed.ok, false);
	assert.deepEqual(mixed.failedTaskIds, ["B"]);
	assert.match(mixed.message ?? "", /all-or-nothing/);
});

test("best-effort proceeds with terminal failures and reports non-successes", () => {
	const decision = evaluateWaveStrategy(
		{ succeeded: ["A"], failed: ["B"], skipped: ["C"] },
		"best-effort",
	);
	assert.equal(decision.ok, true);
	assert.deepEqual(decision.nonSuccessfulTaskIds, ["B", "C"]);

	const allFailed = evaluateWaveStrategy({ failed: ["A", "B"] }, "best-effort");
	assert.equal(allFailed.ok, true);
	assert.equal(allFailed.totalTasks, 2);
});

test("first-success requires at least one successful task", () => {
	assert.equal(
		evaluateWaveStrategy({ succeeded: ["A"], failed: ["B"] }, "first-success").ok,
		true,
	);
	const decision = evaluateWaveStrategy({ failed: ["A"], skipped: ["B"] }, "first-success");
	assert.equal(decision.ok, false);
	assert.match(decision.message ?? "", /no task succeeded/);
});

test("quorum meets the default and custom threshold exactly at the boundary", () => {
	const atDefaultBoundary = evaluateWaveStrategy(
		{ succeeded: ["A"], failed: ["B"] },
		"quorum",
	);
	assert.equal(atDefaultBoundary.ok, true);
	assert.equal(atDefaultBoundary.threshold, 0.5);

	assert.equal(
		evaluateWaveStrategy(
			{ succeeded: ["A"], failed: ["B", "C"] },
			{ name: "quorum", threshold: 0.5 },
		).ok,
		false,
	);
	assert.equal(
		evaluateWaveStrategy(
			{ succeeded: ["A", "B", "C"], failed: ["D"] },
			{ name: "quorum", threshold: 0.75 },
		).ok,
		true,
	);
	assert.equal(
		evaluateWaveStrategy(
			{ succeeded: ["A", "B"], failed: ["C", "D"] },
			{ name: "quorum", threshold: 0.75 },
		).ok,
		false,
	);
});

test("quorum counts skips in the denominator and rejects an empty wave", () => {
	assert.equal(
		evaluateWaveStrategy({ succeeded: ["A"], skipped: ["B"] }, "quorum").ok,
		true,
	);
	assert.equal(
		evaluateWaveStrategy(
			{ succeeded: ["A"], skipped: ["B", "C"] },
			{ name: "quorum", threshold: 0.5 },
		).ok,
		false,
	);
	assert.equal(evaluateWaveStrategy({}, "quorum").ok, false);
});

test("pending or running tasks block every strategy", () => {
	for (const name of ["all-or-nothing", "best-effort", "first-success", "quorum"]) {
		const decision = evaluateWaveStrategy(
			{ succeeded: ["A"], pending: ["B"] },
			name,
		);
		assert.equal(decision.ok, false, name);
		assert.deepEqual(decision.pendingTaskIds, ["B"], name);
		assert.match(decision.message ?? "", /pending or running/);
	}
});

test("collectWaveTaskOutcomes optionally filters to the current wave", () => {
	const state = {
		wavePlan: [["A", "B"], ["C"]],
		tasks: [
			{ taskId: "A", status: "succeeded" },
			{ taskId: "B", status: "failed" },
			{ taskId: "C", status: "skipped" },
			{ taskId: "D", status: "running" },
		],
	};
	assert.deepEqual(collectWaveTaskOutcomes(state, 0), {
		succeeded: ["A"],
		failed: ["B"],
		skipped: [],
		pending: [],
	});
	assert.deepEqual(collectWaveTaskOutcomes(state, 1), {
		succeeded: [],
		failed: [],
		skipped: ["C"],
		pending: [],
	});
	assert.deepEqual(collectWaveTaskOutcomes(state), {
		succeeded: ["A"],
		failed: ["B"],
		skipped: ["C"],
		pending: ["D"],
	});
});

function writeSmokeTask(projectRoot, taskId, fileScopePath) {
	const folder = path.join(projectRoot, "spine-tasks", `${taskId}-smoke`);
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(
		path.join(folder, "PROMPT.md"),
		minimalValidPromptMarkdown(taskId, {
			fileScope: fileScopePath,
			mission: "Wave failure strategy integration fixture.",
		}),
		"utf-8",
	);
}

function configureMixedWave(projectRoot, waveStrategy) {
	const configPath = path.join(projectRoot, ".spine", "spine-config.json");
	const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
	config.lanes = { ...config.lanes, maxParallel: 2, queueExcess: true };
	if (waveStrategy !== undefined) config.waveStrategy = waveStrategy;
	fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf-8");
	writeSmokeTask(projectRoot, "TP-921", "src/lane-a.txt");
	writeSmokeTask(projectRoot, "TP-922", "src/lane-b.txt");
	fs.writeFileSync(
		path.join(projectRoot, "spine-tasks", "dependencies.json"),
		JSON.stringify({ version: 1, tasks: { "TP-921": [], "TP-922": [] } }, null, 2),
		"utf-8",
	);
	execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
	execFileSync("git", ["commit", "-m", "add wave strategy fixtures"], {
		cwd: projectRoot,
		stdio: "ignore",
	});
}

async function runMixedWave(projectRoot, waveStrategy) {
	const previousStub = process.env.SPINE_WORKER_STUB;
	const previousFailures = process.env.SPINE_WORKER_STUB_FAIL_TASKS;
	const previousWorker = process.env.SPINE_IS_WORKER;
	process.env.SPINE_WORKER_STUB = "1";
	process.env.SPINE_WORKER_STUB_FAIL_TASKS = "TP-922";
	// Match the Contract runner, which strips the parent-worker marker for
	// isolated temporary-repo engine fixtures (SP-491 / #155).
	delete process.env.SPINE_IS_WORKER;
	try {
		configureMixedWave(projectRoot, waveStrategy);
		return await startBatch({
			projectRoot,
			scope: "TP-921 TP-922",
			skipPreflight: true,
		});
	} finally {
		if (previousStub === undefined) delete process.env.SPINE_WORKER_STUB;
		else process.env.SPINE_WORKER_STUB = previousStub;
		if (previousFailures === undefined) delete process.env.SPINE_WORKER_STUB_FAIL_TASKS;
		else process.env.SPINE_WORKER_STUB_FAIL_TASKS = previousFailures;
		if (previousWorker === undefined) delete process.env.SPINE_IS_WORKER;
		else process.env.SPINE_IS_WORKER = previousWorker;
	}
}

test("engine retains all-or-nothing mixed-outcome behavior without opt-in", async () => {
	const projectRoot = await initGitRepo("spine-wave-default-");
	try {
		const result = await runMixedWave(projectRoot, undefined);
		assert.equal(result.ok, false);
		assert.equal(result.error, "mixed_outcome_merge_blocked");
		assert.deepEqual(result.failedTaskIds, ["TP-922"]);
		const events = readJournalEvents(projectRoot, result.batchId);
		assert.equal(events.some((event) => event.type === "batch.wave_strategy_non_success"), false);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("engine applies a per-wave best-effort override and journals failures", async () => {
	const projectRoot = await initGitRepo("spine-wave-best-effort-");
	try {
		const result = await runMixedWave(projectRoot, {
			default: "all-or-nothing",
			waves: { 0: "best-effort" },
		});
		assert.equal(result.ok, true, result.output ?? result.error);
		const state = loadSpineBatchState(projectRoot).raw;
		assert.equal(state?.phase, "completed");
		assert.equal(state?.succeededTasks, 1);
		assert.equal(state?.failedTasks, 1);
		const events = readJournalEvents(projectRoot, result.batchId);
		const strategyEvent = events.find(
			(event) => event.type === "batch.wave_strategy_non_success",
		);
		assert.equal(strategyEvent?.payload?.strategy, "best-effort");
		assert.equal(strategyEvent?.payload?.waveOk, true);
		assert.deepEqual(strategyEvent?.payload?.failedTaskIds, ["TP-922"]);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("engine applies quorum at 50 percent and journals failures", async () => {
	const projectRoot = await initGitRepo("spine-wave-quorum-");
	try {
		const result = await runMixedWave(projectRoot, "quorum");
		assert.equal(result.ok, true, result.output ?? result.error);
		const events = readJournalEvents(projectRoot, result.batchId);
		const strategyEvent = events.find(
			(event) => event.type === "batch.wave_strategy_non_success",
		);
		assert.equal(strategyEvent?.payload?.strategy, "quorum");
		assert.equal(strategyEvent?.payload?.threshold, 0.5);
		assert.equal(strategyEvent?.payload?.waveOk, true);
		assert.deepEqual(strategyEvent?.payload?.nonSuccessfulTaskIds, ["TP-922"]);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
