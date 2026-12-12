import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { buildAgentSessionWorkerPrompt } from "../../src/batch/agent-session-worker.mjs";
import {
	buildCommitBoundaryHint,
	buildReviewLevelHint,
	buildWorkerTailPrompt,
	WORKER_TOOLS_HINT,
} from "../../src/batch/worker-prompt.mjs";

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const WORKER_TEMPLATE = path.join(PACKAGE_ROOT, "templates/agents/worker.md");

/** Template body after the YAML front matter (front matter lists tool names, not orders). */
function workerTemplateBody() {
	const lines = fs.readFileSync(WORKER_TEMPLATE, "utf-8").split("\n");
	return lines.slice(lines.indexOf("---", 1) + 1).join("\n");
}

test("worker.md documents progress reporting, stall checkpoint, and coverage policy", () => {
	const text = fs.readFileSync(WORKER_TEMPLATE, "utf-8");
	assert.match(text, /spine_report_progress/);
	assert.doesNotMatch(text, /--type plan|type=plan/i);
	assert.match(text, /lane\.checkpoint_warning|stall grace/i);
	assert.match(text, /77%/);
	// Verify/coverage stay Contract-driven (SP-944): the hardcoded verify script stays gone.
	assert.doesNotMatch(text, /worker-verify/);
});

test("worker.md forbids in-worker review: every spine_review_step mention is a prohibition or engine context", () => {
	const body = workerTemplateBody();
	const reviewLines = body.split("\n").filter((line) => line.includes("spine_review_step"));
	assert.ok(reviewLines.length > 0, "worker.md should state the spine_review_step policy");
	for (const line of reviewLines) {
		assert.match(
			line,
			/not call|never call|skipped|engine/i,
			`spine_review_step mention outside a prohibition or engine context: ${line.trim()}`,
		);
	}
});

test("worker.md documents engine-owned review after .DONE and .DONE exit discipline", () => {
	const text = fs.readFileSync(WORKER_TEMPLATE, "utf-8");
	assert.match(text, /engine runs/i);
	assert.match(text, /after.*\.DONE|after `.DONE`/i);
	assert.match(text, /exit immediately/i);
	assert.match(text, /only when every completion criterion/i);
	assert.doesNotMatch(text, /run \*\*final review\*\* before/i);
});

test("reviewer.md documents final PASS REVISE REPLAN verdicts", () => {
	const reviewerTemplate = path.join(PACKAGE_ROOT, "templates/agents/reviewer.md");
	const text = fs.readFileSync(reviewerTemplate, "utf-8");
	assert.match(text, /PASS/);
	assert.match(text, /REVISE/);
	assert.match(text, /REPLAN/);
	assert.match(text, /--type final|final verdict/i);
});

test("reviewer.md documents the five-gate rubric in fixed order (SP-945)", () => {
	const reviewerTemplate = path.join(PACKAGE_ROOT, "templates/agents/reviewer.md");
	const text = fs.readFileSync(reviewerTemplate, "utf-8");
	assert.match(text, /five-gate/);
	const section = text.match(/## Five-gate rubric[\s\S]*?(?=\n## )/)?.[0];
	assert.ok(section, "reviewer.md should contain a Five-gate rubric section");
	const gateOrder = ["Contract", "Scope", "Do NOT and Completion Criteria", "Tests", "Packet"];
	let cursor = 0;
	for (const gate of gateOrder) {
		const at = section.indexOf(gate, cursor);
		assert.ok(at >= 0, `five-gate rubric is missing or out of order: ${gate}`);
		cursor = at + gate.length;
	}
	assert.match(text, /Line coverage alone is not PASS/);
	assert.match(text, /PASS is forbidden/);
});

test("worker-prompt tail aligns with worker.md commit and review conventions", () => {
	const commitHint = buildCommitBoundaryHint("SP-064");
	assert.match(commitHint, /feat\(SP-064\): complete Step N/);
	assert.doesNotMatch(commitHint, /\{taskId\} step \{n\}/i);

	const reviewHint = buildReviewLevelHint(2);
	assert.match(reviewHint, /do not call spine_review_step or spine review step from the worker/i);
	assert.match(reviewHint, /batch engine after \.DONE/i);
	assert.doesNotMatch(reviewHint, /--type plan|type=plan/i);

	assert.match(WORKER_TOOLS_HINT, /spine_report_progress/);
});

test("buildWorkerTailPrompt does not contradict worker.md on commit format", async () => {
	const taskFolder = path.join(PACKAGE_ROOT, "spine-tasks/SP-064-commit-convention-align");
	const donePath = path.join(taskFolder, ".DONE");
	const tail = await buildWorkerTailPrompt({
		worktreePath: PACKAGE_ROOT,
		taskFolder,
		donePath,
		taskIdHint: "SP-064",
		reviewLevel: 2,
		includePromptInclude: false,
		config: {},
		projectRoot: PACKAGE_ROOT,
	});
	assert.match(tail, /feat\(SP-064\): complete Step N/);
	assert.doesNotMatch(tail, /step \{n\}:/i);
	assert.doesNotMatch(tail, /restart from Step 0/i);
});

test("buildAgentSessionWorkerPrompt includes review hint when level > 0", async () => {
	const taskFolder = path.join(PACKAGE_ROOT, "spine-tasks/SP-064-commit-convention-align");
	const prompt = await buildAgentSessionWorkerPrompt({
		worktreePath: PACKAGE_ROOT,
		taskFolder,
		config: {},
	});
	assert.match(prompt, /spine_review_step/);
	assert.match(prompt, /feat\(SP-064\): complete Step N/);
});
