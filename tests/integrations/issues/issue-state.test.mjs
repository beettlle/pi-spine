import assert from "node:assert/strict";
import test from "node:test";

import { createIssueStateResolver } from "../../../src/integrations/issues/issue-state.mjs";
import { INTEGRATIONS_DEFAULTS } from "../../../src/config/defaults.mjs";

/**
 * Injectable `runGh` stub recording calls; returns a fixed or per-call
 * `{ status, stdout, stderr, error }` result. Never spawns a real `gh`.
 *
 * @param {any} result
 */
function makeRunGh(result) {
	/** @type {{ projectRoot: string, args: string[] }[]} */
	const calls = [];
	/** @type {import("../../../src/integrations/issues/issue-state.mjs").RunGh} */
	const runGh = (projectRoot, args) => {
		calls.push({ projectRoot, args });
		return typeof result === "function" ? result(projectRoot, args) : result;
	};
	return { calls, runGh };
}

/** GitHub-enabled config fixture. */
const GITHUB_CONFIG = {
	integrations: { issues: { provider: "github", syncOnLand: false } },
};

test("maps gh OPEN state to open", () => {
	const { calls, runGh } = makeRunGh({ status: 0, stdout: '{"state":"OPEN"}\n', stderr: "", error: null });
	const resolve = createIssueStateResolver({ projectRoot: "/repo", config: GITHUB_CONFIG, runGh });
	assert.deepEqual(resolve({ provider: null, number: 12 }), { state: "open" });
	assert.equal(calls.length, 1);
	assert.equal(calls[0].projectRoot, "/repo");
	assert.deepEqual(calls[0].args, ["issue", "view", "12", "--json", "state"]);
});

test("maps gh CLOSED state to closed", () => {
	const { calls, runGh } = makeRunGh({ status: 0, stdout: '{"state":"CLOSED"}', stderr: "", error: null });
	const resolve = createIssueStateResolver({ projectRoot: "/repo", config: GITHUB_CONFIG, runGh });
	assert.deepEqual(resolve({ provider: null, number: 7 }), { state: "closed" });
	assert.equal(calls.length, 1);
});

test("maps non-zero gh exit to unknown with stderr as error", () => {
	const { calls, runGh } = makeRunGh({ status: 4, stdout: "", stderr: "gh: auth required\n", error: null });
	const resolve = createIssueStateResolver({ projectRoot: "/repo", config: GITHUB_CONFIG, runGh });
	const state = resolve({ provider: null, number: 3 });
	assert.equal(state.state, "unknown");
	assert.equal(state.error, "gh: auth required");
	assert.equal(calls.length, 1);
});

test("maps spawn error (missing binary) to unknown with error text", () => {
	const enoent = Object.assign(new Error("spawn gh ENOENT"), { code: "ENOENT" });
	const { calls, runGh } = makeRunGh({ status: null, stdout: "", stderr: "", error: enoent });
	const resolve = createIssueStateResolver({ projectRoot: "/repo", config: GITHUB_CONFIG, runGh });
	const state = resolve({ provider: null, number: 3 });
	assert.equal(state.state, "unknown");
	assert.equal(state.error, "spawn gh ENOENT");
	assert.equal(calls.length, 1);
});

test("maps timeout kill (null status, ETIMEDOUT) to unknown with error text", () => {
	const timeoutErr = Object.assign(new Error("spawn gh ETIMEDOUT"), { code: "ETIMEDOUT", killed: true });
	const { runGh } = makeRunGh({ status: null, stdout: "", stderr: "", error: timeoutErr });
	const resolve = createIssueStateResolver({ projectRoot: "/repo", config: GITHUB_CONFIG, runGh });
	const state = resolve({ provider: null, number: 3 });
	assert.equal(state.state, "unknown");
	assert.equal(state.error, "spawn gh ETIMEDOUT");
});

test("maps bad JSON stdout to unknown with bad_json error", () => {
	const { runGh } = makeRunGh({ status: 0, stdout: "not json", stderr: "", error: null });
	const resolve = createIssueStateResolver({ projectRoot: "/repo", config: GITHUB_CONFIG, runGh });
	const state = resolve({ provider: null, number: 3 });
	assert.equal(state.state, "unknown");
	assert.match(state.error ?? "", /^bad_json:/);
});

test("maps unexpected state value to unknown with unexpected_state error", () => {
	const { runGh } = makeRunGh({ status: 0, stdout: '{"state":"MERGED"}', stderr: "", error: null });
	const resolve = createIssueStateResolver({ projectRoot: "/repo", config: GITHUB_CONFIG, runGh });
	const state = resolve({ provider: null, number: 3 });
	assert.equal(state.state, "unknown");
	assert.equal(state.error, "unexpected_state:MERGED");
});

test("unknown provider on the ref short-circuits without calling gh", () => {
	const { calls, runGh } = makeRunGh({ status: 0, stdout: '{"state":"OPEN"}', stderr: "", error: null });
	const resolve = createIssueStateResolver({ projectRoot: "/repo", config: GITHUB_CONFIG, runGh });
	const state = resolve({ provider: "gitlab", number: 5 });
	assert.deepEqual(state, { state: "unknown", error: "provider_unsupported:gitlab" });
	assert.equal(calls.length, 0);
});

test("unsupported config provider with null ref provider short-circuits without calling gh", () => {
	const { calls, runGh } = makeRunGh({ status: 0, stdout: '{"state":"OPEN"}', stderr: "", error: null });
	const resolve = createIssueStateResolver({
		projectRoot: "/repo",
		config: { integrations: { issues: { provider: "gitlab", syncOnLand: false } } },
		runGh,
	});
	const state = resolve({ provider: null, number: 5 });
	assert.deepEqual(state, { state: "unknown", error: "provider_unsupported:gitlab" });
	assert.equal(calls.length, 0);
});

test("rejects non-positive or non-integer numbers as invalid_ref without calling gh", () => {
	const { calls, runGh } = makeRunGh({ status: 0, stdout: '{"state":"OPEN"}', stderr: "", error: null });
	const resolve = createIssueStateResolver({ projectRoot: "/repo", config: GITHUB_CONFIG, runGh });
	for (const number of [0, -1, 1.5, Number.NaN, "5"]) {
		const state = resolve({ provider: null, number });
		assert.deepEqual(state, { state: "unknown", error: "invalid_ref" }, `number=${String(number)}`);
	}
	assert.equal(calls.length, 0);
});

test("falls back to INTEGRATIONS_DEFAULTS provider when config omits integrations", () => {
	const { calls, runGh } = makeRunGh({ status: 0, stdout: '{"state":"OPEN"}', stderr: "", error: null });
	const resolve = createIssueStateResolver({ projectRoot: "/repo", config: null, runGh });
	assert.deepEqual(resolve({ provider: null, number: 9 }), { state: "open" });
	assert.equal(calls.length, 1);
	assert.equal(INTEGRATIONS_DEFAULTS.issues.provider, "github");
});

test("memoizes per resolved provider:number — two lookups, one gh call", () => {
	const { calls, runGh } = makeRunGh({ status: 0, stdout: '{"state":"CLOSED"}', stderr: "", error: null });
	const resolve = createIssueStateResolver({ projectRoot: "/repo", config: GITHUB_CONFIG, runGh });
	const first = resolve({ provider: null, number: 42 });
	const second = resolve({ provider: null, number: 42 });
	assert.equal(calls.length, 1);
	assert.equal(first, second);
});

test("memo shares entries between null and explicit ref provider under the same config provider", () => {
	const { calls, runGh } = makeRunGh({ status: 0, stdout: '{"state":"OPEN"}', stderr: "", error: null });
	const resolve = createIssueStateResolver({ projectRoot: "/repo", config: GITHUB_CONFIG, runGh });
	resolve({ provider: null, number: 11 });
	resolve({ provider: "github", number: 11 });
	assert.equal(calls.length, 1);
});

test("memo is per-resolver — a new resolver calls gh again", () => {
	const { calls, runGh } = makeRunGh({ status: 0, stdout: '{"state":"OPEN"}', stderr: "", error: null });
	const first = createIssueStateResolver({ projectRoot: "/repo", config: GITHUB_CONFIG, runGh });
	const second = createIssueStateResolver({ projectRoot: "/repo", config: GITHUB_CONFIG, runGh });
	first({ provider: null, number: 4 });
	second({ provider: null, number: 4 });
	assert.equal(calls.length, 2);
});
