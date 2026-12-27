import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { startBatch } from "../../src/batch/engine.mjs";
import { readJournalEvents } from "../../src/batch/journal.mjs";
import { holdTask } from "../../src/tasks/holds.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

/**
 * SP-996 / #469: `spine batch start` honors external gates — operator holds
 * (SP-985, `.spine/task-holds.json`) and tracker issue states (SP-995). A
 * held task and its dependents are never dispatched; the held list (task,
 * code, blockers) prints on stdout; an all-held start fails closed with
 * `all_tasks_held`; plans without gates start exactly as before.
 *
 * Workers run under SPINE_WORKER_STUB=1; tracker lookups run against a
 * stubbed `gh` on PATH (never the real CLI).
 */

const STUB_GH_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "spine-stub-gh-"));
const STUB_GH_PATH = path.join(STUB_GH_DIR, "gh");

// SP-996 test stub: the issue state comes from GH_STUB_STATE (default OPEN).
// Double quotes in the sh line are required — single quotes would suppress
// the parameter expansion. Plain JS string so `${...}` is not interpolated.
const stubGhScript = [
	"#!/bin/sh",
	"# Test stub for gh issue view — never the real CLI.",
	"echo \"{\\\"state\\\":\\\"${GH_STUB_STATE:-OPEN}\\\"}\"",
	"",
].join("\n");
fs.writeFileSync(STUB_GH_PATH, stubGhScript, "utf-8");
fs.chmodSync(STUB_GH_PATH, 0o755);

/**
 * PROMPT.md body for a fixture task, with optional prompt-level dependencies
 * and SP-984 tracker refs.
 *
 * @param {string} taskId
 * @param {{ deps?: string[], blocked?: string[] }} [options]
 */
function taskPrompt(taskId, { deps = [], blocked = [] } = {}) {
	const depLines = deps.length > 0 ? deps.map((dep) => `- **${dep}**`).join("\n") : "- **None**";
	const blockedLine = blocked.length > 0 ? `\n**Blocked Until Closed:** ${blocked.join(", ")}\n` : "";
	return `# Task: ${taskId} — Fixture ${taskId}

## Mission
Fixture task for external-gate batch start tests.

## Dependencies
${depLines}
${blockedLine}
## File Scope
- \`src/${taskId.toLowerCase()}.mjs\`

## Steps
### Step 0: Done
- [ ] one

### Step 1: Testing & Verification
- [ ] run tests

## Completion Criteria
- [ ] done

## Do NOT
- touch unrelated files
`;
}

/**
 * @param {string} projectRoot
 * @param {string} taskId
 * @param {{ deps?: string[], blocked?: string[] }} [options]
 */
function writeTask(projectRoot, taskId, options = {}) {
	const folder = path.join(projectRoot, "spine-tasks", `${taskId}-gate-fixture`);
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(path.join(folder, "PROMPT.md"), taskPrompt(taskId, options), "utf-8");
}

/**
 * @param {string} projectRoot
 * @param {Record<string, string[]>} tasks
 */
function writeDependencies(projectRoot, tasks) {
	fs.writeFileSync(
		path.join(projectRoot, "spine-tasks", "dependencies.json"),
		JSON.stringify({ version: 1, tasks }, null, 2),
		"utf-8",
	);
}

/** Commit fixtures so lane worktrees can provision. @param {string} projectRoot */
function commitFixtures(projectRoot) {
	execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
	execFileSync("git", ["commit", "-m", "fixtures"], { cwd: projectRoot, stdio: "ignore" });
}

/**
 * Force two independent fixtures into one two-lane wave (strict mode needs
 * virtualLaneCount > 1 for a multi-task start).
 *
 * @param {string} projectRoot
 */
function enableTwoLanes(projectRoot) {
	const configPath = path.join(projectRoot, ".spine", "spine-config.json");
	const config = JSON.parse(fs.readFileSync(configPath, "utf-8"));
	config.lanes = { ...config.lanes, maxParallel: 2, queueExcess: true };
	config.waves = { ...config.waves, mode: "split", maxTasks: 2 };
	fs.writeFileSync(configPath, JSON.stringify(config, null, 2), "utf-8");
}

/**
 * Capture `process.stdout.write` while `fn` runs.
 *
 * @template T
 * @param {() => Promise<T>} fn
 * @returns {Promise<{ result: T, stdout: string }>}
 */
async function captureStdout(fn) {
	const chunks = [];
	const realWrite = process.stdout.write;
	process.stdout.write = (/** @type {any} */ chunk) => {
		chunks.push(String(chunk));
		return true;
	};
	try {
		const result = await fn();
		return { result, stdout: chunks.join("") };
	} finally {
		process.stdout.write = realWrite;
	}
}

/**
 * Run `fn` with a stubbed `gh` first on PATH. `GH_STUB_STATE` picks the issue
 * state the stub reports (OPEN by default).
 *
 * @template T
 * @param {() => Promise<T>} fn
 * @param {{ state?: "OPEN" | "CLOSED" }} [options]
 * @returns {Promise<T>}
 */
async function withStubGh(fn, { state = "OPEN" } = {}) {
	const realPath = process.env.PATH;
	const realState = process.env.GH_STUB_STATE;
	process.env.PATH = `${STUB_GH_DIR}:${realPath}`;
	process.env.GH_STUB_STATE = state;
	try {
		return await fn();
	} finally {
		if (realPath === undefined) delete process.env.PATH;
		else process.env.PATH = realPath;
		if (realState === undefined) delete process.env.GH_STUB_STATE;
		else process.env.GH_STUB_STATE = realState;
	}
}

/**
 * Run startBatch with the stub worker enabled (saved/restored).
 *
 * @param {object} options
 * @returns {Promise<any>}
 */
async function stubStartBatch(options) {
	const prevStub = process.env.SPINE_WORKER_STUB;
	process.env.SPINE_WORKER_STUB = "1";
	try {
		return await startBatch({ skipPreflight: true, ...options });
	} finally {
		if (prevStub === undefined) delete process.env.SPINE_WORKER_STUB;
		else process.env.SPINE_WORKER_STUB = prevStub;
	}
}

/** @param {any[]} events @param {string} taskId */
function startedEventsForTask(events, taskId) {
	return events.filter((event) => event.type === "task.started" && event.taskId === taskId);
}

test("dry-run skips a held task, prints the held list, and dispatches the rest", async () => {
	const projectRoot = await initGitRepo("spine-start-gates-mixed-");
	try {
		writeTask(projectRoot, "TP-710");
		writeTask(projectRoot, "TP-711");
		writeDependencies(projectRoot, { "TP-710": [], "TP-711": [] });
		assert.equal(holdTask(projectRoot, "TP-710", "device run in progress").ok, true);
		commitFixtures(projectRoot);

		const { result } = await captureStdout(() =>
			stubStartBatch({ projectRoot, scope: "pending", dryRun: true }),
		);
		assert.equal(result.ok, true);
		assert.deepEqual(result.taskIds, ["TP-711"]);
		assert.match(result.output, /Held \(external gate\) — skipped by batch start:/);
		assert.match(result.output, /TP-710\s+manual_hold\s+device run in progress/);
		assert.deepEqual(result.plan.held.map((/** @type {any} */ entry) => entry.taskId), ["TP-710"]);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("dry-run with --wave still reports held tasks outside the selected wave", async () => {
	const projectRoot = await initGitRepo("spine-start-gates-wave-");
	try {
		writeTask(projectRoot, "TP-760");
		writeTask(projectRoot, "TP-761", { deps: ["TP-760"] });
		writeDependencies(projectRoot, { "TP-760": [], "TP-761": ["TP-760"] });
		assert.equal(holdTask(projectRoot, "TP-761", "waiting on QA sign-off").ok, true);
		commitFixtures(projectRoot);

		const { result } = await captureStdout(() =>
			stubStartBatch({ projectRoot, scope: "pending", dryRun: true, waveFilter: 0 }),
		);
		assert.equal(result.ok, true);
		assert.deepEqual(result.taskIds, ["TP-760"]);
		// Directly held → manual_take precedence over the transitive dependency code.
		assert.match(result.output, /TP-761\s+manual_hold\s+waiting on QA sign-off/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("a real start dispatches only non-held tasks; held dependents are skipped and printed", async () => {
	const projectRoot = await initGitRepo("spine-start-gates-real-");
	try {
		writeTask(projectRoot, "TP-720");
		writeTask(projectRoot, "TP-721", { deps: ["TP-720"] });
		writeTask(projectRoot, "TP-722");
		writeDependencies(projectRoot, { "TP-720": [], "TP-721": ["TP-720"], "TP-722": [] });
		assert.equal(holdTask(projectRoot, "TP-720", "hardware recall").ok, true);
		commitFixtures(projectRoot);

		const { result, stdout } = await captureStdout(() =>
			stubStartBatch({ projectRoot, scope: "pending" }),
		);
		assert.equal(result.ok, true, result.output ?? result.error);
		assert.ok(result.batchId);

		assert.match(stdout, /Held \(external gate\) — skipped by batch start:/);
		assert.match(stdout, /TP-720\s+manual_hold\s+hardware recall/);
		assert.match(stdout, /TP-721\s+held_by_dependency\s+TP-720/);

		const events = readJournalEvents(projectRoot, result.batchId);
		assert.equal(startedEventsForTask(events, "TP-722").length, 1, "free task must dispatch");
		assert.equal(
			startedEventsForTask(events, "TP-720").length,
			0,
			"held task must not dispatch",
		);
		assert.equal(
			startedEventsForTask(events, "TP-721").length,
			0,
			"dependent of a held task must not dispatch",
		);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("an all-held start fails closed with all_tasks_held, even with --wave", async () => {
	const projectRoot = await initGitRepo("spine-start-gates-allheld-");
	try {
		writeTask(projectRoot, "TP-730");
		writeTask(projectRoot, "TP-731", { deps: ["TP-730"] });
		writeDependencies(projectRoot, { "TP-730": [], "TP-731": ["TP-730"] });
		assert.equal(holdTask(projectRoot, "TP-730", "blocked by vendor").ok, true);
		commitFixtures(projectRoot);

		const { result } = await captureStdout(() =>
			stubStartBatch({ projectRoot, scope: "pending", waveFilter: 0 }),
		);
		assert.equal(result.ok, false);
		assert.equal(result.exitCode, 1);
		assert.equal(result.error, "all_tasks_held");
		assert.match(result.output, /TP-730\s+manual_hold\s+blocked by vendor/);
		assert.match(result.output, /TP-731\s+held_by_dependency\s+TP-730/);
		// Fail-closed happens before any batch state is created.
		const statePath = path.join(projectRoot, ".spine", "batch-state.json");
		assert.equal(fs.existsSync(statePath), false, "no batch state may be created");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("a start without gates is unchanged: no held section, all tasks dispatch", async () => {
	const projectRoot = await initGitRepo("spine-start-gates-nogates-");
	try {
		writeTask(projectRoot, "TP-740");
		writeTask(projectRoot, "TP-741");
		writeDependencies(projectRoot, { "TP-740": [], "TP-741": [] });
		enableTwoLanes(projectRoot);
		commitFixtures(projectRoot);

		const dryRun = await stubStartBatch({ projectRoot, scope: "TP-740 TP-741", dryRun: true });
		assert.equal(dryRun.ok, true);
		assert.equal(dryRun.plan.held, undefined, "no-gates plans keep the pre-SP-996 shape");
		assert.deepEqual(dryRun.taskIds.sort(), ["TP-740", "TP-741"]);

		const { result, stdout } = await captureStdout(() =>
			stubStartBatch({ projectRoot, scope: "TP-740 TP-741" }),
		);
		assert.equal(result.ok, true, result.output ?? result.error);
		assert.equal(stdout.includes("Held (external gate)"), false);
		const events = readJournalEvents(projectRoot, result.batchId);
		assert.equal(startedEventsForTask(events, "TP-740").length, 1);
		assert.equal(startedEventsForTask(events, "TP-741").length, 1);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("an open tracker issue holds its task via the stubbed gh resolver", async () => {
	const projectRoot = await initGitRepo("spine-start-gates-issue-open-");
	try {
		writeTask(projectRoot, "TP-750", { blocked: ["#456"] });
		writeTask(projectRoot, "TP-751");
		writeDependencies(projectRoot, { "TP-750": [], "TP-751": [] });
		commitFixtures(projectRoot);

		const { result } = await withStubGh(() =>
			captureStdout(() => stubStartBatch({ projectRoot, scope: "pending", dryRun: true })),
		);
		assert.equal(result.ok, true);
		assert.deepEqual(result.taskIds, ["TP-751"]);
		assert.match(result.output, /TP-750\s+external_gate_open\s+#456 open/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("a closed tracker issue releases its task for dispatch", async () => {
	const projectRoot = await initGitRepo("spine-start-gates-issue-closed-");
	try {
		writeTask(projectRoot, "TP-752", { blocked: ["#457"] });
		writeDependencies(projectRoot, { "TP-752": [] });
		commitFixtures(projectRoot);

		const { result, stdout } = await withStubGh(
			() => captureStdout(() => stubStartBatch({ projectRoot, scope: "TP-752" })),
			{ state: "CLOSED" },
		);
		assert.equal(result.ok, true, result.output ?? result.error);
		assert.equal(stdout.includes("Held (external gate)"), false);
		const events = readJournalEvents(projectRoot, result.batchId);
		assert.equal(startedEventsForTask(events, "TP-752").length, 1, "closed gate must release");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
