import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { readJournalEvents } from "../../src/batch/journal.mjs";
import { resolveScopedDirtyPaths } from "../../src/batch/heartbeat.mjs";
import {
	extractPorcelainPath,
	unquoteGitPorcelainPath,
} from "../../src/batch/lane-dirty-check-git.mjs";
import { laneWorktreePath } from "../../src/batch/worktree.mjs";
import { evidenceDir } from "../../src/batch/evidence.mjs";
import {
	attemptScopedSalvageCommit,
	inspectLaneSalvage,
	recordTaskFailureSalvage,
	resolveSalvageConfig,
} from "../../src/batch/salvage.mjs";
import { minimalValidPromptMarkdown } from "../helpers/smoke-task-prompt.mjs";
import { destroyGitRepo, initGitRepo } from "../helpers/git-fixture.mjs";

test("unquoteGitPorcelainPath decodes Linux CI octal escapes and leaves plain paths", () => {
	assert.equal(unquoteGitPorcelainPath("assets/tracked.txt"), "assets/tracked.txt");
	assert.equal(
		unquoteGitPorcelainPath('"assets/w\\303\\251ird file.txt"'),
		"assets/wéird file.txt",
	);
	assert.equal(
		unquoteGitPorcelainPath('"assets/wéird file.txt"'),
		"assets/wéird file.txt",
	);
	assert.equal(
		extractPorcelainPath('?? "assets/w\\303\\251ird file.txt"'),
		"assets/wéird file.txt",
	);
	assert.equal(
		extractPorcelainPath('R  "assets/old.txt" -> "assets/w\\303\\251ird-new.txt"'),
		"assets/wéird-new.txt",
	);
});

/**
 * @param {string} projectRoot
 * @param {string} message
 */
function execCommit(projectRoot, message) {
	execFileSync("git", ["add", "-A"], { cwd: projectRoot, stdio: "ignore" });
	execFileSync("git", ["commit", "-m", message], { cwd: projectRoot, stdio: "ignore" });
}

/**
 * @param {string} cwd
 */
function headOf(cwd) {
	return execFileSync("git", ["rev-parse", "HEAD"], { cwd, encoding: "utf-8" }).trim();
}

/**
 * Plain throwaway git repo for inspection-level tests (no spine init needed).
 *
 * @param {string} prefix
 */
function makePlainRepo(prefix) {
	const worktree = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
	execFileSync("git", ["init"], { cwd: worktree, stdio: "ignore" });
	execFileSync("git", ["config", "user.email", "t@e.com"], { cwd: worktree, stdio: "ignore" });
	execFileSync("git", ["config", "user.name", "T"], { cwd: worktree, stdio: "ignore" });
	return worktree;
}

/**
 * @param {string} projectRoot
 * @param {string} taskId
 * @param {string} fileScopePath
 */
function writeSmokeTask(projectRoot, taskId, fileScopePath) {
	const folder = path.join(projectRoot, "spine-tasks", `${taskId}-smoke`);
	fs.mkdirSync(folder, { recursive: true });
	fs.writeFileSync(
		path.join(folder, "PROMPT.md"),
		minimalValidPromptMarkdown(taskId, {
			fileScope: fileScopePath,
			mission: "Advisory file-scope salvage smoke.",
		}),
		"utf-8",
	);
	return folder;
}

test("resolveSalvageConfig carries fileScopeMode and fails closed on invalid modes", () => {
	assert.equal(resolveSalvageConfig({}).fileScopeMode, "strict");
	assert.equal(resolveSalvageConfig({ lanes: {} }).fileScopeMode, "strict");
	assert.equal(resolveSalvageConfig({ lanes: { fileScopeMode: "strict" } }).fileScopeMode, "strict");
	assert.equal(
		resolveSalvageConfig({ lanes: { fileScopeMode: "advisory", autoCommitOnStall: true } })
			.fileScopeMode,
		"advisory",
	);
	assert.throws(
		() => resolveSalvageConfig({ lanes: { fileScopeMode: "warn" } }),
		/lanes\.fileScopeMode/,
	);
});

test("advisory + empty scope inspection lists worktree dirty paths, excludes task folder, recommends review_unbounded_wip", async () => {
	const worktree = makePlainRepo("salvage-adv-inspect-");
	const taskFolder = path.join(worktree, "spine-tasks", "TP-950-smoke");
	fs.mkdirSync(path.join(worktree, "src"), { recursive: true });
	fs.mkdirSync(taskFolder, { recursive: true });
	fs.writeFileSync(path.join(worktree, "src", "wip.txt"), "base\n", "utf-8");
	fs.writeFileSync(path.join(worktree, "worker-usage.json"), "{}\n", "utf-8");
	execFileSync("git", ["add", "-A"], { cwd: worktree, stdio: "ignore" });
	execFileSync("git", ["commit", "-m", "init"], { cwd: worktree, stdio: "ignore" });

	// Product WIP outside any File Scope, plus dirt that must stay excluded:
	// the task folder and the engine-owned usage sidecar (#380).
	fs.writeFileSync(path.join(worktree, "src", "wip.txt"), "uncommitted\n", "utf-8");
	fs.writeFileSync(path.join(worktree, "other.txt"), "also dirty\n", "utf-8");
	fs.writeFileSync(path.join(taskFolder, "STATUS.md"), "wip\n", "utf-8");
	fs.writeFileSync(path.join(worktree, "worker-usage.json"), '{"tokensIn":1}\n', "utf-8");

	const inspection = inspectLaneSalvage({
		worktreePath: worktree,
		fileScopePaths: [],
		taskFolder,
		fileScopeMode: "advisory",
	});
	assert.deepEqual(inspection.dirtyPaths, ["other.txt", "src/wip.txt"]);
	assert.equal(inspection.changedFileCount, 2);
	assert.equal(inspection.salvageable, true);
	assert.equal(inspection.recommendedAction, "review_unbounded_wip");

	// Once the worktree is clean again, advisory + empty scope honestly reports
	// "no changes" (the recommendation only applies while dirty files exist).
	execCommit(worktree, "clean up wip");
	const clean = inspectLaneSalvage({
		worktreePath: worktree,
		fileScopePaths: [],
		taskFolder,
		fileScopeMode: "advisory",
	});
	assert.deepEqual(clean.dirtyPaths, []);
	assert.equal(clean.salvageable, false);
	assert.equal(clean.recommendedAction, "no_scoped_uncommitted_changes");

	await destroyGitRepo(worktree);
});

test("advisory empty-scope porcelain parsing matches heartbeat resolveScopedDirtyPaths (column-2 space, quoted, rename)", async () => {
	const worktree = makePlainRepo("salvage-adv-parity-");
	const taskFolder = path.join(worktree, "spine-tasks", "TP-955-parity");
	fs.mkdirSync(path.join(worktree, "assets"), { recursive: true });
	fs.mkdirSync(taskFolder, { recursive: true });
	fs.writeFileSync(path.join(worktree, "assets", "tracked.txt"), "base\n", "utf-8");
	fs.writeFileSync(path.join(worktree, "assets", "renamed-old.txt"), "rename me\n", "utf-8");
	execFileSync("git", ["add", "-A"], { cwd: worktree, stdio: "ignore" });
	execFileSync("git", ["commit", "-m", "init"], { cwd: worktree, stdio: "ignore" });

	// ` M path` — worktree-only modification: the path is preceded by a space
	// at porcelain column 2 (heartbeat.mjs parity case).
	fs.writeFileSync(path.join(worktree, "assets", "tracked.txt"), "dirty\n", "utf-8");
	// `?? "…"` — non-ASCII name forces git to emit a quoted porcelain path.
	fs.writeFileSync(path.join(worktree, "assets", "wéird file.txt"), "quoted\n", "utf-8");
	// `R  old -> new` — staged rename entry.
	execFileSync("git", ["mv", "assets/renamed-old.txt", "assets/renamed-new.txt"], {
		cwd: worktree,
		stdio: "ignore",
	});

	const advisoryList = inspectLaneSalvage({
		worktreePath: worktree,
		fileScopePaths: [],
		taskFolder,
		fileScopeMode: "advisory",
	}).dirtyPaths;

	// Heartbeat's scoped parser (plain --porcelain) must produce the identical
	// list when the same dirt is in scope. assets/ is committed, so untracked
	// entries cannot collapse differently between -uall and plain porcelain.
	// Both parsers unquote C-style `core.quotepath` escapes so Linux CI octal
	// quoting (`"w\303\251ird"`) matches macOS literal UTF-8 inside quotes.
	const heartbeatList = resolveScopedDirtyPaths(worktree, ["assets/"], taskFolder);
	assert.deepEqual(advisoryList, heartbeatList);
	assert.ok(
		advisoryList.includes("assets/tracked.txt"),
		"column-2-space ` M` porcelain line parsed",
	);
	assert.ok(
		advisoryList.includes("assets/wéird file.txt"),
		"quoted porcelain path unquoted to real UTF-8 path",
	);
	assert.ok(
		advisoryList.includes("assets/renamed-new.txt"),
		"rename resolved to destination path",
	);

	await destroyGitRepo(worktree);
});

test("advisory + empty scope refuses auto-commit with advisory_scope_unbounded and commits nothing", async () => {
	const projectRoot = await initGitRepo("salvage-adv-refuse-");
	const batchId = "advbatch001";
	const taskId = "TP-951";
	const dirtyFile = "src/wip.txt";
	writeSmokeTask(projectRoot, taskId, "");
	fs.mkdirSync(path.join(projectRoot, "src"), { recursive: true });
	fs.writeFileSync(path.join(projectRoot, dirtyFile), "base\n", "utf-8");
	execCommit(projectRoot, "task");

	const taskBranch = `task/spine-lane-1-${batchId}`;
	const wt = laneWorktreePath(projectRoot, batchId, 1);
	fs.mkdirSync(path.dirname(wt), { recursive: true });
	execFileSync("git", ["worktree", "add", "-B", taskBranch, wt, "main"], {
		cwd: projectRoot,
		stdio: "ignore",
	});
	fs.mkdirSync(path.dirname(path.join(wt, dirtyFile)), { recursive: true });
	fs.writeFileSync(path.join(wt, dirtyFile), "unbounded wip\n", "utf-8");
	const taskFolder = path.join(wt, "spine-tasks", `${taskId}-smoke`);
	fs.mkdirSync(taskFolder, { recursive: true });

	const headBefore = headOf(wt);
	const salvageFields = recordTaskFailureSalvage({
		projectRoot,
		batchId,
		laneNumber: 1,
		laneId: "lane-1",
		taskId,
		correlationId: "corr-adv",
		worktreePath: wt,
		fileScopePaths: [],
		taskFolder,
		workerResult: { doneFound: false, classification: "stall_timeout" },
		config: { lanes: { autoCommitOnStall: true, fileScopeMode: "advisory" } },
		batchPhase: "running",
		taskBranch,
	});

	assert.equal(salvageFields.salvageCommitted, false);
	assert.equal(salvageFields.salvageCommitRefused, true);
	assert.equal(salvageFields.salvageCommitReason, "advisory_scope_unbounded");

	assert.equal(headOf(wt), headBefore, "refusal must not create a commit");
	assert.equal(
		fs.readFileSync(path.join(wt, dirtyFile), "utf-8"),
		"unbounded wip\n",
		"WIP must stay on disk untouched",
	);

	const events = readJournalEvents(projectRoot, batchId);
	const commitEvent = events.find((e) => e.type === "lane.salvage_commit");
	assert.ok(commitEvent, "refusal must be journaled through the existing salvage_commit event");
	assert.equal(commitEvent.payload.committed, false);
	assert.equal(commitEvent.payload.refused, true);
	assert.equal(commitEvent.payload.reason, "advisory_scope_unbounded");

	const inspectionEvent = events.find((e) => e.type === "lane.salvage_inspection");
	assert.ok(inspectionEvent);
	assert.ok(
		inspectionEvent.payload.dirtyPaths.includes(dirtyFile),
		"inspection must still list the dirty path for operator review",
	);
	assert.equal(inspectionEvent.payload.changedFileCount, 1);
	assert.equal(inspectionEvent.payload.salvageable, true);
	// Step 3: no new journal event names may be introduced.
	assert.equal(
		events.some((e) => /advisory|unbounded/i.test(e.type)),
		false,
		`unexpected new event names: ${events.map((e) => e.type).join(", ")}`,
	);

	const evidence = JSON.parse(
		fs.readFileSync(path.join(evidenceDir(projectRoot, batchId), `salvage-${taskId}.json`), "utf-8"),
	);
	assert.equal(evidence.salvageCommit?.refused, true);
	assert.equal(evidence.salvageCommit?.reason, "advisory_scope_unbounded");

	await destroyGitRepo(projectRoot);
});

test("advisory + coarse directory scope keeps prefix semantics and commits only files under that dir", async () => {
	const projectRoot = await initGitRepo("salvage-adv-dir-");
	const batchId = "advbatch002";
	const taskId = "TP-952";
	const inScope = "src/keep.txt";
	const outOfScope = "other/loose.txt";
	writeSmokeTask(projectRoot, taskId, "src/");
	execCommit(projectRoot, "task");

	const taskBranch = `task/spine-lane-1-${batchId}`;
	const wt = laneWorktreePath(projectRoot, batchId, 1);
	fs.mkdirSync(path.dirname(wt), { recursive: true });
	execFileSync("git", ["worktree", "add", "-B", taskBranch, wt, "main"], {
		cwd: projectRoot,
		stdio: "ignore",
	});
	fs.mkdirSync(path.join(wt, "src"), { recursive: true });
	fs.mkdirSync(path.join(wt, "other"), { recursive: true });
	fs.writeFileSync(path.join(wt, inScope), "bounded wip\n", "utf-8");
	fs.writeFileSync(path.join(wt, outOfScope), "stays dirty\n", "utf-8");
	const taskFolder = path.join(wt, "spine-tasks", `${taskId}-smoke`);

	const salvageFields = recordTaskFailureSalvage({
		projectRoot,
		batchId,
		laneNumber: 1,
		laneId: "lane-1",
		taskId,
		correlationId: "corr-adv-dir",
		worktreePath: wt,
		fileScopePaths: ["src"],
		taskFolder,
		workerResult: { doneFound: false, classification: "stall_timeout" },
		config: { lanes: { autoCommitOnStall: true, fileScopeMode: "advisory" } },
		batchPhase: "running",
		taskBranch,
	});

	assert.equal(salvageFields.salvageCommitted, true);
	assert.ok(salvageFields.salvageCommitSha);

	const show = execFileSync("git", ["show", "--name-only", "--format=", "HEAD"], {
		cwd: wt,
		encoding: "utf-8",
	});
	assert.ok(show.includes(inScope));
	assert.ok(!show.includes(outOfScope), "out-of-scope file must not be committed");

	const status = execFileSync("git", ["status", "--porcelain"], {
		cwd: wt,
		encoding: "utf-8",
	});
	// git collapses a fully-untracked directory to `dir/` in porcelain output.
	assert.match(status, /other\//, "out-of-scope file must stay dirty");

	const events = readJournalEvents(projectRoot, batchId);
	const commitEvent = events.find((e) => e.type === "lane.salvage_commit");
	assert.ok(commitEvent);
	assert.equal(commitEvent.payload.committed, true);
	assert.equal(commitEvent.payload.refused, false);

	await destroyGitRepo(projectRoot);
});

test("strict + empty scope is unchanged: no_scoped_dirty_paths preserved and scope emptiness is ignored", async () => {
	const worktree = makePlainRepo("salvage-strict-empty-");
	const dirtyFile = "src/keep.txt";
	fs.mkdirSync(path.join(worktree, "src"), { recursive: true });
	fs.writeFileSync(path.join(worktree, dirtyFile), "base\n", "utf-8");
	execFileSync("git", ["add", "-A"], { cwd: worktree, stdio: "ignore" });
	execFileSync("git", ["commit", "-m", "init"], { cwd: worktree, stdio: "ignore" });
	execFileSync("git", ["checkout", "-b", "task/spine-lane-1-strict"], { cwd: worktree, stdio: "ignore" });
	fs.writeFileSync(path.join(worktree, dirtyFile), "dirty\n", "utf-8");
	const headBefore = headOf(worktree);

	// Default mode (strict, fileScopeMode omitted): empty dirty list keeps the
	// historical refusal reason.
	const emptyRefusal = attemptScopedSalvageCommit({
		worktreePath: worktree,
		taskBranch: "task/spine-lane-1-strict",
		taskId: "TP-953",
		dirtyPaths: [],
		fileScopePaths: [],
		batchPhase: "running",
	});
	assert.equal(emptyRefusal.committed, false);
	assert.equal(emptyRefusal.refused, true);
	assert.equal(emptyRefusal.reason, "no_scoped_dirty_paths");

	// Strict never consults the raw scope: empty fileScopePaths does not refuse,
	// the scoped dirty paths are still committed (task-folder-only scope case).
	const strictCommit = attemptScopedSalvageCommit({
		worktreePath: worktree,
		taskBranch: "task/spine-lane-1-strict",
		taskId: "TP-953",
		dirtyPaths: [dirtyFile],
		fileScopePaths: [],
		batchPhase: "running",
	});
	assert.equal(strictCommit.committed, true);
	assert.notEqual(headOf(worktree), headBefore);
	const show = execFileSync("git", ["show", "--name-only", "--format=", "HEAD"], {
		cwd: worktree,
		encoding: "utf-8",
	});
	assert.ok(show.includes(dirtyFile));

	await destroyGitRepo(worktree);
});

test("strict + empty scope + only out-of-scope dirt keeps today's silent inspection behavior", async () => {
	const projectRoot = await initGitRepo("salvage-strict-record-");
	const batchId = "advbatch003";
	const taskId = "TP-954";
	writeSmokeTask(projectRoot, taskId, "");
	execCommit(projectRoot, "task");

	const taskBranch = `task/spine-lane-1-${batchId}`;
	const wt = laneWorktreePath(projectRoot, batchId, 1);
	fs.mkdirSync(path.dirname(wt), { recursive: true });
	execFileSync("git", ["worktree", "add", "-B", taskBranch, wt, "main"], {
		cwd: projectRoot,
		stdio: "ignore",
	});
	fs.writeFileSync(path.join(wt, "out-of-scope.txt"), "invisible to strict\n", "utf-8");
	const taskFolder = path.join(wt, "spine-tasks", `${taskId}-smoke`);

	const headBefore = headOf(wt);
	const salvageFields = recordTaskFailureSalvage({
		projectRoot,
		batchId,
		laneNumber: 1,
		laneId: "lane-1",
		taskId,
		correlationId: "corr-strict",
		worktreePath: wt,
		fileScopePaths: [],
		taskFolder,
		workerResult: { doneFound: false, classification: "stall_timeout" },
		config: { lanes: { autoCommitOnStall: true } },
		batchPhase: "running",
		taskBranch,
	});

	assert.equal(salvageFields.salvageable, false);
	assert.equal(salvageFields.changedFileCount, 0);
	assert.equal(salvageFields.salvageCommitted, false);
	assert.equal(salvageFields.salvageCommitRefused, false);
	assert.equal(headOf(wt), headBefore);

	const events = readJournalEvents(projectRoot, batchId);
	assert.equal(
		events.some((e) => e.type === "lane.salvage_commit"),
		false,
		"strict scope-empty behavior unchanged: nothing salvageable, no commit attempt",
	);

	await destroyGitRepo(projectRoot);
});
