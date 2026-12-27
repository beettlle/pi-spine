import assert from "node:assert/strict";
import test from "node:test";

import {
	formatValidWaitUntilDiagnoses,
	parseUntilDiagnoses,
	parseUntilSelection,
	reconciliationMatchesUntil,
	VALID_UNTIL_DIAGNOSES,
	WAIT_UNTIL_GROUPS,
	WAIT_UNTIL_STEADY_STATES,
} from "../../src/cli/spine-wait.mjs";
import { parseWaitArgs, runSpineWait } from "../../src/cli/wait.mjs";

test("WAIT_UNTIL_STEADY_STATES names exactly the idle diagnoses", () => {
	assert.deepEqual([...WAIT_UNTIL_STEADY_STATES].sort(), ["engine_still_running", "running"]);
});

test("every VALID_UNTIL_DIAGNOSES entry is in @any or WAIT_UNTIL_STEADY_STATES", () => {
	for (const diagnosis of VALID_UNTIL_DIAGNOSES) {
		const covered =
			WAIT_UNTIL_GROUPS["@any"].has(diagnosis) || WAIT_UNTIL_STEADY_STATES.has(diagnosis);
		assert.equal(covered, true, `diagnosis ${diagnosis} is in neither @any nor steady states`);
	}
});

test("each group expands to exactly its members", () => {
	const expected = {
		"@done": new Set(["completed", "completed_manual", "failed", "aborted", "limbo_stale"]),
		"@recovery": new Set([
			"needs_retry",
			"worker_orphaned",
			"worker_done_missing",
			"engine_orphaned",
			"needs_replan",
			"human_base_diverged",
			"state_drift",
			"failed",
		]),
		"@gate": new Set([
			"needs_merge",
			"needs_integrate",
			"integrate_isolated_ok",
			"pending_lane_land",
			"gate_open",
			"needs_approval",
			"post_merge_limbo",
		]),
		"@paused": new Set(["paused", "aborted"]),
	};

	for (const [name, members] of Object.entries(expected)) {
		assert.deepEqual(
			[...WAIT_UNTIL_GROUPS[name]].sort(),
			[...members].sort(),
			`group ${name} members drifted from the packet table`,
		);
		// Parsing the token expands to the same concrete set.
		assert.deepEqual([...parseUntilDiagnoses(name)].sort(), [...members].sort());
	}
});

test("@any is computed by subtraction from VALID_UNTIL_DIAGNOSES", () => {
	const expected = new Set(
		[...VALID_UNTIL_DIAGNOSES].filter((name) => !WAIT_UNTIL_STEADY_STATES.has(name)),
	);
	assert.deepEqual([...WAIT_UNTIL_GROUPS["@any"]].sort(), [...expected].sort());
	// Land-loop pseudo diagnoses are valid targets, so @any must carry them too.
	for (const pseudo of ["gate_open", "needs_approval", "post_merge_limbo"]) {
		assert.equal(WAIT_UNTIL_GROUPS["@any"].has(pseudo), true);
	}
});

test("groups and plain names mix and dedupe into one concrete set", () => {
	// @done and @paused overlap on `aborted`; the plain token repeats it again.
	const diagnoses = parseUntilDiagnoses("@done,@paused,aborted,needs_integrate");
	assert.deepEqual([...diagnoses].sort(), [
		"aborted",
		"completed",
		"completed_manual",
		"failed",
		"limbo_stale",
		"needs_integrate",
		"paused",
	]);
});

test("parseUntilSelection keeps raw tokens alongside the expanded set", () => {
	const selection = parseUntilSelection("@gate,state_drift");
	assert.deepEqual(selection.tokens, ["@gate", "state_drift"]);
	assert.deepEqual([...selection.diagnoses].sort(), [
		"gate_open",
		"integrate_isolated_ok",
		"needs_approval",
		"needs_integrate",
		"needs_merge",
		"pending_lane_land",
		"post_merge_limbo",
		"state_drift",
	]);
});

test("parseWaitArgs returns the raw tokens the operator typed", () => {
	const args = parseWaitArgs(["--until", "@any,state_drift"]);
	assert.deepEqual(args.untilTokens, ["@any", "state_drift"]);
	assert.equal(args.until.has("running"), false);
	assert.equal(args.until.has("state_drift"), true);
});

test("unknown @foo is rejected with the list of valid groups", () => {
	assert.throws(
		() => parseUntilDiagnoses("@gate,@foo"),
		(err) => {
			assert.match(err.message, /Unknown group in --until: @foo/);
			for (const group of Object.keys(WAIT_UNTIL_GROUPS)) {
				assert.ok(err.message.includes(group), `error lists group ${group}`);
			}
			return true;
		},
	);
});

test("unknown plain diagnosis still rejects with the taxonomy list plus groups", () => {
	assert.throws(
		() => parseUntilDiagnoses("completed,not_a_diagnosis"),
		(err) => {
			assert.match(err.message, /Unknown diagnosis in --until: not_a_diagnosis/);
			assert.match(err.message, /groups: @done, @recovery, @gate, @paused, @any/);
			return true;
		},
	);
	assert.match(formatValidWaitUntilDiagnoses(), /groups: @done, @recovery, @gate, @paused, @any$/);
});

test("@any does not include or match the steady states", () => {
	assert.equal(WAIT_UNTIL_GROUPS["@any"].has("running"), false);
	assert.equal(WAIT_UNTIL_GROUPS["@any"].has("engine_still_running"), false);

	const until = parseUntilDiagnoses("@any");
	assert.equal(reconciliationMatchesUntil({ diagnosis: "running" }, until), false);
	assert.equal(reconciliationMatchesUntil({ diagnosis: "engine_still_running" }, until), false);
});

test("@recovery still holds needs_retry while a sibling lane is live (#375)", () => {
	const until = parseUntilDiagnoses("@recovery");
	assert.equal(until.has("needs_retry"), true);

	const liveSibling = {
		phase: "failed",
		diagnosis: "needs_retry",
		suggestedCommand: "spine batch retry SP-001",
		signals: { hasRunningTasks: true },
	};
	assert.equal(reconciliationMatchesUntil(liveSibling, until), false);

	const siblingsSettled = { ...liveSibling, signals: { hasRunningTasks: false } };
	assert.equal(reconciliationMatchesUntil(siblingsSettled, until), true);
});

test("runSpineWait banner shows the raw tokens instead of the expansion (#458)", async () => {
	const stdout = [];
	const stderr = [];
	let calls = 0;
	const result = await runSpineWait({
		projectRoot: "/tmp/unused",
		untilDiagnoses: parseUntilDiagnoses("@any"),
		untilLabel: "@any",
		intervalSec: 5,
		reconcileFn: () => {
			calls += 1;
			return calls < 2
				? { diagnosis: "running", batchId: "b1", headline: "b1 running", suggestedCommand: "spine status" }
				: { diagnosis: "state_drift", batchId: "b1", headline: "b1 drifted", suggestedCommand: "spine batch replan" };
		},
		sleepFn: async () => {},
		writeStdout: (text) => stdout.push(text),
		writeStderr: (text) => stderr.push(text),
	});

	assert.equal(result.exitCode, 0);
	assert.equal(result.matched, true);
	// Banner echoes the token; it must not leak the ~20-name expansion.
	assert.match(stdout[0], /Waiting for @any \(batch b1\) — polling every 5s, no timeout/);
	assert.ok(!stdout[0].includes("needs_merge"), "banner must not expand groups");
	// Match line still names the concrete diagnosis that woke the wait.
	assert.match(stdout[1], /Wait matched: state_drift/);
});

test("runSpineWait timeout and interrupt lines show the raw tokens (#458)", async () => {
	/** @type {string[]} */
	const lines = [];
	let now = 1_000;
	await runSpineWait({
		projectRoot: "/tmp/unused",
		untilDiagnoses: parseUntilDiagnoses("@gate,needs_merge"),
		untilLabel: "@gate,needs_merge",
		timeoutMs: 1_000,
		intervalSec: 1,
		nowFn: () => now,
		reconcileFn: () => ({ diagnosis: "running", batchId: "b1", headline: "b1 running", suggestedCommand: "spine status" }),
		sleepFn: async () => {
			now += 1_000;
		},
		writeStdout: () => {},
		writeStderr: (text) => lines.push(text),
	});

	assert.equal(lines.length, 1);
	assert.match(lines[0], /Wait timed out after 1\.0s/);
	assert.match(lines[0], /waiting for @gate,needs_merge/);
	assert.ok(!lines[0].includes("integrate_isolated_ok"), "timeout line must not expand groups");

	/** @type {string[]} */
	const interruptLines = [];
	await runSpineWait({
		projectRoot: "/tmp/unused",
		untilDiagnoses: parseUntilDiagnoses("@paused"),
		untilLabel: "@paused",
		intervalSec: 1,
		reconcileFn: () => ({ diagnosis: "running", batchId: "b1", headline: "b1 running", suggestedCommand: "spine status" }),
		sleepFn: async () => {
			process.emit("SIGINT");
		},
		writeStdout: () => {},
		writeStderr: (text) => interruptLines.push(text),
	});

	assert.equal(interruptLines.length, 1);
	assert.match(interruptLines[0], /Wait interrupted — exited without matching @paused/);
});

test("runSpineWait falls back to the sorted set when no label is given", async () => {
	const stdout = [];
	let calls = 0;
	await runSpineWait({
		projectRoot: "/tmp/unused",
		untilDiagnoses: new Set(["completed", "failed"]),
		intervalSec: 5,
		reconcileFn: () => {
			calls += 1;
			return calls < 2
				? { diagnosis: "running", headline: "running", suggestedCommand: "spine status" }
				: { diagnosis: "completed", headline: "done", suggestedCommand: "spine integrate" };
		},
		sleepFn: async () => {},
		writeStdout: (text) => stdout.push(text),
		writeStderr: () => {},
	});

	assert.match(stdout[0], /Waiting for completed,failed — polling every 5s, no timeout/);
});
