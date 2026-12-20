import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";
import { checkDependenciesJson } from "../../src/config/preflight/discovery.mjs";

function writeTask(projectRoot, taskId, slug = "task") {
	const folder = path.join(projectRoot, "spine-tasks", `${taskId}-${slug}`);
	fs.mkdirSync(folder, { recursive: true });

	const title = `${taskId} ${slug}`;
	const prompt = `# Task: ${taskId} — ${title}

## Mission
Write something.

## Dependencies
- **None**

## File Scope
- \`src/${slug}/${taskId}.txt\`

## Steps
### Step 0: Implement
- [ ] a

### Step 1: Testing & Verification
- [ ] t

## Completion Criteria
- [ ] done

## Do NOT
- do not change files outside File Scope
`;

	fs.writeFileSync(path.join(folder, "PROMPT.md"), prompt, "utf-8");
}

function depsJsonPath(projectRoot) {
	return path.join(projectRoot, "spine-tasks", "dependencies.json");
}

function writeDepsJson(projectRoot, content) {
	fs.writeFileSync(depsJsonPath(projectRoot), content, "utf-8");
}

test("missing dependencies.json passes as a warning suggesting spine deps init (SP-959)", async () => {
	const projectRoot = await initGitRepo("spine-preflight-deps-");
	try {
		// init scaffolds dependencies.json (SP-958); delete it to simulate missing.
		fs.rmSync(depsJsonPath(projectRoot));

		const result = checkDependenciesJson({ projectRoot });
		assert.equal(result.ok, true, result.message);
		assert.equal(result.warning, true);
		assert.match(result.message, /dependencies\.json missing — planner treats as no dependencies/);
		assert.equal(result.suggestedCommand, "spine deps init");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("legacy edges format fails with an explicit message and spine deps repair (SP-959)", async () => {
	const projectRoot = await initGitRepo("spine-preflight-deps-");
	try {
		writeTask(projectRoot, "TP-001");
		writeTask(projectRoot, "TP-002");
		writeDepsJson(
			projectRoot,
			JSON.stringify({ edges: [{ from: "TP-002", to: "TP-001" }] }, null, 2),
		);

		const result = checkDependenciesJson({ projectRoot });
		assert.equal(result.ok, false);
		assert.match(result.message, /legacy edges format/);
		assert.match(result.message, /expected \{ version: 1, tasks: \{\.\.\.\} \}/);
		assert.equal(result.suggestedCommand, "spine deps repair");
		assert.match(result.details.hint, /--write/);
		assert.equal(result.details.shape, "edges");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("bare task map fails naming the expected shape (SP-959)", async () => {
	const projectRoot = await initGitRepo("spine-preflight-deps-");
	try {
		writeTask(projectRoot, "TP-001");
		writeDepsJson(projectRoot, JSON.stringify({ "TP-001": [] }, null, 2));

		const result = checkDependenciesJson({ projectRoot });
		assert.equal(result.ok, false);
		assert.match(result.message, /bare task map/);
		assert.match(result.message, /expected \{ version: 1, tasks: \{\.\.\.\} \}/);
		assert.equal(result.suggestedCommand, "spine deps repair");
		assert.equal(result.details.shape, "bare-map");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("unparseable dependencies.json fails and suggests spine deps repair (SP-959)", async () => {
	const projectRoot = await initGitRepo("spine-preflight-deps-");
	try {
		writeTask(projectRoot, "TP-001");
		writeDepsJson(projectRoot, "{ not json at all");

		const result = checkDependenciesJson({ projectRoot });
		assert.equal(result.ok, false);
		assert.match(result.message, /cannot parse dependencies\.json/);
		assert.equal(result.suggestedCommand, "spine deps repair");
		assert.match(result.details.hint, /--write/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("invalid task IDs fail and suggest spine deps repair (SP-959)", async () => {
	const projectRoot = await initGitRepo("spine-preflight-deps-");
	try {
		writeTask(projectRoot, "TP-001");
		writeDepsJson(
			projectRoot,
			JSON.stringify({ version: 1, tasks: { "TP-001": [], "not-an-id": [] } }, null, 2),
		);

		const result = checkDependenciesJson({ projectRoot });
		assert.equal(result.ok, false);
		assert.match(result.message, /invalid task IDs/);
		assert.equal(result.suggestedCommand, "spine deps repair");
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("unknown task folders fail and suggest spine deps repair (SP-959)", async () => {
	const projectRoot = await initGitRepo("spine-preflight-deps-");
	try {
		writeTask(projectRoot, "TP-001");
		writeDepsJson(
			projectRoot,
			JSON.stringify({ version: 1, tasks: { "TP-001": [], "TP-999": [] } }, null, 2),
		);

		const result = checkDependenciesJson({ projectRoot });
		assert.equal(result.ok, false);
		assert.match(result.message, /unknown task folders/);
		assert.equal(result.suggestedCommand, "spine deps repair");
		assert.deepEqual(result.details.unknownIds, ["TP-999"]);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("valid dependencies.json passes without a warning (SP-959)", async () => {
	const projectRoot = await initGitRepo("spine-preflight-deps-");
	try {
		writeTask(projectRoot, "TP-001", "alpha");
		writeTask(projectRoot, "TP-002", "beta");
		writeDepsJson(
			projectRoot,
			JSON.stringify({ version: 1, tasks: { "TP-001": [], "TP-002": ["TP-001"] } }, null, 2),
		);

		const result = checkDependenciesJson({ projectRoot });
		assert.equal(result.ok, true, result.message);
		assert.equal(result.warning, undefined);
		assert.match(result.message, /dependencies\.json valid/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
