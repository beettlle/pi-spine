/**
 * SP-981 / partial #470: optional top-level `prefer` soft edges in
 * `dependencies.json`. `prefer.TASK` lists tasks TASK prefers to land AFTER.
 *
 * Covers the format contract only (planner consumption is SP-982/SP-983):
 *   - `loadDependenciesJson` surfaces `prefer` (default `{}`) and hard-dep
 *     merging ignores it entirely,
 *   - `checkDependenciesJson` fails on malformed shapes and only warns on
 *     unknown task folders / self edges (soft edges never block),
 *   - `repairDependencies` preserves a valid `prefer` section (sorted, deduped)
 *     and drops invalid or unknown IDs with reported, non-silent changes.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { loadDependenciesJson, mergeDeps } from "../../src/tasks/packet/merge-deps.mjs";
import { checkDependenciesJson } from "../../src/config/preflight/discovery.mjs";
import { repairDependencies } from "../../src/tasks/packet/deps-file.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

/** Discovered tasks shared by repair cases (sorted: SP < TP, TP-001 < TP-002). */
const DISCOVERED = [
	{ taskId: "SP-341", dependencies: [] },
	{ taskId: "SP-348", dependencies: [] },
	{ taskId: "SP-358", dependencies: [] },
	{ taskId: "TP-001", dependencies: [] },
];

/** tasks map covering every DISCOVERED task, so repair is otherwise a no-op. */
const FULL_TASKS = { "SP-341": [], "SP-348": [], "SP-358": [], "TP-001": [] };

function makeTempTasksRoot() {
	return fs.mkdtempSync(path.join(os.tmpdir(), "spine-soft-edges-"));
}

function writeDepsJson(tasksRoot, content) {
	fs.writeFileSync(path.join(tasksRoot, "dependencies.json"), content, "utf-8");
}

// --- Load (src/tasks/packet/merge-deps.mjs) ---

test("loadDependenciesJson defaults prefer to {} when the file is missing", () => {
	const tasksRoot = makeTempTasksRoot();
	try {
		const deps = loadDependenciesJson(tasksRoot);
		assert.deepEqual(deps.tasks, {});
		assert.deepEqual(deps.prefer, {});
	} finally {
		fs.rmSync(tasksRoot, { recursive: true, force: true });
	}
});

test("loadDependenciesJson defaults prefer to {} when the key is absent", () => {
	const tasksRoot = makeTempTasksRoot();
	try {
		writeDepsJson(tasksRoot, JSON.stringify({ version: 1, tasks: { "SP-341": [] } }));
		const deps = loadDependenciesJson(tasksRoot);
		assert.deepEqual(deps.tasks, { "SP-341": [] });
		assert.deepEqual(deps.prefer, {});
	} finally {
		fs.rmSync(tasksRoot, { recursive: true, force: true });
	}
});

test("loadDependenciesJson surfaces a prefer section verbatim", () => {
	const tasksRoot = makeTempTasksRoot();
	try {
		writeDepsJson(
			tasksRoot,
			JSON.stringify({
				version: 1,
				tasks: { "SP-358": ["SP-341"] },
				prefer: { "SP-358": ["SP-341", "SP-348"] },
			}),
		);
		const deps = loadDependenciesJson(tasksRoot);
		assert.deepEqual(deps.tasks, { "SP-358": ["SP-341"] });
		assert.deepEqual(deps.prefer, { "SP-358": ["SP-341", "SP-348"] });
	} finally {
		fs.rmSync(tasksRoot, { recursive: true, force: true });
	}
});

test("loadDependenciesJson normalizes a malformed prefer to {} (preflight owns strictness)", () => {
	const tasksRoot = makeTempTasksRoot();
	try {
		writeDepsJson(tasksRoot, JSON.stringify({ version: 1, tasks: {}, prefer: ["SP-341"] }));
		const deps = loadDependenciesJson(tasksRoot);
		assert.deepEqual(deps.prefer, {});
	} finally {
		fs.rmSync(tasksRoot, { recursive: true, force: true });
	}
});

test("mergeDeps ignores prefer — hard dependencies are unchanged", () => {
	const merged = mergeDeps("SP-358", ["SP-341"], {
		tasks: { "SP-358": ["SP-341", "SP-348"] },
		prefer: { "SP-358": ["SP-341", "SP-348"] },
	});
	assert.deepEqual(merged, ["SP-341", "SP-348"]);

	// prefer-only file still yields PROMPT deps: soft edges never create hard edges.
	const promptOnly = mergeDeps("SP-358", [], {
		tasks: {},
		prefer: { "SP-358": ["SP-341", "SP-348"] },
	});
	assert.deepEqual(promptOnly, []);
});

// --- Validate (src/config/preflight/discovery.mjs) ---

function writeTask(projectRoot, taskId, slug = "task") {
	const folder = path.join(projectRoot, "spine-tasks", `${taskId}-${slug}`);
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(
		path.join(folder, "PROMPT.md"),
		`# Task: ${taskId} — ${taskId} ${slug}\n\n## Mission\nWrite something.\n\n## Dependencies\n- **None**\n\n## File Scope\n- \`src/${slug}/${taskId}.txt\`\n\n## Steps\n### Step 0: Implement\n- [ ] a\n\n## Completion Criteria\n- [ ] done\n`,
		"utf-8",
	);
}

test("preflight passes a valid prefer section without a warning (SP-981)", async () => {
	const projectRoot = await initGitRepo("spine-soft-edges-");
	try {
		writeTask(projectRoot, "TP-001", "alpha");
		writeTask(projectRoot, "TP-002", "beta");
		writeDepsJson(
			path.join(projectRoot, "spine-tasks"),
			JSON.stringify({
				version: 1,
				tasks: { "TP-001": [], "TP-002": ["TP-001"] },
				prefer: { "TP-002": ["TP-001"] },
			}),
		);

		const result = checkDependenciesJson({ projectRoot });
		assert.equal(result.ok, true, result.message);
		assert.equal(result.warning, undefined);
		assert.match(result.message, /dependencies\.json valid/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("preflight fails when prefer is not an object (SP-981)", async () => {
	const projectRoot = await initGitRepo("spine-soft-edges-");
	try {
		writeTask(projectRoot, "TP-001");
		writeDepsJson(
			path.join(projectRoot, "spine-tasks"),
			JSON.stringify({ version: 1, tasks: { "TP-001": [] }, prefer: ["TP-001"] }),
		);

		const result = checkDependenciesJson({ projectRoot });
		assert.equal(result.ok, false);
		assert.match(result.message, /prefer must be an object/);
		assert.equal(result.suggestedCommand, "spine deps repair");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("preflight fails on an invalid prefer key or value ID (SP-981)", async () => {
	const projectRoot = await initGitRepo("spine-soft-edges-");
	try {
		const tasksRoot = path.join(projectRoot, "spine-tasks");
		writeTask(projectRoot, "TP-001");
		writeTask(projectRoot, "TP-002", "beta");

		writeDepsJson(
			tasksRoot,
			JSON.stringify({ version: 1, tasks: { "TP-001": [], "TP-002": [] }, prefer: { "not-an-id": ["TP-001"] } }),
		);
		const badKey = checkDependenciesJson({ projectRoot });
		assert.equal(badKey.ok, false);
		assert.match(badKey.message, /prefer has invalid task IDs: not-an-id/);

		writeDepsJson(
			tasksRoot,
			JSON.stringify({ version: 1, tasks: { "TP-001": [], "TP-002": [] }, prefer: { "TP-002": "TP-001" } }),
		);
		const nonArray = checkDependenciesJson({ projectRoot });
		assert.equal(nonArray.ok, false);
		assert.match(nonArray.message, /prefer entry for TP-002 must be an array/);

		writeDepsJson(
			tasksRoot,
			JSON.stringify({ version: 1, tasks: { "TP-001": [], "TP-002": [] }, prefer: { "TP-002": ["nope"] } }),
		);
		const badTarget = checkDependenciesJson({ projectRoot });
		assert.equal(badTarget.ok, false);
		assert.match(badTarget.message, /prefer entry for TP-002 has invalid task IDs: nope/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("preflight warns (does not fail) on a soft edge naming an unknown task folder (SP-981)", async () => {
	const projectRoot = await initGitRepo("spine-soft-edges-");
	try {
		writeTask(projectRoot, "TP-001");
		writeDepsJson(
			path.join(projectRoot, "spine-tasks"),
			JSON.stringify({ version: 1, tasks: { "TP-001": [] }, prefer: { "TP-001": ["TP-999"] } }),
		);

		const result = checkDependenciesJson({ projectRoot });
		assert.equal(result.ok, true, result.message);
		assert.equal(result.warning, true);
		assert.match(result.message, /soft-edge warnings/);
		assert.match(result.message, /unknown task folder: TP-999/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("preflight warns (does not fail) on a self soft edge (SP-981)", async () => {
	const projectRoot = await initGitRepo("spine-soft-edges-");
	try {
		writeTask(projectRoot, "TP-001");
		writeDepsJson(
			path.join(projectRoot, "spine-tasks"),
			JSON.stringify({ version: 1, tasks: { "TP-001": [] }, prefer: { "TP-001": ["TP-001"] } }),
		);

		const result = checkDependenciesJson({ projectRoot });
		assert.equal(result.ok, true, result.message);
		assert.equal(result.warning, true);
		assert.match(result.message, /includes itself \(self edge\)/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

// --- Preserve (src/tasks/packet/deps-file.mjs) ---

test("repairDependencies keeps a valid prefer section, sorted like tasks (SP-981)", () => {
	const raw = {
		version: 1,
		tasks: { ...FULL_TASKS, "SP-358": ["SP-341"] },
		prefer: { "TP-001": ["SP-348", "SP-341"], "SP-358": ["SP-341", "SP-348"] },
	};
	const { next, changes } = repairDependencies({ raw, discoveredTasks: DISCOVERED });

	assert.equal(next.version, 1);
	assert.deepEqual(Object.keys(next.tasks), ["SP-341", "SP-348", "SP-358", "TP-001"]);
	assert.deepEqual(Object.keys(next.prefer), ["SP-358", "TP-001"], "prefer keys sorted like tasks");
	assert.deepEqual(next.prefer["TP-001"], ["SP-341", "SP-348"], "prefer targets sorted and deduped");
	assert.deepEqual(next.prefer["SP-358"], ["SP-341", "SP-348"]);
	assert.deepEqual(changes, [], "already-valid file is a no-op");

	// Round-trip: repairing the repaired output is a no-op.
	const again = repairDependencies({ raw: next, discoveredTasks: DISCOVERED });
	assert.deepEqual(again.next, next);
	assert.deepEqual(again.changes, []);
});

test("repairDependencies drops invalid or unknown prefer IDs with reported changes (SP-981)", () => {
	const raw = {
		version: 1,
		tasks: { ...FULL_TASKS },
		prefer: {
			"TP-001": ["XX-999", "junk", 7, "TP-001", "SP-341", "SP-341"],
			"XX-888": ["SP-341"],
			"SP-358": "SP-341",
		},
	};
	const { next, changes } = repairDependencies({ raw, discoveredTasks: DISCOVERED });

	assert.deepEqual(next.prefer, { "TP-001": ["SP-341"] }, "only valid discovered targets survive");
	assert.deepEqual(next.tasks, FULL_TASKS, "tasks untouched by prefer normalization");

	const types = changes.map((c) => `${c.type}:${c.taskId ?? ""}:${c.depId ?? ""}:${c.reason ?? ""}`);
	assert.ok(types.includes("dropped-prefer-target:TP-001:XX-999:unknown-task"), types.join("; "));
	assert.ok(types.includes("dropped-prefer-target:TP-001:junk:invalid-id"), types.join("; "));
	assert.ok(types.includes("dropped-prefer-target:TP-001:7:invalid-id"), types.join("; "));
	assert.ok(types.includes("dropped-prefer-target:TP-001:TP-001:self-edge"), types.join("; "));
	assert.ok(types.includes("dropped-prefer-key:XX-888::unknown-task"), types.join("; "));
	assert.ok(types.includes("dropped-prefer-key:SP-358::invalid-value"), types.join("; "));
});

test("repairDependencies normalizes a non-object prefer and adds none when absent (SP-981)", () => {
	const malformed = repairDependencies({
		raw: { version: 1, tasks: { ...FULL_TASKS }, prefer: ["SP-341"] },
		discoveredTasks: DISCOVERED,
	});
	assert.deepEqual(malformed.next.prefer, {});
	assert.equal(malformed.changes.filter((c) => c.type === "invalid-prefer").length, 1);

	const absent = repairDependencies({
		raw: { version: 1, tasks: { ...FULL_TASKS } },
		discoveredTasks: DISCOVERED,
	});
	assert.equal("prefer" in absent.next, false, "files without prefer gain none");
	assert.deepEqual(absent.changes, []);
});
