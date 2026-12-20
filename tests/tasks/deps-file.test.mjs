import assert from "node:assert/strict";
import test from "node:test";

import { TASK_ID_RE, compareTaskIds } from "../../src/tasks/packet/discover.mjs";
import {
	DEPENDENCIES_SCHEMA_VERSION,
	detectDependenciesShape,
	emptyDependenciesFile,
	repairDependencies,
} from "../../src/tasks/packet/deps-file.mjs";

/** Discovered tasks shared by most cases: TP-001 ← TP-002 ← TP-010 numeric chain. */
const DISCOVERED = [
	{ taskId: "TP-001", dependenciesSection: "- **None**" },
	{ taskId: "TP-002", dependencies: ["TP-001"] },
	{ taskId: "TP-009", dependencies: [] },
	{ taskId: "TP-010", dependencies: ["TP-009"] },
	{ taskId: "SP-999", dependencies: [] },
	{ taskId: "SP-1000", dependencies: [] },
];

/**
 * Local replica of the `checkDependenciesJson` rules (SP-956 must not import or
 * change that preflight code): version 1, `tasks` plain object, IDs match
 * `TASK_ID_RE` for keys and dependency values.
 */
function assertValidV1(next, label) {
	assert.ok(next && typeof next === "object" && !Array.isArray(next), `${label}: not an object`);
	assert.equal(next.version, DEPENDENCIES_SCHEMA_VERSION, `${label}: version`);
	assert.ok(
		typeof next.tasks === "object" && next.tasks !== null && !Array.isArray(next.tasks),
		`${label}: tasks must be an object`,
	);
	for (const [taskId, deps] of Object.entries(next.tasks)) {
		assert.match(taskId, TASK_ID_RE, `${label}: key ${taskId} must match TASK_ID_RE`);
		assert.ok(Array.isArray(deps), `${label}: tasks[${taskId}] must be an array`);
		for (const depId of deps) {
			assert.match(depId, TASK_ID_RE, `${label}: tasks[${taskId}] dep ${depId} must match TASK_ID_RE`);
		}
	}
}

test("emptyDependenciesFile returns a fresh v1 file per call", () => {
	const a = emptyDependenciesFile();
	const b = emptyDependenciesFile();
	assert.deepEqual(a, { version: DEPENDENCIES_SCHEMA_VERSION, tasks: {} });
	assert.deepEqual(b, { version: DEPENDENCIES_SCHEMA_VERSION, tasks: {} });
	assert.notEqual(a, b);
	assert.notEqual(a.tasks, b.tasks);
	a.tasks["TP-001"] = [];
	assert.deepEqual(b.tasks, {});
});

test("detectDependenciesShape classifies v1, edges, bare-map, and invalid", () => {
	assert.equal(detectDependenciesShape({ version: 1, tasks: { "TP-001": [] } }), "v1");
	assert.equal(
		detectDependenciesShape({ version: 1, generatedAt: "x", tasks: {} }),
		"v1",
		"extra top-level fields stay v1",
	);
	assert.equal(detectDependenciesShape({ edges: [{ from: "TP-001", to: "TP-002" }] }), "edges");
	assert.equal(detectDependenciesShape({ edges: [] }), "edges");
	assert.equal(detectDependenciesShape({ "TP-001": [], "TP-002": ["TP-001"] }), "bare-map");
	assert.equal(detectDependenciesShape({}), "bare-map", "empty object is an empty bare map");

	assert.equal(detectDependenciesShape(null), "invalid");
	assert.equal(detectDependenciesShape(undefined), "invalid");
	assert.equal(detectDependenciesShape("nope"), "invalid");
	assert.equal(detectDependenciesShape(42), "invalid");
	assert.equal(detectDependenciesShape([]), "invalid");
	assert.equal(detectDependenciesShape({ version: 2, tasks: {} }), "invalid", "wrong version");
	assert.equal(detectDependenciesShape({ version: 1 }), "invalid", "v1 requires tasks object");
	assert.equal(detectDependenciesShape({ version: 1, tasks: [] }), "invalid", "tasks must not be an array");
	assert.equal(
		detectDependenciesShape({ "TP-001": [], junk: "x" }),
		"invalid",
		"non-array values are not a bare map",
	);
});

test("repairDependencies converts legacy edges into deduped, sorted v1 tasks", () => {
	const raw = {
		edges: [
			{ from: "TP-010", to: "SP-1000" },
			{ from: "TP-010", to: "SP-999" },
			{ from: "TP-010", to: "SP-999" },
			{ from: "TP-002", to: "TP-001" },
		],
	};
	const { next, changes } = repairDependencies({ raw, discoveredTasks: DISCOVERED });

	assertValidV1(next, "edges");
	assert.equal(next.version, 1);
	// Keys sorted with compareTaskIds: prefix first (SP < TP), then numeric
	// (SP-999 < SP-1000, TP-001 < TP-002 < TP-010).
	assert.deepEqual(Object.keys(next.tasks), [
		"SP-999",
		"SP-1000",
		"TP-001",
		"TP-002",
		"TP-009",
		"TP-010",
	]);
	assert.deepEqual(next.tasks["TP-010"], ["SP-999", "SP-1000"], "deps sorted numerically and deduped");
	assert.deepEqual(next.tasks["TP-002"], ["TP-001"]);
	assert.deepEqual(changes.filter((c) => c.type === "converted-edges").length, 1);
});

test("repairDependencies wraps a bare top-level map and drops keys with no task folder", () => {
	const raw = {
		"TP-002": ["TP-001", "TP-001"],
		"SP-1000": [],
		"XX-999": [],
		junk: [],
	};
	const { next, changes } = repairDependencies({ raw, discoveredTasks: DISCOVERED });

	assertValidV1(next, "bare-map");
	assert.equal(next.version, 1);
	assert.deepEqual(next.tasks["TP-002"], ["TP-001"], "bare-map values deduped");
	assert.ok(!("XX-999" in next.tasks), "key without a discovered folder is dropped");
	assert.ok(!("junk" in next.tasks), "non-ID key is dropped");
	assert.ok(changes.some((c) => c.type === "wrapped-bare-map"));
	const dropped = changes.filter((c) => c.type === "dropped-task");
	assert.deepEqual(
		dropped.map((c) => c.taskId).sort(),
		["XX-999", "junk"],
		"dropped keys are reported, never silent",
	);
});

test("repairDependencies is a no-op for an already-valid v1 file (changes empty)", () => {
	const raw = {
		version: 1,
		generatedAt: "2026-12-11T21:24:08.660Z",
		source: "github-issues",
		tasks: { "TP-001": [], "TP-002": ["TP-001"], "TP-009": [], "TP-010": ["TP-009"] },
	};
	const rawSnapshot = structuredClone(raw);
	const { next, changes } = repairDependencies({ raw, discoveredTasks: DISCOVERED.slice(0, 4) });

	assert.deepEqual(changes, [], "a complete v1 file yields no changes");
	assert.deepEqual(next, raw, "v1 repair preserves the file including extra fields");
	assert.deepEqual(raw, rawSnapshot, "repair must not mutate the input");
	// Extra discovered tasks (SP-999/SP-1000 absent here) would be added, so this
	// case passes exactly the four discovered tasks the file already covers.
});

test("repairDependencies fills missing tasks from PROMPT ## Dependencies", () => {
	const discovered = [
		{ taskId: "TP-001", dependenciesSection: "- **None**" },
		{ taskId: "TP-010", dependencies: [] },
		{
			taskId: "TP-011",
			dependenciesSection: "## Dependencies\n\n- TP-010\n- TP-010",
		},
	];
	const raw = { version: 1, tasks: { "TP-001": [] } };
	const { next, changes } = repairDependencies({ raw, discoveredTasks: discovered });

	assertValidV1(next, "fill");
	assert.deepEqual(Object.keys(next.tasks), ["TP-001", "TP-010", "TP-011"], "keys sorted");
	assert.deepEqual(next.tasks["TP-011"], ["TP-010"], "PROMPT bullets parsed, deduped");
	assert.ok(changes.some((c) => c.type === "added-task" && c.taskId === "TP-011"));
	// Existing v1 entries are never overwritten from PROMPT (JSON wins, FR-TASK-05).
	assert.deepEqual(next.tasks["TP-001"], []);
});

test("repairDependencies drops unknown IDs from PROMPT fills and reports them", () => {
	const discovered = [
		{ taskId: "TP-001", dependencies: ["TP-999", "not-an-id", "TP-002"] },
		{ taskId: "TP-002", dependencies: [] },
	];
	const raw = {};
	const { next, changes } = repairDependencies({ raw, discoveredTasks: discovered });

	assertValidV1(next, "unknown-fill");
	assert.deepEqual(next.tasks["TP-001"], ["TP-002"], "only discovered deps survive");
	const dropped = changes.filter((c) => c.type === "dropped-dependency");
	assert.deepEqual(
		dropped.map((c) => c.depId),
		["TP-999", "not-an-id"],
		"unknown IDs dropped and reported",
	);
});

test("repairDependencies drops edges that reference unknown tasks and reports them", () => {
	const raw = {
		edges: [
			{ from: "TP-002", to: "TP-001" },
			{ from: "ZZ-999", to: "TP-001" },
			{ from: "TP-002", to: "ZZ-999" },
			{ from: "junk", to: "TP-001" },
			{ to: "TP-001" },
		],
	};
	const discovered = [
		{ taskId: "TP-001", dependencies: [] },
		{ taskId: "TP-002", dependencies: [] },
	];
	const { next, changes } = repairDependencies({ raw, discoveredTasks: discovered });

	assertValidV1(next, "edge-drops");
	assert.deepEqual(next.tasks["TP-002"], ["TP-001"], "the one valid edge survives");
	const droppedEdges = changes.filter((c) => c.type === "dropped-edge");
	assert.equal(droppedEdges.length, 4, "every dropped edge is reported");
	assert.ok(droppedEdges.every((c) => c.reason), "each drop carries a machine-readable reason");
});

test("repairDependencies reports invalid shapes and rebuilds from discovered tasks", () => {
	for (const raw of [null, "nope", 42, [], { version: 1 }, { "TP-001": "x" }]) {
		const { next, changes } = repairDependencies({ raw, discoveredTasks: DISCOVERED.slice(0, 2) });
		assertValidV1(next, `invalid ${JSON.stringify(raw)}`);
		assert.ok(
			changes.some((c) => c.type === "invalid-shape"),
			`${JSON.stringify(raw)}: invalid shape reported`,
		);
		// Nothing recoverable → no edges invented, tasks come from PROMPT only.
		assert.deepEqual(Object.keys(next.tasks), ["TP-001", "TP-002"]);
		assert.deepEqual(next.tasks["TP-002"], ["TP-001"]);
	}
});

test("repairDependencies replaces non-array v1 values with [] and reports them", () => {
	const raw = { version: 1, tasks: { "TP-001": "broken", "TP-002": ["TP-001"] } };
	const discovered = [
		{ taskId: "TP-001", dependencies: [] },
		{ taskId: "TP-002", dependencies: [] },
	];
	const { next, changes } = repairDependencies({ raw, discoveredTasks: discovered });

	assertValidV1(next, "invalid-value");
	assert.deepEqual(next.tasks["TP-001"], []);
	assert.ok(changes.some((c) => c.type === "invalid-value" && c.taskId === "TP-001"));
});

test("repairDependencies is pure: raw and discoveredTasks inputs are never mutated", () => {
	const raw = { edges: [{ from: "TP-002", to: "TP-001" }], generatedAt: "x" };
	const discovered = structuredClone(DISCOVERED);
	const rawSnapshot = structuredClone(raw);
	const discoveredSnapshot = structuredClone(discovered);

	repairDependencies({ raw, discoveredTasks: discovered });
	assert.deepEqual(raw, rawSnapshot);
	assert.deepEqual(discovered, discoveredSnapshot);
});

test("compareTaskIds orders numeric suffixes for repaired output determinism", () => {
	const sorted = ["SP-1000", "TP-010", "TP-002", "TP-001"].sort(compareTaskIds);
	assert.deepEqual(sorted, ["SP-1000", "TP-001", "TP-002", "TP-010"], "prefix first, then numeric");
	const numeric = ["SP-1000", "SP-999"].sort(compareTaskIds);
	assert.deepEqual(numeric, ["SP-999", "SP-1000"], "numeric within a prefix");
});
