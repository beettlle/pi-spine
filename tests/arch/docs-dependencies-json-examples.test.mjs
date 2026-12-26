/**
 * Arch guard: every documented `dependencies.json` example must match the shape
 * the engine accepts (SP-960 / #443).
 *
 * Docs drifted from `src/config/preflight/discovery.mjs` (`checkDependenciesJson`)
 * for months without a test noticing: the Cursor rule showed an `edges` array and
 * the skill showed a bare task map, both of which the engine rejects. SP-954
 * repaired the known offenders; this guard stops the same class of drift.
 *
 * Candidate selection (any fenced ```json block that):
 *   - follows a line mentioning `dependencies.json` within 3 lines, or
 *   - has a top-level `tasks` or `edges` key.
 * Blocks explicitly labeled as counter-examples (preceding line contains `❌`
 * or `Bad:`) are skipped — they document rejected shapes on purpose.
 *
 * Each candidate must parse and satisfy the engine v1 contract:
 *   `version === 1` and a `tasks` object whose values are arrays of task-ID
 *   strings matching `TASK_ID_RE` (imported from the engine, so the two cannot
 *   drift independently).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { TASK_ID_RE } from "../../src/tasks/packet/discover.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Doc roots scanned for documented examples. */
const DOC_ROOTS = [".cursor/rules", "skills", "docs", "templates"].map((dir) =>
	path.join(REPO_ROOT, dir),
);

/** Directories never scanned (build output, vendored code). */
const SKIP_DIRS = new Set(["node_modules", "coverage", "graphify-out", ".git"]);

const MENTION_RE = /dependencies\.json/;
const COUNTER_EXAMPLE_RE = /❌|Bad:/;
/** How many lines before the fence a `dependencies.json` mention (or counter-example label) may sit. */
const INTRO_WINDOW_LINES = 3;

/**
 * Recursively list markdown files under `root` (POSIX repo-relative paths).
 *
 * @param {string} root
 * @returns {string[]}
 */
function walkMarkdownFiles(root) {
	if (!fs.existsSync(root)) return [];
	const files = [];
	const stack = [root];
	while (stack.length > 0) {
		const dir = stack.pop();
		for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
			if (entry.isDirectory()) {
				if (!SKIP_DIRS.has(entry.name)) stack.push(path.join(dir, entry.name));
			} else if (entry.isFile() && /\.(md|mdc)$/.test(entry.name)) {
				files.push(path.relative(REPO_ROOT, path.join(dir, entry.name)));
			}
		}
	}
	return files.sort();
}

/**
 * Extract fenced ```json blocks with their candidacy metadata.
 *
 * @param {string} content
 * @returns {Array<{ startLine: number, code: string, mentionedRecently: boolean, isCounterExample: boolean }>}
 */
function extractJsonBlocks(content) {
	const lines = content.split("\n");
	/** @type {Array<{ startLine: number, code: string, mentionedRecently: boolean, isCounterExample: boolean }>} */
	const blocks = [];
	/** @type {number[]} */
	let mentionLines = [];
	let inFence = false;

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const lineNo = i + 1;
		if (inFence) {
			if (/^```/.test(line)) inFence = false;
			continue;
		}
		if (MENTION_RE.test(line)) mentionLines.push(lineNo);
		if (!/^```json\b/.test(line)) continue;

		const codeLines = [];
		let j = i + 1;
		while (j < lines.length && !/^```/.test(lines[j])) {
			codeLines.push(lines[j]);
			j++;
		}
		const intro = lines.slice(Math.max(0, i - INTRO_WINDOW_LINES), i);
		blocks.push({
			startLine: lineNo,
			code: codeLines.join("\n"),
			mentionedRecently: mentionLines.some((m) => lineNo - m >= 1 && lineNo - m <= INTRO_WINDOW_LINES),
			isCounterExample: intro.some((l) => COUNTER_EXAMPLE_RE.test(l)),
		});
		inFence = j < lines.length; // unterminated fence consumes the rest
		mentionLines = [];
	}
	return blocks;
}

/**
 * Whether a block plausibly carries a top-level `tasks`/`edges` key. When the
 * block parses, top-level-ness is exact; when it does not parse, a regex
 * fallback keeps malformed blocks in the candidate set (fail-closed).
 *
 * @param {string} code
 * @returns {boolean}
 */
function hasTopLevelTasksOrEdgesKey(code) {
	try {
		const parsed = JSON.parse(code);
		if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return false;
		return "tasks" in parsed || "edges" in parsed;
	} catch {
		return /"(?:tasks|edges)"\s*:/.test(code);
	}
}

function isCandidateBlock(block) {
	if (block.isCounterExample) return false;
	return block.mentionedRecently || hasTopLevelTasksOrEdgesKey(block.code);
}

/**
 * Validate one example block against the engine's dependencies.json v1 contract
 * (mirrors `checkDependenciesJson` in `src/config/preflight/discovery.mjs`).
 *
 * @param {{ code: string }} block
 * @returns {string[]} problems, empty when the block is a valid v1 example
 */
function checkExampleBlock(block) {
	const { code } = block;
	/** @type {string[]} */
	const problems = [];
	let parsed;
	try {
		parsed = JSON.parse(code);
	} catch (err) {
		return [`does not parse as JSON: ${err?.message ?? err}`];
	}

	if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
		return [`top-level value must be an object (found ${JSON.stringify(parsed) ?? "n/a"})`];
	}
	if (parsed.version !== 1) {
		problems.push(`"version" must be 1 (found ${JSON.stringify(parsed.version ?? null)})`);
	}
	if (typeof parsed.tasks !== "object" || parsed.tasks === null || Array.isArray(parsed.tasks)) {
		problems.push('"tasks" must be an object mapping task IDs to dependency ID arrays');
		return problems;
	}

	for (const [taskId, deps] of Object.entries(parsed.tasks)) {
		if (!TASK_ID_RE.test(taskId)) {
			problems.push(`"tasks" key ${JSON.stringify(taskId)} is not a valid task ID (PREFIX-###)`);
		}
		if (!Array.isArray(deps)) {
			problems.push(`"tasks"${taskId ? `.${JSON.stringify(taskId)}` : ""} must be an array of dependency task IDs`);
			continue;
		}
		for (const dep of deps) {
			if (typeof dep !== "string" || !TASK_ID_RE.test(dep)) {
				problems.push(
					`"tasks"${taskId ? `.${JSON.stringify(taskId)}` : ""} has invalid dependency ID ${JSON.stringify(dep ?? null)} (expected PREFIX-### string)`,
				);
			}
		}
	}

	// SP-981: optional `prefer` section (soft edges) follows the same ID rules
	// as `tasks`. The engine accepts unknown folders / self edges with only a
	// warning, so this guard validates shape and IDs, not discovery.
	if (parsed.prefer !== undefined) {
		if (typeof parsed.prefer !== "object" || parsed.prefer === null || Array.isArray(parsed.prefer)) {
			problems.push('"prefer" must be an object mapping task IDs to arrays of task IDs to land after');
			return problems;
		}
		for (const [taskId, targets] of Object.entries(parsed.prefer)) {
			if (!TASK_ID_RE.test(taskId)) {
				problems.push(`"prefer" key ${JSON.stringify(taskId)} is not a valid task ID (PREFIX-###)`);
			}
			if (!Array.isArray(targets)) {
				problems.push(`"prefer"${taskId ? `.${JSON.stringify(taskId)}` : ""} must be an array of task IDs`);
				continue;
			}
			for (const target of targets) {
				if (typeof target !== "string" || !TASK_ID_RE.test(target)) {
					problems.push(
						`"prefer"${taskId ? `.${JSON.stringify(taskId)}` : ""} has invalid task ID ${JSON.stringify(target ?? null)} (expected PREFIX-### string)`,
					);
				}
			}
		}
	}
	return problems;
}

/**
 * Collect `file:line — problem` violations for one document.
 *
 * @param {string} file repo-relative POSIX path (used in failure messages)
 * @param {string} content
 * @returns {string[]}
 */
function collectProblems(file, content) {
	/** @type {string[]} */
	const problems = [];
	for (const block of extractJsonBlocks(content)) {
		if (!isCandidateBlock(block)) continue;
		for (const problem of checkExampleBlock(block)) {
			problems.push(`${file}:${block.startLine} — ${problem}`);
		}
	}
	return problems;
}

test("every documented dependencies.json example matches the engine v1 shape", () => {
	/** @type {string[]} */
	const problems = [];
	let candidateCount = 0;
	for (const root of DOC_ROOTS) {
		for (const file of walkMarkdownFiles(root)) {
			const content = fs.readFileSync(path.join(REPO_ROOT, file), "utf-8");
			const fileProblems = collectProblems(file, content);
			candidateCount += extractJsonBlocks(content).filter(isCandidateBlock).length;
			problems.push(...fileProblems);
		}
	}

	assert.ok(
		candidateCount > 0,
		"guard found no candidate blocks — extraction is broken or all docs were removed",
	);
	assert.deepEqual(
		problems,
		[],
		`${candidateCount} documented dependencies.json example block(s) checked; drift found:\n${problems.join("\n")}`,
	);
});

test("self-test: rejects edges-shaped sample", () => {
	const problems = checkExampleBlock({
		code: JSON.stringify({ version: 1, edges: [{ from: "SP-001", to: "SP-002" }] }),
	});
	assert.ok(
		problems.some((p) => p.includes('"tasks" must be an object')),
		`edges sample not rejected: ${problems.join("; ")}`,
	);
});

test("self-test: rejects bare task map without version/tasks envelope", () => {
	const problems = checkExampleBlock({ code: JSON.stringify({ "SP-042": ["SP-041"] }) });
	assert.ok(
		problems.some((p) => p.includes('"version" must be 1')),
		`bare map not rejected for version: ${problems.join("; ")}`,
	);
	assert.ok(
		problems.some((p) => p.includes('"tasks" must be an object')),
		`bare map not rejected for tasks: ${problems.join("; ")}`,
	);
});

test("self-test: rejects malformed dependency IDs", () => {
	const problems = checkExampleBlock({
		code: JSON.stringify({ version: 1, tasks: { "SP-042": ["SP-41", 7] } }),
	});
	assert.equal(problems.length, 2, problems.join("; "));
	assert.ok(problems.every((p) => p.includes("invalid dependency ID")), problems.join("; "));
});

test("self-test: accepts a valid v1 example", () => {
	const problems = checkExampleBlock({
		code: JSON.stringify({ version: 1, tasks: { "SP-042": ["SP-041"], "SP-1000": [] } }),
	});
	assert.deepEqual(problems, []);
});

test("self-test: accepts a valid v1 example with a prefer section (SP-981)", () => {
	const problems = checkExampleBlock({
		code: JSON.stringify({
			version: 1,
			tasks: { "SP-981": [], "SP-982": [], "SP-983": [] },
			prefer: { "SP-982": ["SP-981"], "SP-983": ["SP-981"] },
		}),
	});
	assert.deepEqual(problems, []);
});

test("self-test: rejects a malformed prefer section (SP-981)", () => {
	const nonObject = checkExampleBlock({
		code: JSON.stringify({ version: 1, tasks: {}, prefer: ["SP-001"] }),
	});
	assert.ok(
		nonObject.some((p) => p.includes('"prefer" must be an object')),
		`non-object prefer not rejected: ${nonObject.join("; ")}`,
	);

	const badIds = checkExampleBlock({
		code: JSON.stringify({ version: 1, tasks: { "SP-982": [] }, prefer: { "SP-982": ["nope", 7] } }),
	});
	assert.equal(badIds.length, 2, badIds.join("; "));
	assert.ok(badIds.every((p) => p.includes("has invalid task ID")), badIds.join("; "));

	const badKey = checkExampleBlock({
		code: JSON.stringify({ version: 1, tasks: { "SP-982": [] }, prefer: { "not-an-id": ["SP-982"] } }),
	});
	assert.ok(
		badKey.some((p) => p.includes('"prefer" key')),
		`invalid prefer key not rejected: ${badKey.join("; ")}`,
	);

	const nonArray = checkExampleBlock({
		code: JSON.stringify({ version: 1, tasks: { "SP-982": [] }, prefer: { "SP-982": "SP-981" } }),
	});
	assert.ok(
		nonArray.some((p) => p.includes('"prefer"."SP-982" must be an array')),
		`non-array prefer value not rejected: ${nonArray.join("; ")}`,
	);
});

test("self-test: labeled counter-examples are skipped, unlabeled ones kept", () => {
	const markdown = [
		"❌ Bad: edges array (the engine rejects this):",
		"```json",
		'{"version":1,"edges":[{"from":"SP-001","to":"SP-002"}]}',
		"```",
		"",
		"In `dependencies.json`:",
		"```json",
		'{"version":1,"tasks":{"SP-042":["SP-041"]}}',
		"```",
	].join("\n");

	const candidates = extractJsonBlocks(markdown).filter(isCandidateBlock);
	assert.equal(candidates.length, 1, "exactly the unlabeled v1 block must remain a candidate");
	assert.deepEqual(collectProblems("docs/example.md", markdown), []);
});

test("self-test: failure messages name file and line", () => {
	const markdown = [
		"Dependencies live in `dependencies.json`:",
		"```json",
		'{"version":1,"edges":[]}',
		"```",
	].join("\n");
	const problems = collectProblems("docs/example.md", markdown);
	assert.equal(problems.length, 1, problems.join("; "));
	assert.match(problems[0], /^docs\/example\.md:2 — /);
	assert.match(problems[0], /"tasks" must be an object/);
});
