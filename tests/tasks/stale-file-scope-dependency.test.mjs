import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import { listPrelandedFileScopeStaleTasks } from "../../src/config/preflight/integrate-plan.mjs";
import { parseContract } from "../../src/tasks/packet/parse-prompt.mjs";
import { collectStaleFileScopeMustChangeWarnings } from "../../src/tasks/packet/validate-prompt.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

const PARENT_ID = "SP-100";
const CHILD_ID = "SP-101";
const FEATURE_REL_PATH = "src/dependency-feature.mjs";
const CHILD_PROMPT_REL_PATH = "spine-tasks/SP-101-child-task/PROMPT.md";

/**
 * @param {string} taskId
 * @param {string[]} dependencies
 */
function taskPrompt(taskId, dependencies) {
	const dependencyLines =
		dependencies.length > 0
			? dependencies.map((dependency) => `- ${dependency}`).join("\n")
			: "- **None**";
	return `# Task: ${taskId} — Dependency warning fixture

## Mission
Exercise dependency-aware stale file scope warnings.

## Dependencies
${dependencyLines}

## File Scope
- \`${FEATURE_REL_PATH}\`

## Contract

| Field | Value |
|-------|-------|
| testCommand | \`true\` |
| fileScopeMustChange | \`${FEATURE_REL_PATH}\` |

## Steps
### Step 1: Work
- [ ] one

### Step 2: Testing & Verification
- [ ] verify

## Completion Criteria
- [ ] done

## Do NOT
- skip
`;
}

/**
 * @param {string} projectRoot
 * @param {string} message
 */
function gitCommitAll(projectRoot, message) {
	execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
	execFileSync("git", ["commit", "-m", message], { cwd: projectRoot, stdio: "ignore" });
}

/**
 * @param {string} projectRoot
 * @param {string} taskId
 * @param {string} slug
 * @param {string} prompt
 */
function writeTask(projectRoot, taskId, slug, prompt) {
	const folder = path.join(projectRoot, "spine-tasks", `${taskId}-${slug}`);
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(path.join(folder, "PROMPT.md"), prompt, "utf-8");
	fs.writeFileSync(path.join(folder, "STATUS.md"), "# Status\n", "utf-8");
}

/**
 * @param {string} projectRoot
 * @param {{ promptEdge?: boolean, jsonEdge?: boolean }} [options]
 */
function stageParentAndChild(projectRoot, options = {}) {
	const promptEdge = options.promptEdge ?? true;
	const jsonEdge = options.jsonEdge ?? true;
	const childPrompt = taskPrompt(CHILD_ID, promptEdge ? [PARENT_ID] : []);
	writeTask(projectRoot, PARENT_ID, "parent-task", taskPrompt(PARENT_ID, []));
	writeTask(projectRoot, CHILD_ID, "child-task", childPrompt);
	fs.writeFileSync(
		path.join(projectRoot, "spine-tasks", "dependencies.json"),
		JSON.stringify({
			version: 1,
			tasks: {
				[PARENT_ID]: [],
				[CHILD_ID]: jsonEdge ? [PARENT_ID] : [],
			},
		}),
		"utf-8",
	);
	gitCommitAll(projectRoot, "stage parent and child tasks");
	return childPrompt;
}

/**
 * @param {string} projectRoot
 */
function writeFeature(projectRoot) {
	const featurePath = path.join(projectRoot, FEATURE_REL_PATH);
	fs.mkdirSync(path.dirname(featurePath), { recursive: true });
	fs.writeFileSync(featurePath, "export const dependencyCreated = true;\n", "utf-8");
}

/**
 * @param {string} projectRoot
 */
function markParentDone(projectRoot) {
	fs.writeFileSync(
		path.join(projectRoot, "spine-tasks", "SP-100-parent-task", ".DONE"),
		"",
		"utf-8",
	);
}

/**
 * @param {string} projectRoot
 * @param {string} childPrompt
 */
function childWarnings(projectRoot, childPrompt) {
	return collectStaleFileScopeMustChangeWarnings(
		projectRoot,
		parseContract(childPrompt),
		CHILD_PROMPT_REL_PATH,
		{ promptMarkdown: childPrompt },
	);
}

test("JSON-declared dependency subject commits do not look pre-landed to validate or preflight", async () => {
	const projectRoot = await initGitRepo("stale-scope-json-dependency-");
	try {
		const childPrompt = stageParentAndChild(projectRoot, { promptEdge: false });
		writeFeature(projectRoot);
		gitCommitAll(projectRoot, "feat(SP-100): complete Step 1 — create feature");
		markParentDone(projectRoot);
		gitCommitAll(projectRoot, "feat(SP-100): complete Step 3 — land dependency");

		assert.deepEqual(childWarnings(projectRoot, childPrompt), []);
		assert.deepEqual(listPrelandedFileScopeStaleTasks({ projectRoot }), []);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("PROMPT-declared dependency packet commit suppresses the stale warning", async () => {
	const projectRoot = await initGitRepo("stale-scope-prompt-dependency-");
	try {
		const childPrompt = stageParentAndChild(projectRoot, { jsonEdge: false });
		writeFeature(projectRoot);
		markParentDone(projectRoot);
		gitCommitAll(projectRoot, "land parent output and delivery marker");

		assert.deepEqual(childWarnings(projectRoot, childPrompt), []);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("unrelated post-dependency change on the same path still warns", async () => {
	const projectRoot = await initGitRepo("stale-scope-unrelated-change-");
	try {
		const childPrompt = stageParentAndChild(projectRoot);
		writeFeature(projectRoot);
		markParentDone(projectRoot);
		gitCommitAll(projectRoot, "feat(SP-100): land parent feature");
		fs.appendFileSync(path.join(projectRoot, FEATURE_REL_PATH), "export const extra = true;\n");
		gitCommitAll(projectRoot, "fix: unrelated feature follow-up");

		const warnings = childWarnings(projectRoot, childPrompt);
		assert.equal(warnings.length, 1);
		assert.match(warnings[0], /pre-landed/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("self-authored post-dependency change on the same path still warns", async () => {
	const projectRoot = await initGitRepo("stale-scope-self-change-");
	try {
		const childPrompt = stageParentAndChild(projectRoot);
		writeFeature(projectRoot);
		markParentDone(projectRoot);
		gitCommitAll(projectRoot, "feat(SP-100): land parent feature");
		fs.appendFileSync(path.join(projectRoot, FEATURE_REL_PATH), "export const child = true;\n");
		gitCommitAll(projectRoot, "feat(SP-101): preland child implementation");

		const warnings = childWarnings(projectRoot, childPrompt);
		assert.equal(warnings.length, 1);
		assert.match(warnings[0], /pre-landed/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});

test("dependency-authored path change warns until the dependency has landed", async () => {
	const projectRoot = await initGitRepo("stale-scope-unlanded-dependency-");
	try {
		const childPrompt = stageParentAndChild(projectRoot);
		writeFeature(projectRoot);
		gitCommitAll(projectRoot, "feat(SP-100): create feature without landing");

		const warnings = childWarnings(projectRoot, childPrompt);
		assert.equal(warnings.length, 1);
		assert.match(warnings[0], /pre-landed/);
	} finally {
		await destroyGitRepo(projectRoot);
	}
});
