import assert from "node:assert/strict";
import test from "node:test";
import {
	blocksGate,
	fail,
	isPassing,
	pass,
	unknown,
} from "../../src/batch/check-result.mjs";

test("constructors produce the pass/fail/unknown shape with optional context", () => {
	assert.deepEqual(pass(), { status: "pass" });
	assert.deepEqual(pass({ filesChecked: 3 }), {
		status: "pass",
		detail: { filesChecked: 3 },
	});
	assert.deepEqual(fail(), { status: "fail" });
	assert.deepEqual(fail("scope violation", { file: "secret.txt" }), {
		status: "fail",
		error: "scope violation",
		detail: { file: "secret.txt" },
	});
	assert.deepEqual(unknown(new Error("git diff timed out"), { command: "git diff" }), {
		status: "unknown",
		error: "git diff timed out",
		detail: { command: "git diff" },
	});
});

test("unknown is never passing and always blocks the gate", () => {
	const result = unknown("check could not run");

	assert.equal(result.status, "unknown");
	assert.notDeepEqual(result, pass());
	assert.equal(isPassing(result), false);
	assert.equal(blocksGate(result), true);
	assert.equal(isPassing(pass()), true);
	assert.equal(blocksGate(pass()), false);
	assert.equal(isPassing(fail()), false);
	assert.equal(blocksGate(fail()), true);
});

test("missing and malformed results fail closed", () => {
	const invalidResults = [undefined, null, "pass", {}, { status: "other" }, { status: "PASS" }];

	for (const result of invalidResults) {
		assert.equal(isPassing(result), false);
		assert.equal(blocksGate(result), true);
	}
});

test("results have stable JSON serialization and immutable top-level shape", () => {
	const results = [
		pass(),
		fail("check failed"),
		unknown(new Error("timeout"), { command: "git diff" }),
	];

	assert.deepEqual(results.map((result) => JSON.stringify(result)), [
		'{"status":"pass"}',
		'{"status":"fail","error":"check failed"}',
		'{"status":"unknown","error":"timeout","detail":{"command":"git diff"}}',
	]);
	assert.deepEqual(JSON.parse(JSON.stringify(results)), results);
	for (const result of results) assert.equal(Object.isFrozen(result), true);
});

test("unknown requires a non-empty underlying error", () => {
	assert.throws(() => unknown(""), /non-empty error/);
	assert.throws(() => unknown("   "), /non-empty error/);
	assert.throws(() => unknown(null), /non-empty error/);
	assert.throws(() => unknown(undefined), /non-empty error/);
});
